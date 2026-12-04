import type { GitHubInfo } from "@/types/console";

const DEFAULT_BASE_URL = "https://api.github.com";

interface ApiRepo {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
  pushed_at: string;
  archived: boolean;
}

interface ApiCommitResp {
  sha: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: { date?: string };
  };
}

interface ApiCheckRunsResp {
  total_count: number;
  check_runs?: Array<{
    status: string;
    conclusion: string | null;
  }>;
}

export interface GitHubFetchResult {
  repos: GitHubInfo[];
  tokenExpiresAt: string | null;
}

async function fetchJsonWithHeaders<T>(
  url: string,
  token: string,
  timeoutMs: number
): Promise<{ data: T; headers: Headers }> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "devconsole/2.0",
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} on ${url}`);
  }
  return { data: (await res.json()) as T, headers: res.headers };
}

async function fetchJson<T>(
  url: string,
  token: string,
  timeoutMs: number
): Promise<T> {
  const { data } = await fetchJsonWithHeaders<T>(url, token, timeoutMs);
  return data;
}

function parseGitHubExpiration(raw: string | null): string | null {
  if (!raw || !raw.trim()) return "never";
  const parsed = new Date(raw.trim());
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }
  return raw.trim();
}

function summarizeChecks(resp: ApiCheckRunsResp): GitHubInfo["ci_status"] {
  const runs = resp.check_runs || [];
  if (!resp.total_count || runs.length === 0) return "none";
  let hasRunning = false;
  for (const run of runs) {
    if (run.status !== "completed") {
      hasRunning = true;
      continue;
    }
    if (
      run.conclusion === "failure" ||
      run.conclusion === "timed_out" ||
      run.conclusion === "action_required" ||
      run.conclusion === "startup_failure"
    ) {
      return "failing";
    }
  }
  return hasRunning ? "running" : "passing";
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

export async function fetchGitHubRepos(
  token: string,
  timeoutMs = 8000,
  baseUrl = DEFAULT_BASE_URL
): Promise<GitHubFetchResult> {
  if (!token) throw new Error("GITHUB_TOKEN not configured");

  const base = baseUrl.replace(/\/$/, "");
  const allRepos: ApiRepo[] = [];
  let tokenExpiresAt: string | null = null;

  for (let page = 1; page <= 2; page++) {
    const url = `${base}/user/repos?sort=pushed&direction=desc&per_page=50&page=${page}&affiliation=owner,collaborator`;
    try {
      const { data: batch, headers } = await fetchJsonWithHeaders<ApiRepo[]>(
        url,
        token,
        timeoutMs
      );
      if (page === 1) {
        tokenExpiresAt = parseGitHubExpiration(
          headers.get("github-authentication-token-expiration")
        );
      }
      allRepos.push(...batch);
      if (batch.length < 50) break;
    } catch (err) {
      if (page === 1) throw err;
      break;
    }
  }

  const activeRepos = allRepos.filter((r) => !r.archived).slice(0, 40);

  const repos = await mapWithConcurrency(activeRepos, 12, async (repo) => {
    const branch = repo.default_branch || "main";
    const info: GitHubInfo = {
      id: repo.id,
      full_name: repo.full_name,
      is_private: repo.private,
      default_branch: branch,
      head_sha: "",
      commit_msg: "",
      ci_status: "none",
      open_prs: 0,
      url: repo.html_url,
      commit_url: repo.html_url,
      pushed_at: repo.pushed_at,
    };

    const commitTask = (async () => {
      try {
        const commit = await fetchJson<ApiCommitResp>(
          `${base}/repos/${repo.full_name}/commits/${encodeURIComponent(branch)}`,
          token,
          timeoutMs
        );
        if (commit.sha) {
          info.head_sha_full = commit.sha;
          info.head_sha = commit.sha.slice(0, 7);
          const rawMsg = commit.commit?.message || "";
          info.commit_msg = rawMsg.split("\n")[0]?.trim() || "";
          info.commit_url =
            commit.html_url || `${repo.html_url}/commit/${info.head_sha}`;
          if (commit.commit?.author?.date) {
            if (
              new Date(commit.commit.author.date).getTime() >
              new Date(info.pushed_at).getTime()
            ) {
              info.pushed_at = commit.commit.author.date;
            }
          }

          try {
            const checks = await fetchJson<ApiCheckRunsResp>(
              `${base}/repos/${repo.full_name}/commits/${commit.sha}/check-runs?per_page=20`,
              token,
              timeoutMs
            );
            info.ci_status = summarizeChecks(checks);
          } catch {
            // Non-fatal
          }
        }
      } catch {
        // Non-fatal
      }
    })();

    const prsTask = (async () => {
      try {
        const prs = await fetchJson<Array<{ number: number }>>(
          `${base}/repos/${repo.full_name}/pulls?state=open&per_page=30`,
          token,
          timeoutMs
        );
        info.open_prs = prs.length;
      } catch {
        // Non-fatal
      }
    })();

    await Promise.all([commitTask, prsTask]);
    return info;
  });

  return { repos, tokenExpiresAt };
}
