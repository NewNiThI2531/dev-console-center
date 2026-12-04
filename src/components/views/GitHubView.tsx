"use client";

import type { Project, UnlinkedRepo } from "@/types/console";

interface GitHubViewProps {
  items: Project[];
  unlinkedRepos: UnlinkedRepo[];
  activeFilter: string;
  searchQuery: string;
  onInspectProject: (projectId: string) => void;
}

interface RepoRow {
  key: string;
  linked: boolean;
  projectId?: string;
  projectName?: string;
  domain?: string;
  full_name: string;
  is_private: boolean;
  default_branch: string;
  head_sha: string;
  commit_msg: string;
  ci_status: string;
  open_prs: number;
  updated_at: string;
  note?: string;
  url: string;
}

export function GitHubView({
  items,
  unlinkedRepos,
  activeFilter,
  searchQuery,
  onInspectProject,
}: GitHubViewProps) {
  let rows: RepoRow[] = [];

  if (activeFilter !== "unlinked") {
    rows.push(
      ...items
        .filter((p) => p.github)
        .map((p) => ({
          key: `linked-${p.id}`,
          linked: true,
          projectId: p.id,
          projectName: p.name,
          domain: p.domain,
          full_name: p.github!.full_name,
          is_private: p.github!.is_private,
          default_branch: p.github!.default_branch,
          head_sha: p.github!.head_sha,
          commit_msg: p.github!.commit_msg,
          ci_status: p.github!.ci_status,
          open_prs: p.github!.open_prs,
          updated_at: p.updated_at,
          url: p.github!.url,
        }))
    );
  }

  if (activeFilter === "all" || activeFilter === "unlinked") {
    const q = searchQuery.toLowerCase();
    rows.push(
      ...unlinkedRepos
        .filter(
          (r) =>
            !q ||
            r.full_name.toLowerCase().includes(q) ||
            r.commit_msg.toLowerCase().includes(q) ||
            r.head_sha.toLowerCase().includes(q)
        )
        .map((r) => ({
          key: `unlinked-${r.id}`,
          linked: false,
          full_name: r.full_name,
          is_private: r.is_private,
          default_branch: r.default_branch,
          head_sha: r.head_sha,
          commit_msg: r.commit_msg,
          ci_status: r.ci_status,
          open_prs: r.open_prs,
          updated_at: r.updated_at,
          note: r.note,
          url: r.url,
        }))
    );
  }

  if (activeFilter === "ci-fail") {
    rows = rows.filter((r) => r.ci_status === "failing");
  }

  if (!rows.length) {
    return (
      <div className="panel-frame rounded-[3px] p-8 text-center text-xs text-[var(--muted-foreground)]">
        ไม่พบ Repository
      </div>
    );
  }

  return (
    <div className="panel-frame rounded-[4px] overflow-hidden divide-y divide-[var(--border)] text-xs">
      {rows.map((r) => {
        const borderLeft =
          r.ci_status === "failing"
            ? "3px solid var(--error)"
            : r.ci_status === "running"
              ? "3px solid var(--warning)"
              : "3px solid var(--chart-4)";

        return (
          <div
            key={r.key}
            onClick={() => r.projectId && onInspectProject(r.projectId)}
            style={{ borderLeft }}
            className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 surface-hover ${
              r.projectId ? "cursor-pointer" : ""
            }`}
          >
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap font-mono">
                <span className="font-semibold text-[var(--foreground)]">
                  {r.full_name}
                </span>
                <span className="px-1.5 py-0.5 rounded-[2px] tag-github">
                  {r.is_private ? "private" : "public"}
                </span>
                {!r.linked && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-muted">
                    unlinked · {r.note}
                  </span>
                )}
                {r.ci_status === "failing" && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-error">
                    CI fail
                  </span>
                )}
                {r.ci_status === "running" && (
                  <span className="px-1.5 py-0.5 rounded-[2px] tag-warning">
                    CI running
                  </span>
                )}
              </div>
              <div className="font-mono text-[var(--muted-foreground)] truncate">
                {r.default_branch}@{r.head_sha} — {r.commit_msg || "no message"}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 font-mono">
              <span className="text-[var(--muted-foreground)] tabular-nums">
                {r.open_prs} PR · {r.updated_at}
              </span>
              <a
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="px-2.5 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover"
              >
                Repo ↗
              </a>
              {r.domain && (
                <a
                  href={`https://${r.domain}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="px-2.5 py-1 rounded-[2px] surface-paper font-medium"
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
