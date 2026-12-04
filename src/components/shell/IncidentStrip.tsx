"use client";

import type { Incident } from "@/types/console";

interface IncidentStripProps {
  incidents: Incident[];
  onInspectProject: (projectId: string) => void;
}

export function IncidentStrip({
  incidents,
  onInspectProject,
}: IncidentStripProps) {
  if (!incidents.length) return null;

  const primary = incidents[0];
  const moreCount = incidents.length - 1;

  return (
    <section className="alert-strip rounded-[3px] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div
        onClick={() => onInspectProject(primary.project_id)}
        className="flex items-center gap-2.5 min-w-0 cursor-pointer"
      >
        <span className="px-1.5 py-0.5 rounded-[2px] bg-[var(--error)] text-[var(--primary-foreground)] font-mono font-semibold shrink-0">
          ERR
        </span>
        <div className="min-w-0">
          <span className="font-semibold text-[var(--foreground)]">
            {primary.project_name}
          </span>
          <span className="text-[var(--muted-foreground)]">
            {primary.ready_state === "ERROR"
              ? " — Build ล้มเหลวที่ "
              : ` — HTTP ${primary.http_code} `}
          </span>
          {primary.failing_sha && (
            <code className="font-mono text-[var(--error)] font-medium">
              #{primary.failing_sha}
            </code>
          )}
          {primary.served_sha &&
            primary.served_sha !== primary.failing_sha &&
            primary.http_code >= 200 &&
            primary.http_code < 400 && (
              <span className="text-[var(--muted-foreground)] hidden sm:inline">
                {" "}
                (Prod ยังเสิร์ฟเวอร์ชันเดิม #{primary.served_sha})
              </span>
            )}
          {moreCount > 0 && (
            <span className="ml-2 px-1.5 py-0.5 rounded-[2px] tag-error font-mono">
              +{moreCount} รายการ
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {primary.logs_url && (
          <a
            href={primary.logs_url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-[2px] surface-paper font-medium hover:opacity-90"
          >
            เปิด Logs ↗
          </a>
        )}
        {primary.commit_url && (
          <a
            href={primary.commit_url}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 rounded-[2px] bg-[var(--card)] border border-[var(--border)] surface-hover font-medium"
          >
            ดู Commit ↗
          </a>
        )}
      </div>
    </section>
  );
}
