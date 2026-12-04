"use client";

import { useEffect, useState } from "react";
import type { Project, ProjectDetailResponse } from "@/types/console";
import { fetchProjectDetail } from "@/lib/api-client";

interface ProjectInspectorDrawerProps {
  project: Project | null;
  canOperate: boolean;
  onClose: () => void;
  onEditLink: (project: Project) => void;
  onProjectAction: (
    projectId: string,
    action: "stop" | "run" | "redeploy"
  ) => Promise<void>;
}

export function ProjectInspectorDrawer({
  project,
  canOperate,
  onClose,
  onEditLink,
  onProjectAction,
}: ProjectInspectorDrawerProps) {
  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!project) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchProjectDetail(project.id)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [project]);

  if (!project) return null;

  const p = detail?.project || project;
  const st = p.status;
  const recentDeployments = detail?.recent_deployments || [];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-40 bg-black/50 flex justify-end"
    >
      <div className="w-full sm:max-w-lg bg-[var(--card)] border-l border-[var(--border)] h-full overflow-y-auto flex flex-col shadow-xl safe-top safe-bottom">
        {/* Drawer Header */}
        <div className="px-5 py-3.5 panel-header flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-[1px] shrink-0 ${
                st === "error"
                  ? "bg-[var(--error)]"
                  : st === "building"
                    ? "bg-[var(--warning)]"
                    : "bg-[var(--success)]"
              }`}
            />
            <h2 className="text-sm font-semibold truncate">{p.name}</h2>
            {p.vercel && (
              <span
                className={`text-xs font-mono px-1.5 py-0.5 rounded-[2px] ${
                  st === "error"
                    ? "tag-error"
                    : st === "building"
                      ? "tag-warning"
                      : "tag-vercel"
                }`}
              >
                {p.vercel.ready_state}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canOperate ? (
              <button
                type="button"
                onClick={() => onEditLink(p)}
                className="px-2 py-0.5 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover text-xs font-mono cursor-pointer"
              >
                ผูกบริการ
              </button>
            ) : (
              <span className="px-1.5 py-0.5 rounded-[2px] tag-web text-xs font-mono">
                Monitor Only
              </span>
            )}
            <kbd className="text-xs font-mono text-[var(--muted-foreground)] px-1.5 py-0.5 border border-[var(--border)] rounded-[2px]">
              Esc
            </kbd>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-[2px] surface-hover text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              aria-label="ปิด"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Drawer Body */}
        <div className="p-5 space-y-5 text-xs flex-1">
          {/* 2x2 Quick Launch Grid */}
          <div className="grid grid-cols-2 gap-2 font-mono">
            {p.domain ? (
              <a
                href={`https://${p.domain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-[3px] surface-paper text-center font-semibold hover:opacity-90"
              >
                Open Site ↗
              </a>
            ) : (
              <div className="px-3 py-2 rounded-[3px] border border-[var(--border)] surface-subtle text-[var(--muted-foreground)] text-center">
                No Domain
              </div>
            )}

            {p.vercel ? (
              <a
                href={st === "error" ? p.vercel.logs_url : p.vercel.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover text-center"
              >
                {st === "error" ? "Build Logs ↗" : "Vercel ↗"}
              </a>
            ) : (
              <div className="px-3 py-2 rounded-[3px] border border-[var(--border)] surface-subtle text-[var(--muted-foreground)] text-center">
                No Vercel
              </div>
            )}

            {p.github ? (
              <a
                href={p.github.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover text-center text-[var(--chart-4)]"
              >
                GitHub ↗
              </a>
            ) : (
              <div className="px-3 py-2 rounded-[3px] border border-[var(--border)] surface-subtle text-[var(--muted-foreground)] text-center">
                No GitHub
              </div>
            )}

            {p.neon ? (
              <a
                href={p.neon.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover text-center text-[var(--success)]"
              >
                Neon DB ↗
              </a>
            ) : (
              <div className="px-3 py-2 rounded-[3px] border border-[var(--border)] surface-subtle text-[var(--muted-foreground)] text-center">
                No Database
              </div>
            )}
          </div>

          {/* Service Runtime Controls (Admin / Operator only) */}
          <div className="border border-[var(--border)] rounded-[3px] p-3 space-y-2 surface-subtle">
            <div className="flex items-center justify-between font-mono">
              <span className="text-[var(--muted-foreground)] uppercase">
                Service Control
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-[2px] ${
                  p.runtime_state === "stopped" ? "tag-error" : "tag-neon"
                }`}
              >
                {p.runtime_state === "stopped" ? "STOPPED" : "RUNNING"}
              </span>
            </div>
            {canOperate ? (
              <div className="flex flex-wrap items-center gap-2 font-mono">
                {p.runtime_state === "stopped" ? (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={async () => {
                      setActionBusy("run");
                      try {
                        await onProjectAction(p.id, "run");
                      } finally {
                        setActionBusy(null);
                      }
                    }}
                    className="h-8 px-3 rounded-[2px] tag-neon font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {actionBusy === "run" ? "Starting..." : "▶ Run Service"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={async () => {
                      setActionBusy("stop");
                      try {
                        await onProjectAction(p.id, "stop");
                      } finally {
                        setActionBusy(null);
                      }
                    }}
                    className="h-8 px-3 rounded-[2px] tag-error font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {actionBusy === "stop" ? "Stopping..." : "■ Stop Service"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={async () => {
                    setActionBusy("redeploy");
                    try {
                      await onProjectAction(p.id, "redeploy");
                    } finally {
                      setActionBusy(null);
                    }
                  }}
                  className="h-8 px-3 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer disabled:opacity-50"
                >
                  {actionBusy === "redeploy" ? "Triggering..." : "↻ Redeploy"}
                </button>
              </div>
            ) : (
              <div className="text-[var(--muted-foreground)]">
                บัญชีของคุณมีสิทธิ์ Monitor Only ไม่สามารถสั่ง Stop / Run ได้
              </div>
            )}
          </div>

          {/* Pipeline Visual Summary */}
          <div className="border border-[var(--border)] rounded-[3px] p-3 space-y-2 surface-subtle font-mono">
            <div className="text-[var(--muted-foreground)] uppercase">
              Pipeline
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {p.github && (
                <>
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-github">
                    GH {p.github.head_sha}
                  </span>
                  <span className="text-[var(--muted-foreground)]">→</span>
                </>
              )}
              {p.vercel && (
                <>
                  <span
                    className={`px-1.5 py-0.5 rounded-[2px] ${
                      st === "error"
                        ? "tag-error"
                        : st === "building"
                          ? "tag-warning"
                          : "tag-vercel"
                    }`}
                  >
                    VC {p.vercel.ready_state}
                  </span>
                  <span className="text-[var(--muted-foreground)]">→</span>
                </>
              )}
              {p.domain && (
                <span className="px-1.5 py-0.5 rounded-[2px] tag-web">
                  {p.domain}
                </span>
              )}
              {p.neon && (
                <>
                  <span className="text-[var(--muted-foreground)]">+</span>
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-neon">
                    {p.neon.project}
                  </span>
                </>
              )}
            </div>
            {p.has_drift && p.vercel && p.github && (
              <div className="text-[var(--warning)]">
                SHA Drift: prod ({p.vercel.deployed_sha}) ≠{" "}
                {p.github.default_branch} ({p.github.head_sha})
              </div>
            )}
          </div>

          {/* Full Key-Value Telemetry Table */}
          <div className="border border-[var(--border)] rounded-[3px] divide-y divide-[var(--border)]">
            <div className="px-3 py-2 flex justify-between gap-3">
              <span className="text-[var(--muted-foreground)]">Domain</span>
              <span className="font-mono text-[var(--link)] truncate">
                {p.domain || "—"}
              </span>
            </div>
            <div className="px-3 py-2 flex justify-between gap-3">
              <span className="text-[var(--muted-foreground)]">Health</span>
              <span className="font-mono tabular-nums">
                {p.domain
                  ? `HTTP ${p.http_code || 200} · ${p.latency_ms}ms`
                  : "—"}
              </span>
            </div>
            {p.vercel && (
              <div className="px-3 py-2 flex justify-between gap-3">
                <span className="text-[var(--muted-foreground)]">
                  Deployment
                </span>
                <span className="font-mono tabular-nums">
                  {p.vercel.dpl_id || "—"} · {p.vercel.build_sec}s ·{" "}
                  {p.vercel.region}
                </span>
              </div>
            )}
            {p.github && (
              <>
                <div className="px-3 py-2 flex justify-between gap-3">
                  <span className="text-[var(--muted-foreground)]">
                    Repository
                  </span>
                  <span className="font-mono truncate">
                    {p.github.full_name} ({p.github.default_branch})
                  </span>
                </div>
                <div className="px-3 py-2">
                  <div className="text-[var(--muted-foreground)] mb-1">
                    Latest Commit
                  </div>
                  <div className="font-mono break-words">
                    {p.github.head_sha} — {p.github.commit_msg || "—"}
                  </div>
                </div>
              </>
            )}
            {p.neon && (
              <>
                <div className="px-3 py-2 flex justify-between gap-3">
                  <span className="text-[var(--muted-foreground)]">
                    Neon Project
                  </span>
                  <span className="font-mono text-[var(--success)]">
                    {p.neon.project} ({p.neon.state} · {p.neon.pg_version})
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-3">
                  <span className="text-[var(--muted-foreground)]">
                    Storage / Compute
                  </span>
                  <span className="font-mono tabular-nums">
                    {p.neon.storage_mb}/{p.neon.quota_mb}MB ·{" "}
                    {p.neon.compute_hrs} CU-hrs
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between gap-3">
                  <span className="text-[var(--muted-foreground)]">
                    DB Branches
                  </span>
                  <span className="font-mono text-right">
                    {p.neon.branches.join(", ")}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Recent Deployments */}
          {recentDeployments.length > 0 && (
            <div className="border border-[var(--border)] rounded-[3px] overflow-hidden">
              <div className="px-3 py-2 panel-header flex items-center justify-between font-mono text-[var(--muted-foreground)]">
                <span>RECENT DEPLOYMENTS</span>
                <span>{loading ? "loading..." : recentDeployments.length}</span>
              </div>
              <div className="divide-y divide-[var(--border)] font-mono">
                {recentDeployments.slice(0, 5).map((d) => (
                  <div
                    key={d.dpl_id}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1 py-0.5 rounded-[2px] ${
                          d.ready_state === "ERROR"
                            ? "tag-error"
                            : d.ready_state === "BUILDING"
                              ? "tag-warning"
                              : "tag-vercel"
                        }`}
                      >
                        {d.ready_state}
                      </span>
                      <span className="truncate">{d.dpl_id}</span>
                      {d.commit_sha && (
                        <span className="text-[var(--muted-foreground)]">
                          #{d.commit_sha}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[var(--muted-foreground)] tabular-nums">
                        {d.build_sec}s
                      </span>
                      <a
                        href={d.logs_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[var(--link)] hover:underline"
                      >
                        Logs ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
