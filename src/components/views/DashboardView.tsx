"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  CloudinaryInfo,
  EventItem,
  Project,
  ProjectHealthSummaryDTO,
  UnlinkedDB,
  ViewTab,
} from "@/types/console";
import { fetchHealthHistory } from "@/lib/api-client";
import {
  PerformanceLineChart,
  type PerformancePoint,
} from "@/components/charts/PerformanceLineChart";

interface DashboardViewProps {
  projects: Project[];
  unlinkedDbs: UnlinkedDB[];
  cloudinary?: CloudinaryInfo | null;
  events: EventItem[];
  onInspectProject: (projectId: string) => void;
  onSelectTab: (tab: ViewTab) => void;
}

export function DashboardView({
  projects,
  unlinkedDbs,
  cloudinary,
  events,
  onInspectProject,
  onSelectTab,
}: DashboardViewProps) {
  const [healthHistory, setHealthHistory] = useState<ProjectHealthSummaryDTO[]>(
    []
  );
  const [historyHours, setHistoryHours] = useState<6 | 24 | 168>(24);
  const [selectedChartProjectId, setSelectedChartProjectId] =
    useState<string>("all");

  useEffect(() => {
    let cancelled = false;
    fetchHealthHistory(historyHours)
      .then((res) => {
        if (!cancelled) setHealthHistory(res.summaries);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projects, historyHours]);

  const chartPoints = useMemo<PerformancePoint[]>(() => {
    if (healthHistory.length === 0) return [];

    if (selectedChartProjectId !== "all") {
      const target = healthHistory.find(
        (h) => h.project_id === selectedChartProjectId
      );
      if (target) {
        return target.recent.map((pt) => ({
          timestamp: pt.checked_at,
          latencyMs: pt.latency_ms,
          ok: pt.ok,
          httpCode: pt.http_code,
          detail: `HTTP ${pt.http_code || "ERR"}`,
        }));
      }
    }

    // Aggregate average latency across projects per sync bucket (1-minute bucket)
    const buckets = new Map<
      string,
      { ts: string; sum: number; count: number; allOk: boolean }
    >();
    for (const h of healthHistory) {
      for (const pt of h.recent) {
        const d = new Date(pt.checked_at);
        const key = Number.isNaN(d.getTime())
          ? pt.checked_at
          : d.toISOString().slice(0, 16);
        const cur = buckets.get(key) || {
          ts: pt.checked_at,
          sum: 0,
          count: 0,
          allOk: true,
        };
        cur.sum += pt.latency_ms;
        cur.count += 1;
        if (!pt.ok) cur.allOk = false;
        buckets.set(key, cur);
      }
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-48)
      .map(([, b]) => ({
        timestamp: b.ts,
        latencyMs: Math.round(b.sum / b.count),
        ok: b.allOk,
        detail: `${b.count} sites`,
      }));
  }, [healthHistory, selectedChartProjectId]);

  const driftOrIssues = projects.filter(
    (p) => p.has_drift || p.status !== "ready"
  );

  const allDbs = [
    ...projects
      .filter((p) => p.neon)
      .map((p) => ({ ...p.neon!, owner: p.name, projectId: p.id })),
    ...unlinkedDbs.map((d) => ({
      ...d,
      owner: "Unlinked",
      projectId: undefined as string | undefined,
    })),
  ];

  const vercelProjects = projects.filter((p) => p.vercel);
  const maxBuild = Math.max(
    1,
    ...vercelProjects.map((p) => p.vercel?.build_sec || 0)
  );
  const primaryRegion = vercelProjects[0]?.vercel?.region || "sin1";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left Column (7/12): Incidents & SHA Drift + Build Time & Prod Latency */}
      <div className="lg:col-span-7 space-y-4">
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-3.5 panel-header flex items-center justify-between">
            <span className="text-xs font-semibold">
              Incidents &amp; SHA Drift
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-[2px] text-xs font-mono ${
                driftOrIssues.length > 0 ? "tag-warning" : "tag-muted"
              }`}
            >
              {driftOrIssues.length} active
            </span>
          </div>

          {driftOrIssues.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-[var(--muted-foreground)]">
              ทุกโปรเจกต์ตรงกับ HEAD และพร้อมใช้งาน
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] text-xs">
              {driftOrIssues.map((p) => {
                const isErr = p.status === "error";
                const commitUrl =
                  p.github?.commit_url ||
                  (p.github ? `${p.github.url}/commit/${p.github.head_sha}` : "");

                return (
                  <div
                    key={p.id}
                    onClick={() => onInspectProject(p.id)}
                    style={{
                      borderLeft: `3px solid ${
                        isErr ? "var(--error)" : "var(--warning)"
                      }`,
                    }}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-2 surface-hover cursor-pointer"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{p.name}</span>
                        {p.vercel && (
                          <span
                            className={`font-mono px-1.5 py-0.5 rounded-[2px] ${
                              isErr ? "tag-error" : "tag-warning"
                            }`}
                          >
                            {p.vercel.ready_state}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[var(--muted-foreground)]">
                        prod: {p.vercel?.deployed_sha || "—"} · head:{" "}
                        {p.github?.head_sha || "—"}
                        {p.github?.commit_msg
                          ? ` — ${p.github.commit_msg}`
                          : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.vercel?.logs_url && (
                        <a
                          href={p.vercel.logs_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2 py-1 rounded-[2px] surface-paper font-mono font-medium"
                        >
                          Logs ↗
                        </a>
                      )}
                      {p.github && commitUrl && (
                        <a
                          href={commitUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover font-mono"
                        >
                          {p.github.head_sha} ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Vercel Build Time & Prod Latency Horizontal Bar Chart */}
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-3.5 panel-header flex items-center justify-between">
            <span className="text-xs font-semibold">
              Vercel Build Time &amp; Prod Latency
            </span>
            <span className="text-xs font-mono text-[var(--link)]">
              region: {primaryRegion}
            </span>
          </div>
          <div className="p-3.5 space-y-3 text-xs">
            {vercelProjects.length === 0 ? (
              <div className="text-center py-4 text-[var(--muted-foreground)] font-mono">
                ไม่มีข้อมูล Vercel Build
              </div>
            ) : (
              vercelProjects.map((p) => {
                const buildSec = p.vercel?.build_sec ?? 0;
                const pct = Math.max(4, Math.round((buildSec / maxBuild) * 100));
                const barColor =
                  p.status === "error"
                    ? "var(--error)"
                    : p.status === "building"
                      ? "var(--warning)"
                      : "var(--link)";

                return (
                  <div
                    key={p.id}
                    onClick={() => onInspectProject(p.id)}
                    className="space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between font-mono">
                      <span className="font-sans font-medium text-[var(--foreground)]">
                        {p.name}
                      </span>
                      <span className="text-[var(--muted-foreground)] tabular-nums">
                        build {buildSec}s ·{" "}
                        <span className="text-[var(--link)]">
                          {p.latency_ms}ms
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-[2px] surface-subtle overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, background: barColor }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        {/* Performance Trend & Uptime History (from health_history table) */}
        {healthHistory.length > 0 && (
          <div className="panel-frame rounded-[4px] overflow-hidden">
            <div className="h-10 px-3.5 panel-header flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold truncate">
                  Performance &amp; Uptime
                </span>
                {selectedChartProjectId !== "all" && (
                  <button
                    type="button"
                    onClick={() => setSelectedChartProjectId("all")}
                    className="px-1.5 py-0.5 rounded-[2px] tag-web text-[10px] font-mono cursor-pointer shrink-0"
                  >
                    ดูทั้งหมด ✕
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0 font-mono text-[11px]">
                {(
                  [
                    { h: 6, label: "6h" },
                    { h: 24, label: "24h" },
                    { h: 168, label: "7d" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.h}
                    type="button"
                    onClick={() => setHistoryHours(opt.h)}
                    className={`px-1.5 py-0.5 rounded-[2px] cursor-pointer transition-colors ${
                      historyHours === opt.h
                        ? "surface-paper font-semibold"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 border-b border-[var(--border)] bg-[var(--background)]/40">
              <PerformanceLineChart points={chartPoints} />
            </div>

            <div className="divide-y divide-[var(--border)] text-xs">
              {healthHistory.map((h) => {
                const proj = projects.find((p) => p.id === h.project_id);
                const isFocused = selectedChartProjectId === h.project_id;
                return (
                  <div
                    key={h.project_id}
                    onClick={() =>
                      setSelectedChartProjectId((prev) =>
                        prev === h.project_id ? "all" : h.project_id
                      )
                    }
                    className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isFocused ? "surface-active" : "surface-hover"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium truncate">
                          {proj?.name || h.project_id}
                        </span>
                        {proj && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspectProject(proj.id);
                            }}
                            title="เปิด Inspector"
                            className="text-[11px] font-mono text-[var(--link)] hover:underline shrink-0 cursor-pointer"
                          >
                            รายละเอียด ↗
                          </button>
                        )}
                      </div>
                      <div className="font-mono text-[var(--muted-foreground)] truncate">
                        {h.domain} · avg {h.avg_latency_ms}ms ({h.total_checks}{" "}
                        checks)
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="hidden sm:flex items-center gap-0.5">
                        {h.recent.slice(-16).map((pt, idx) => (
                          <span
                            key={`${pt.checked_at}-${idx}`}
                            title={`HTTP ${pt.http_code} · ${pt.latency_ms}ms`}
                            className={`w-1.5 h-4 rounded-[1px] ${
                              pt.ok
                                ? "bg-[var(--success)]"
                                : "bg-[var(--error)]"
                            }`}
                          />
                        ))}
                      </div>
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          h.uptime_pct >= 99
                            ? "text-[var(--success)]"
                            : "text-[var(--warning)]"
                        }`}
                      >
                        {h.uptime_pct.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right Column (5/12): Neon Quotas + Recent Events */}
      <div className="lg:col-span-5 space-y-4">
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-3.5 panel-header flex items-center justify-between">
            <span className="text-xs font-semibold">
              Neon Storage &amp; Compute Quota
            </span>
            <button
              type="button"
              onClick={() => onSelectTab("neon")}
              className="text-xs font-mono text-[var(--success)] hover:underline cursor-pointer"
            >
              ดูทั้งหมด →
            </button>
          </div>

          {allDbs.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-[var(--muted-foreground)]">
              ยังไม่มีฐานข้อมูล Neon
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)] text-xs">
              {allDbs.map((db) => {
                const quota = db.quota_mb || 1024;
                const pct = Math.min(
                  100,
                  Math.round((db.storage_mb / quota) * 100)
                );
                return (
                  <div key={db.project_id} className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${
                            db.state === "active"
                              ? "bg-[var(--success)]"
                              : "bg-[var(--muted-foreground)]"
                          }`}
                        />
                        <a
                          href={db.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono font-medium hover:underline truncate"
                        >
                          {db.project}
                        </a>
                      </div>
                      <span className="font-mono text-[var(--muted-foreground)] tabular-nums shrink-0">
                        {db.storage_mb}/{quota}MB
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-[2px] surface-subtle overflow-hidden">
                      <div
                        className="h-full bg-[var(--success)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between font-mono text-[var(--muted-foreground)]">
                      <span>
                        {db.owner} · {db.pg_version}
                      </span>
                      <span className="tabular-nums">
                        {db.compute_hrs}/{db.compute_quota_hrs} CU-hrs
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Cloudinary Media Quota */}
        {cloudinary && (
          <div className="panel-frame rounded-[4px] overflow-hidden">
            <div className="h-10 px-3.5 panel-header flex items-center justify-between">
              <span className="text-xs font-semibold">
                Cloudinary Media Quota
              </span>
              <button
                type="button"
                onClick={() => onSelectTab("cloudinary")}
                className="text-xs font-mono text-[var(--link)] hover:underline cursor-pointer"
              >
                ดูทั้งหมด →
              </button>
            </div>
            <div className="p-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--link)] shrink-0" />
                  <a
                    href={cloudinary.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono font-medium hover:underline truncate"
                  >
                    {cloudinary.cloud_name}
                  </a>
                </div>
                <span className="font-mono text-[var(--muted-foreground)] tabular-nums shrink-0">
                  {cloudinary.credits_used}/{cloudinary.credits_limit} cr (
                  {cloudinary.credits_pct}%)
                </span>
              </div>
              <div className="w-full h-1.5 rounded-[2px] surface-subtle overflow-hidden">
                <div
                  className="h-full bg-[var(--link)]"
                  style={{
                    width: `${Math.min(100, Math.max(2, cloudinary.credits_pct))}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[var(--muted-foreground)]">
                <span>
                  {cloudinary.plan} · {cloudinary.resources} files
                </span>
                <span className="tabular-nums">{cloudinary.storage_mb} MB</span>
              </div>
            </div>
          </div>
        )}

        {/* Recent Events Chronological Feed */}
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-3.5 panel-header flex items-center justify-between">
            <span className="text-xs font-semibold">Recent Events</span>
            <span className="text-xs font-mono text-[var(--muted-foreground)]">
              live feed
            </span>
          </div>
          <div className="divide-y divide-[var(--border)] text-xs font-mono">
            {events.length === 0 ? (
              <div className="p-6 text-center text-[var(--muted-foreground)]">
                ยังไม่มีกิจกรรมล่าสุด
              </div>
            ) : (
              events.map((ev, idx) => {
                const color =
                  ev.kind === "error"
                    ? "var(--error)"
                    : ev.kind === "building"
                      ? "var(--warning)"
                      : ev.kind === "neon"
                        ? "var(--success)"
                        : ev.kind === "github"
                          ? "var(--chart-4)"
                          : "var(--link)";

                return (
                  <div
                    key={`${ev.time}-${ev.project}-${idx}`}
                    className="px-3.5 py-2.5 flex items-start gap-2.5"
                  >
                    <span className="text-[var(--muted-foreground)] tabular-nums shrink-0">
                      {ev.time}
                    </span>
                    <span
                      className="w-1.5 h-1.5 mt-1.5 rounded-[1px] shrink-0"
                      style={{ background: color }}
                    />
                    <div className="min-w-0 flex-1">
                      <span className="font-sans font-medium text-[var(--foreground)]">
                        {ev.project}
                      </span>
                      <span className="text-[var(--muted-foreground)]">
                        {" "}
                        · {ev.actor}
                      </span>
                      <div className="text-[var(--muted-foreground)] mt-0.5 break-words">
                        {ev.url ? (
                          <a
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-[var(--foreground)] hover:underline"
                          >
                            {ev.msg} ↗
                          </a>
                        ) : (
                          ev.msg
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
