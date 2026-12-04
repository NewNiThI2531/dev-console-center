"use client";

import type { Project } from "@/types/console";

interface VercelViewProps {
  items: Project[];
  onInspectProject: (projectId: string) => void;
}

export function VercelView({ items, onInspectProject }: VercelViewProps) {
  const vcProjects = items.filter((p) => p.vercel);

  if (!vcProjects.length) {
    return (
      <div className="panel-frame rounded-[3px] p-8 text-center text-xs text-[var(--muted-foreground)]">
        ไม่พบ Deployment
      </div>
    );
  }

  return (
    <div className="panel-frame rounded-[4px] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[700px] text-xs">
          <thead>
            <tr className="border-b border-[var(--border)] font-mono text-[var(--muted-foreground)] panel-header">
              <th className="py-2.5 px-3.5 font-normal">Project / Domain</th>
              <th className="py-2.5 px-3.5 font-normal">State</th>
              <th className="py-2.5 px-3.5 font-normal">
                Deployed SHA / Drift
              </th>
              <th className="py-2.5 px-3.5 font-normal">Previews</th>
              <th className="py-2.5 px-3.5 font-normal text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {vcProjects.map((p) => {
              const v = p.vercel!;
              const st = p.status;
              const borderLeft =
                st === "error"
                  ? "3px solid var(--error)"
                  : st === "building"
                    ? "3px solid var(--warning)"
                    : "3px solid transparent";

              return (
                <tr
                  key={p.id}
                  onClick={() => onInspectProject(p.id)}
                  style={{ borderLeft }}
                  className="surface-hover cursor-pointer"
                >
                  <td className="py-2.5 px-3.5">
                    <div className="font-medium">{v.project}</div>
                    {p.domain && (
                      <a
                        href={`https://${p.domain}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-[var(--link)] hover:underline"
                      >
                        {p.domain} ↗
                      </a>
                    )}
                  </td>

                  <td className="py-2.5 px-3.5 font-mono">
                    <span
                      className={`px-1.5 py-0.5 rounded-[2px] ${
                        st === "error"
                          ? "tag-error"
                          : st === "building"
                            ? "tag-warning"
                            : "tag-vercel"
                      }`}
                    >
                      {v.ready_state}
                    </span>
                    <div className="text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                      {v.build_sec}s · {v.region}
                    </div>
                  </td>

                  <td className="py-2.5 px-3.5 font-mono">
                    <div>
                      {v.dpl_id || "—"} · #{v.deployed_sha || v.latest_sha || "—"}
                    </div>
                    {p.has_drift && p.github ? (
                      <div className="text-[var(--warning)] mt-0.5">
                        behind {p.github.default_branch}@{p.github.head_sha}
                      </div>
                    ) : (
                      <div className="text-[var(--muted-foreground)] mt-0.5">
                        synced with {p.github?.default_branch || "main"}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3.5 font-mono">
                    {v.previews.length > 0 ? (
                      v.previews.map((url) => (
                        <a
                          key={url}
                          href={`https://${url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="block text-[var(--link)] hover:underline truncate max-w-[200px]"
                        >
                          {url} ↗
                        </a>
                      ))
                    ) : (
                      <span className="text-[var(--muted-foreground)]">—</span>
                    )}
                  </td>

                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap font-mono">
                    <a
                      href={v.logs_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="px-2 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover mr-1"
                    >
                      Logs ↗
                    </a>
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="px-2 py-1 rounded-[2px] surface-paper font-medium"
                    >
                      Dashboard ↗
                    </a>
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
