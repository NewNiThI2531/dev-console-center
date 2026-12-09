"use client";

import type { Project, SortKey, ViewTab } from "@/types/console";

interface ListViewProps {
  items: Project[];
  compactHeader?: boolean;
  sortable?: boolean;
  canOperate?: boolean;
  sortKey: SortKey;
  sortDir: 1 | -1;
  onSort: (key: SortKey) => void;
  hoveredProjectId: string | null;
  onHoverProject: (projectId: string | null) => void;
  onTogglePin: (projectId: string) => void;
  onInspectProject: (projectId: string) => void;
  onSelectTab?: (tab: ViewTab) => void;
}

export function ListView({
  items,
  compactHeader = false,
  sortable = false,
  canOperate = true,
  sortKey,
  sortDir,
  onSort,
  hoveredProjectId,
  onHoverProject,
  onTogglePin,
  onInspectProject,
  onSelectTab,
}: ListViewProps) {
  if (!items.length) {
    return (
      <div className="panel-frame rounded-[3px] p-8 text-center text-xs text-[var(--muted-foreground)]">
        ไม่พบรายการที่ตรงกับเงื่อนไข
      </div>
    );
  }

  const renderSortHeader = (key: SortKey, label: string) => {
    if (!sortable) return label;
    const arrow = sortKey === key ? (sortDir > 0 ? " ↑" : " ↓") : "";
    return (
      <button
        type="button"
        onClick={() => onSort(key)}
        className="inline-flex items-center gap-1 hover:text-[var(--foreground)] cursor-pointer"
      >
        {label}
        {arrow}
      </button>
    );
  };

  return (
    <div className="panel-frame rounded-[4px] overflow-hidden">
      <div className="h-10 px-3 panel-header flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">รายการโปรเจกต์</span>
          <span className="px-1.5 py-0.5 rounded-[2px] surface-paper text-xs font-mono font-semibold tabular-nums">
            {items.length}
          </span>
        </div>
        {compactHeader && onSelectTab ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTab("dashboard")}
              className="px-2 py-0.5 rounded-[2px] text-xs bg-[var(--card)] border border-[var(--border)] surface-hover cursor-pointer"
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("list")}
              className="px-2 py-0.5 rounded-[2px] text-xs bg-[var(--card)] border border-[var(--border)] surface-hover cursor-pointer"
            >
              ตารางเต็ม →
            </button>
          </div>
        ) : (
          <span className="text-xs font-mono text-[var(--muted-foreground)]">
            คลิกหัวคอลัมน์เพื่อเรียงลำดับ
          </span>
        )}
      </div>

      {/* Mobile Stacked Cards for iPhone 13+ (< md) */}
      <div className="md:hidden divide-y divide-[var(--border)] text-xs">
        {items.map((p) => {
          const borderLeft =
            p.runtime_state === "stopped" || p.status === "error"
              ? "3px solid var(--error)"
              : p.status === "building" || p.has_drift
                ? "3px solid var(--warning)"
                : "3px solid transparent";

          return (
            <div
              key={`mob-${p.id}`}
              onClick={() => onInspectProject(p.id)}
              style={{ borderLeft }}
              className="p-3.5 space-y-2.5 surface-hover active:bg-[var(--foreground)]/10 cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex items-start gap-2">
                  <button
                    type="button"
                    disabled={!canOperate}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canOperate) onTogglePin(p.id);
                    }}
                    aria-label="ปักหมุด"
                    className={`w-7 h-7 -mt-1 -ml-1 rounded-[2px] flex items-center justify-center text-sm shrink-0 ${
                      p.pinned
                        ? "text-[var(--warning)]"
                        : "text-[var(--muted-foreground)] opacity-45"
                    }`}
                  >
                    ★
                  </button>
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--foreground)] truncate">
                      {p.name}
                    </div>
                    {p.domain && (
                      <div className="font-mono text-[var(--link)] truncate">
                        {p.domain}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right font-mono shrink-0">
                  {p.runtime_state === "stopped" ? (
                    <span className="px-1.5 py-0.5 rounded-[2px] tag-error">
                      Stopped
                    </span>
                  ) : p.status === "error" ? (
                    <span className="px-1.5 py-0.5 rounded-[2px] tag-error">
                      Error
                    </span>
                  ) : p.status === "building" ? (
                    <span className="px-1.5 py-0.5 rounded-[2px] tag-warning">
                      Building
                    </span>
                  ) : (
                    <span className="text-[var(--link)] tabular-nums">
                      {p.latency_ms > 0 ? `${p.latency_ms}ms` : "Ready"}
                    </span>
                  )}
                  <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                    {p.updated_at}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--muted-foreground)]">
                {p.github && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-github truncate max-w-[190px]">
                    {p.github.default_branch}@{p.github.head_sha}
                  </span>
                )}
                {p.has_drift && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-warning">
                    SHA Drift
                  </span>
                )}
                {p.neon && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-neon">
                    {p.neon.project} · {p.neon.storage_mb}MB
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 pt-0.5 font-mono">
                {p.domain && (
                  <a
                    href={`https://${p.domain}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="h-8 px-3 rounded-[2px] surface-paper font-semibold inline-flex items-center"
                  >
                    Open ↗
                  </a>
                )}
                {p.vercel && (
                  <a
                    href={p.status !== "ready" ? p.vercel.logs_url : p.vercel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={`h-8 px-2.5 rounded-[2px] inline-flex items-center ${
                      p.status === "error"
                        ? "tag-error"
                        : p.status === "building"
                          ? "tag-warning"
                          : "border border-[var(--border)] bg-[var(--background)]"
                    }`}
                  >
                    {p.status !== "ready" ? "Logs ↗" : "VC ↗"}
                  </a>
                )}
                {p.github && (
                  <a
                    href={p.github.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="h-8 px-2.5 rounded-[2px] border border-[var(--border)] bg-[var(--background)] text-[var(--chart-4)] inline-flex items-center"
                  >
                    GH
                  </a>
                )}
                {p.neon && (
                  <a
                    href={p.neon.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="h-8 px-2.5 rounded-[2px] border border-[var(--border)] bg-[var(--background)] text-[var(--success)] inline-flex items-center"
                  >
                    DB
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Dense Table for iPad & Desktop (md+) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-[var(--border)] surface-subtle text-xs font-mono text-[var(--muted-foreground)]">
              <th className="py-2 pl-3 pr-2 w-8 font-normal">★</th>
              <th className="py-2 px-3 font-normal">โปรเจกต์ / Domain</th>
              <th className="py-2 px-3 font-normal">
                {renderSortHeader("status", "สถานะ")}
              </th>
              <th className="py-2 px-3 font-normal">GitHub · SHA</th>
              <th className="py-2 px-3 font-normal">Neon DB</th>
              <th className="py-2 px-3 font-normal">
                {renderSortHeader("latency", "Ping")}
              </th>
              <th className="py-2 px-3 font-normal">
                {renderSortHeader("updated", "อัปเดต")}
              </th>
              <th className="py-2 px-3 font-normal text-right">
                <span className="inline-block w-[176px] text-center">ลิงก์</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)] text-xs">
            {items.map((p) => {
              const rowBorder =
                p.status === "error"
                  ? "3px solid var(--error)"
                  : p.status === "building" || p.has_drift
                    ? "3px solid var(--warning)"
                    : "3px solid transparent";

              const isHighlighted = hoveredProjectId === p.id;

              return (
                <tr
                  key={p.id}
                  onMouseEnter={() => onHoverProject(p.id)}
                  onMouseLeave={() => onHoverProject(null)}
                  onClick={() => onInspectProject(p.id)}
                  style={{ borderLeft: rowBorder }}
                  className={`surface-hover cursor-pointer transition-colors group ${
                    isHighlighted ? "cross-highlight" : ""
                  }`}
                >
                  <td className="py-2.5 pl-3 pr-2">
                    <button
                      type="button"
                      disabled={!canOperate}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canOperate) onTogglePin(p.id);
                      }}
                      title={
                        !canOperate
                          ? "Monitor Only"
                          : p.pinned
                            ? "เลิกปักหมุด"
                            : "ปักหมุด"
                      }
                      className={`text-xs ${
                        canOperate ? "cursor-pointer" : "cursor-default"
                      } ${
                        p.pinned
                          ? "text-[var(--warning)]"
                          : "text-[var(--muted-foreground)] opacity-35 hover:opacity-100"
                      }`}
                    >
                      ★
                    </button>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[var(--foreground)]">
                        {p.name}
                      </span>
                      <span className="text-xs font-mono text-[var(--muted-foreground)]">
                        {p.framework}
                      </span>
                    </div>
                    {p.domain ? (
                      <a
                        href={`https://${p.domain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-[var(--link)] hover:underline"
                      >
                        {p.domain}
                      </a>
                    ) : (
                      <span className="font-mono text-[var(--muted-foreground)]">
                        —
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {p.runtime_state === "stopped" ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[var(--error)] font-medium">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--error)]" />
                        Stopped
                      </span>
                    ) : p.status === "error" ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[var(--error)] font-medium">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--error)]" />
                        Build Error
                      </span>
                    ) : p.status === "building" ? (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[var(--warning)] font-medium">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--warning)]" />
                        Building {p.vercel?.build_sec ?? 0}s
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[var(--muted-foreground)]">
                        <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--success)]" />
                        Ready
                      </span>
                    )}
                    {p.has_drift && p.vercel && p.github && (
                      <div className="font-mono text-[var(--warning)] mt-0.5">
                        drift {p.vercel.deployed_sha}→{p.github.head_sha}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 font-mono">
                    {p.github ? (
                      <>
                        <a
                          href={p.github.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline text-[var(--foreground)] inline-flex items-center gap-1.5"
                        >
                          <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--chart-4)] shrink-0" />
                          <span>{p.github.full_name}</span>
                        </a>
                        <div className="text-[var(--muted-foreground)] mt-0.5">
                          {p.github.default_branch}@{p.github.head_sha}
                        </div>
                      </>
                    ) : (
                      <span className="text-[var(--muted-foreground)]">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                    {p.neon ? (
                      <>
                        <a
                          href={p.neon.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline text-[var(--foreground)] inline-flex items-center gap-1.5"
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${
                              p.neon.state === "active"
                                ? "bg-[var(--success)]"
                                : "bg-[var(--muted-foreground)]"
                            }`}
                          />
                          <span>{p.neon.project}</span>
                        </a>
                        <div className="text-[var(--muted-foreground)] mt-0.5">
                          {p.neon.state} · {p.neon.storage_mb}MB
                        </div>
                      </>
                    ) : (
                      <span className="text-[var(--muted-foreground)]">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--link)] whitespace-nowrap">
                    {p.domain && p.latency_ms > 0 ? `${p.latency_ms}ms` : "—"}
                  </td>

                  <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--muted-foreground)] whitespace-nowrap">
                    {p.updated_at}
                  </td>

                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-grid grid-cols-[66px_42px_28px_28px] items-center gap-1 text-center">
                      <div className="flex justify-center">
                        {p.domain ? (
                          <a
                            href={`https://${p.domain}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="w-full py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] group-hover:bg-[var(--foreground)] group-hover:text-[var(--background)] group-hover:border-[var(--foreground)] font-medium transition-colors text-center"
                          >
                            Open ↗
                          </a>
                        ) : (
                          <span className="text-[var(--muted-foreground)] opacity-35 font-mono">
                            —
                          </span>
                        )}
                      </div>

                      <div className="flex justify-center">
                        {p.vercel ? (
                          p.status !== "ready" ? (
                            <a
                              href={p.vercel.logs_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className={`w-full py-1 rounded-[2px] font-mono text-[11px] text-center ${
                                p.status === "error"
                                  ? "tag-error"
                                  : "tag-warning"
                              }`}
                            >
                              Logs
                            </a>
                          ) : (
                            <a
                              href={p.vercel.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="w-full py-1 rounded-[2px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] font-mono text-center"
                            >
                              VC
                            </a>
                          )
                        ) : (
                          <span className="text-[var(--muted-foreground)] opacity-30 font-mono">
                            —
                          </span>
                        )}
                      </div>

                      <div className="flex justify-center">
                        {p.github ? (
                          <a
                            href={p.github.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="w-full py-1 rounded-[2px] text-[var(--chart-4)] hover:underline font-mono text-center"
                          >
                            GH
                          </a>
                        ) : (
                          <span className="text-[var(--muted-foreground)] opacity-30 font-mono">
                            —
                          </span>
                        )}
                      </div>

                      <div className="flex justify-center">
                        {p.neon ? (
                          <a
                            href={p.neon.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="w-full py-1 rounded-[2px] text-[var(--success)] hover:underline font-mono text-center"
                          >
                            DB
                          </a>
                        ) : (
                          <span className="text-[var(--muted-foreground)] opacity-30 font-mono">
                            —
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
