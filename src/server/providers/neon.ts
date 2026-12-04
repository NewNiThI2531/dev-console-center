import type { NeonBranchDetail, NeonInfo } from "@/types/console";

const DEFAULT_BASE_URL = "https://console.neon.tech/api/v2";

interface ApiNeonProject {
  id: string;
  name: string;
  region_id?: string;
  pg_version?: number;
  synthetic_storage_size?: number;
  compute_time_seconds?: number;
  active_time_seconds?: number;
  default_endpoint_settings?: {
    autoscaling_limit_min_cu?: number;
    autoscaling_limit_max_cu?: number;
  };
}

interface ApiEndpointsResp {
  endpoints?: Array<{
    id: string;
    current_state?: string;
    autoscaling_limit_min_cu?: number;
    autoscaling_limit_max_cu?: number;
  }>;
}

interface ApiBranchesResp {
  branches?: Array<{
    id: string;
    name: string;
    primary?: boolean;
    updated_at?: string;
  }>;
}

async function fetchJson<T>(
  url: string,
  apiKey: string,
  timeoutMs: number
): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "User-Agent": "devconsole/2.0",
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Neon API ${res.status} on ${url}`);
  }
  return (await res.json()) as T;
}

function formatCu(minCu?: number, maxCu?: number): string {
  const min = minCu && minCu > 0 ? minCu : 0.25;
  const max = maxCu && maxCu > 0 ? maxCu : min;
  if (max === min) return `${min} CU`;
  return `${min}–${max} CU`;
}

export interface NeonFetchResult {
  projects: NeonInfo[];
  tokenExpiresAt: string | null;
}

interface ApiNeonOrganizationsResp {
  organizations?: Array<{
    id: string;
    name?: string;
  }>;
}

const cachedOrgIds = new Map<string, string[]>();

async function fetchNeonOrgIds(
  base: string,
  apiKey: string,
  timeoutMs: number
): Promise<string[]> {
  const envOrgId = process.env.NEON_ORG_ID?.trim();
  if (envOrgId) return [envOrgId];

  const cached = cachedOrgIds.get(apiKey);
  if (cached && cached.length > 0) return cached;

  const orgResp = await fetchJson<ApiNeonOrganizationsResp>(
    `${base}/users/me/organizations`,
    apiKey,
    timeoutMs
  );
  const ids = (orgResp.organizations || []).map((o) => o.id).filter(Boolean);
  if (ids.length > 0) {
    cachedOrgIds.set(apiKey, ids);
  }
  return ids;
}

export async function fetchNeonProjects(
  apiKey: string,
  timeoutMs = 8000,
  baseUrl = DEFAULT_BASE_URL
): Promise<NeonFetchResult> {
  if (!apiKey) throw new Error("NEON_API_KEY not configured");

  const base = baseUrl.replace(/\/$/, "");
  let projects: ApiNeonProject[] = [];

  const envOrgId = process.env.NEON_ORG_ID?.trim();
  if (envOrgId) {
    const resp = await fetchJson<{ projects: ApiNeonProject[] }>(
      `${base}/projects?limit=50&org_id=${encodeURIComponent(envOrgId)}`,
      apiKey,
      timeoutMs
    );
    projects = resp.projects || [];
  } else {
    const cached = cachedOrgIds.get(apiKey);
    if (cached && cached.length > 0) {
      const lists = await Promise.all(
        cached.map((orgId) =>
          fetchJson<{ projects: ApiNeonProject[] }>(
            `${base}/projects?limit=50&org_id=${encodeURIComponent(orgId)}`,
            apiKey,
            timeoutMs
          )
        )
      );
      projects = lists.flatMap((r) => r.projects || []);
    } else {
      try {
        const resp = await fetchJson<{ projects: ApiNeonProject[] }>(
          `${base}/projects?limit=50`,
          apiKey,
          timeoutMs
        );
        projects = resp.projects || [];
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (!msg.includes("400")) throw err;

        const orgIds = await fetchNeonOrgIds(base, apiKey, timeoutMs);
        if (orgIds.length === 0) throw err;

        const lists = await Promise.all(
          orgIds.map((orgId) =>
            fetchJson<{ projects: ApiNeonProject[] }>(
              `${base}/projects?limit=50&org_id=${encodeURIComponent(orgId)}`,
              apiKey,
              timeoutMs
            )
          )
        );
        projects = lists.flatMap((r) => r.projects || []);
      }
    }
  }
  const results = new Array<NeonInfo>(projects.length);
  let cursor = 0;

  async function worker() {
    while (cursor < projects.length) {
      const idx = cursor++;
      const p = projects[idx];

      let state: "active" | "idle" = "idle";
      let minCu = p.default_endpoint_settings?.autoscaling_limit_min_cu;
      let maxCu = p.default_endpoint_settings?.autoscaling_limit_max_cu;

      const branches: string[] = [];
      const branchDetails: NeonBranchDetail[] = [];

      await Promise.all([
        (async () => {
          try {
            const epResp = await fetchJson<ApiEndpointsResp>(
              `${base}/projects/${encodeURIComponent(p.id)}/endpoints`,
              apiKey,
              timeoutMs
            );
            for (const ep of epResp.endpoints || []) {
              if (ep.current_state?.toLowerCase() === "active") {
                state = "active";
              }
              if (ep.autoscaling_limit_min_cu)
                minCu = ep.autoscaling_limit_min_cu;
              if (ep.autoscaling_limit_max_cu)
                maxCu = ep.autoscaling_limit_max_cu;
            }
          } catch {
            // Non-fatal
          }
        })(),
        (async () => {
          try {
            const brResp = await fetchJson<ApiBranchesResp>(
              `${base}/projects/${encodeURIComponent(p.id)}/branches`,
              apiKey,
              timeoutMs
            );
            for (const b of brResp.branches || []) {
              branches.push(b.name);
              branchDetails.push({
                id: b.id,
                name: b.name,
                primary: Boolean(b.primary),
                updated_at: b.updated_at || new Date().toISOString(),
              });
            }
          } catch {
            // Non-fatal
          }
        })(),
      ]);
      if (branches.length === 0) branches.push("main");

      const storageMb = Math.max(
        0,
        Math.round((p.synthetic_storage_size || 0) / (1024 * 1024))
      );
      const computeSecs = p.compute_time_seconds || p.active_time_seconds || 0;
      const computeHrs = Math.round(computeSecs / 3600);

      results[idx] = {
        project_id: p.id,
        project: p.name,
        pg_version: p.pg_version ? `PG ${p.pg_version}` : "PG 16",
        state,
        compute_cu: formatCu(minCu, maxCu),
        storage_mb: storageMb,
        quota_mb: 1024,
        compute_hrs: computeHrs,
        compute_quota_hrs: 190,
        branches,
        branch_details: branchDetails,
        region: (p.region_id || "ap-southeast-1").replace(/^aws-/, ""),
        url: `https://console.neon.tech/app/projects/${p.id}`,
      };
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(10, projects.length) }, () => worker())
  );
  return {
    projects: results,
    tokenExpiresAt: process.env.NEON_API_KEY_EXPIRES_AT?.trim() || "never",
  };
}
