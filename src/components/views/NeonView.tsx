"use client";

import type { Project, UnlinkedDB } from "@/types/console";

interface NeonViewProps {
  items: Project[];
  unlinkedDbs: UnlinkedDB[];
  activeFilter: string;
  searchQuery: string;
  onInspectProject: (projectId: string) => void;
}

export function NeonView({
  items,
  unlinkedDbs,
  activeFilter,
  searchQuery,
  onInspectProject,
}: NeonViewProps) {
  const q = searchQuery.toLowerCase();

  let dbs = [
    ...items
      .filter((p) => p.neon)
      .map((p) => ({
        ...p.neon!,
        projectId: p.id,
        owner: p.name,
        domain: p.domain,
      })),
    ...unlinkedDbs
      .filter(
        (d) =>
          !q ||
          d.project.toLowerCase().includes(q) ||
          d.region.toLowerCase().includes(q)
      )
      .map((d) => ({
        ...d,
        projectId: undefined as string | undefined,
        owner: `Unlinked · ${d.note}`,
        domain: "",
      })),
  ];

  if (activeFilter === "active") dbs = dbs.filter((d) => d.state === "active");
  if (activeFilter === "idle") dbs = dbs.filter((d) => d.state === "idle");

  if (!dbs.length) {
    return (
      <div className="panel-frame rounded-[3px] p-8 text-center text-xs text-[var(--muted-foreground)]">
        ไม่พบฐานข้อมูล Neon
      </div>
    );
  }

  return (
    <div className="panel-frame rounded-[4px] overflow-hidden divide-y divide-[var(--border)] text-xs">
      {dbs.map((db) => {
        const quota = db.quota_mb || 1024;
        const pct = Math.min(100, Math.round((db.storage_mb / quota) * 100));

        return (
          <div
            key={db.project_id}
            onClick={() => db.projectId && onInspectProject(db.projectId)}
            style={{
              borderLeft: `3px solid ${
                db.state === "active" ? "var(--success)" : "var(--border)"
              }`,
            }}
            className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 surface-hover ${
              db.projectId ? "cursor-pointer" : ""
            }`}
          >
            <div className="space-y-1 min-w-0 lg:w-64">
              <div className="flex items-center gap-2 font-mono">
                <span
                  className={`w-1.5 h-1.5 rounded-[1px] ${
                    db.state === "active"
                      ? "bg-[var(--success)]"
                      : "bg-[var(--muted-foreground)]"
                  }`}
                />
                <span className="font-semibold truncate">{db.project}</span>
                <span className="px-1.5 py-0.5 rounded-[2px] tag-neon">
                  {db.pg_version}
                </span>
              </div>
              <div className="text-[var(--muted-foreground)]">
                {db.owner} · <span className="font-mono">{db.region}</span>
              </div>
            </div>

            <div className="flex-1 max-w-xs space-y-1 font-mono">
              <div className="flex justify-between text-[var(--muted-foreground)]">
                <span
                  className={
                    db.state === "active" ? "text-[var(--success)]" : ""
                  }
                >
                  {db.state} · {db.compute_cu}
                </span>
                <span className="tabular-nums">
                  {db.storage_mb}/{quota}MB ({pct}%)
                </span>
              </div>
              <div className="w-full h-1.5 rounded-[2px] surface-subtle overflow-hidden">
                <div
                  className="h-full bg-[var(--success)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 font-mono">
              {db.branches.map((b) => (
                <span key={b} className="px-1.5 py-0.5 rounded-[2px] tag-muted">
                  {b}
                </span>
              ))}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 font-mono">
              <a
                href={db.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="px-2.5 py-1 rounded-[2px] surface-paper font-medium"
              >
                Neon ↗
              </a>
              {db.domain && (
                <a
                  href={`https://${db.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="px-2.5 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover"
                >
                  Site ↗
                </a>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
