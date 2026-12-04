import type { DeploymentSummary, VercelInfo } from "@/types/console";

const DEFAULT_BASE_URL = "https://api.vercel.com";

export interface VercelProjectBundle {
  info: VercelInfo;
  recentDeployments: DeploymentSummary[];
  updatedAtIso: string;
}

export interface VercelFetchResult {
  projects: VercelProjectBundle[];
  tokenExpiresAt: string | null;
}

interface ApiProject {
  id: string;
  name: string;
  framework?: string;
  updatedAt?: number;
  link?: {
    type?: string;
    org?: string;
    repo?: string;
    repoId?: number;
  };
  targets?: Record<
    string,
    {
      id?: string;
      url?: string;
      alias?: string[];
    }
  >;
}

interface ApiDeployment {
  uid: string;
  name: string;
  url?: string;
  readyState?: string;
  state?: string;
  target?: string;
  created: number;
  buildingAt?: number;
  ready?: number;
  inspectorUrl?: string;
  regions?: string[];
  meta?: Record<string, string>;
}

function normalizeState(
  readyState?: string,
  state?: string
): DeploymentSummary["ready_state"] {
  const s = (readyState || state || "READY").trim().toUpperCase();
  if (s === "ERROR") return "ERROR";
  if (s === "BUILDING" || s === "INITIALIZING" || s === "QUEUED")
    return "BUILDING";
  if (s === "CANCELED") return "CANCELED";
  return "READY";
}

function extractSha(meta?: Record<string, string>): string {
  if (!meta) return "";
  for (const k of [
    "githubCommitSha",
    "gitlabCommitSha",
    "bitbucketCommitSha",
    "commitSha",
  ]) {
    const v = meta[k]?.trim();
    if (v) return v.slice(0, 7);
  }
  return "";
}

function computeBuildSec(d: ApiDeployment): number {
  if (d.buildingAt && d.ready && d.ready > d.buildingAt) {
    return Math.round((d.ready - d.buildingAt) / 1000);
  }
  if (d.created && d.ready && d.ready > d.created) {
    return Math.round((d.ready - d.created) / 1000);
  }
  if (
    d.buildingAt &&
    (d.readyState === "BUILDING" || d.state === "BUILDING")
  ) {
    return Math.max(0, Math.round((Date.now() - d.buildingAt) / 1000));
  }
  return 0;
}

function prettyFramework(fw?: string): string {
  switch ((fw || "").toLowerCase().trim()) {
    case "nextjs":
      return "Next.js";
    case "astro":
      return "Astro";
    case "vite":
      return "Vite";
    case "remix":
      return "Remix";
    case "nuxtjs":
      return "Nuxt";
    case "sveltekit":
      return "SvelteKit";
    case "":
      return "Web App";
    default:
      return fw || "Web App";
  }
}

async function fetchJson<T>(
  baseUrl: string,
  reqPath: string,
  token: string,
  teamId: string,
  timeoutMs: number
): Promise<T> {
  let fullUrl = `${baseUrl}${reqPath}`;
  if (teamId) {
    fullUrl += `${fullUrl.includes("?") ? "&" : "?"}teamId=${encodeURIComponent(teamId)}`;
  }
  const res = await fetch(fullUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": "devconsole/2.0",
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Vercel API ${res.status} on ${reqPath}`);
  }
  return (await res.json()) as T;
}

async function fetchVercelTokenExpiration(
  base: string,
  token: string,
  timeoutMs: number
): Promise<string | null> {
  try {
    const res = await fetch(`${base}/v5/user/tokens/current`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "devconsole/2.0",
      },
      signal: AbortSignal.timeout(Math.min(timeoutMs, 4000)),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      token?: { expiresAt?: number | null };
    };
    const exp = data.token?.expiresAt;
    if (typeof exp === "number" && exp > 0) {
      return new Date(exp).toISOString();
    }
    if (data.token) return "never";
    return null;
  } catch {
    return null;
  }
}

export async function fetchVercelProjects(
  token: string,
  teamId = "",
  timeoutMs = 8000,
  baseUrl = DEFAULT_BASE_URL
): Promise<VercelFetchResult> {
  if (!token) throw new Error("VERCEL_TOKEN not configured");

  const base = baseUrl.replace(/\/$/, "");
  const [pResp, tokenExpiresAt] = await Promise.all([
    fetchJson<{ projects: ApiProject[] }>(
      base,
      "/v9/projects?limit=50",
      token,
      teamId,
      timeoutMs
    ),
    fetchVercelTokenExpiration(base, token, timeoutMs),
  ]);

  const projects = pResp.projects || [];
  const results = new Array<VercelProjectBundle>(projects.length);
  let cursor = 0;

  async function worker() {
    while (cursor < projects.length) {
      const idx = cursor++;
      const p = projects[idx];

      const gitRepo =
        p.link?.org && p.link?.repo ? `${p.link.org}/${p.link.repo}` : "";

      const domains: string[] = [];
      let apiDeps: ApiDeployment[] = [];

      await Promise.all([
        (async () => {
          try {
            const dResp = await fetchJson<{
              domains: Array<{ name: string; verified?: boolean }>;
            }>(
              base,
              `/v9/projects/${encodeURIComponent(p.id)}/domains`,
              token,
              teamId,
              timeoutMs
            );
            for (const d of dResp.domains || []) {
              if (d.name) domains.push(d.name);
            }
          } catch {
            // Fallback to targets below
          }
        })(),
        (async () => {
          try {
            const depResp = await fetchJson<{ deployments: ApiDeployment[] }>(
              base,
              `/v6/deployments?projectId=${encodeURIComponent(p.id)}&limit=10`,
              token,
              teamId,
              timeoutMs
            );
            apiDeps = depResp.deployments || [];
          } catch {
            apiDeps = [];
          }
        })(),
      ]);

      if (domains.length === 0 && p.targets?.production) {
        for (const alias of p.targets.production.alias || []) {
          if (alias) domains.push(alias);
        }
        if (domains.length === 0 && p.targets.production.url) {
          domains.push(p.targets.production.url);
        }
      }

      let latestProd: DeploymentSummary | undefined;
      let activeProd: DeploymentSummary | undefined;
      const previews: string[] = [];
      const recent: DeploymentSummary[] = [];
      let region = "iad1";

      for (const d of apiDeps) {
        const readyState = normalizeState(d.readyState, d.state);
        const sha = extractSha(d.meta);
        const buildSec = computeBuildSec(d);
        const createdAt = new Date(d.created).toISOString();
        const logsUrl =
          d.inspectorUrl || `https://vercel.com/deployments/${d.uid}`;
        if (d.regions?.[0]) region = d.regions[0];

        const summary: DeploymentSummary = {
          dpl_id: d.uid.slice(0, 10),
          ready_state: readyState,
          commit_sha: sha,
          build_sec: buildSec,
          url: d.url,
          logs_url: logsUrl,
          target: d.target,
          created_at: createdAt,
        };
        recent.push(summary);

        const isProd = d.target === "production" || !d.target;
        if (isProd) {
          if (!latestProd) latestProd = summary;
          if (!activeProd && readyState === "READY") activeProd = summary;
        } else if (readyState === "READY" && d.url && previews.length < 3) {
          previews.push(d.url);
        }
      }

      if (domains.length === 0 && activeProd?.url) {
        domains.push(activeProd.url);
      }

      // Critical Accuracy Rule: track BOTH latest_deployment (ERROR/BUILDING) and prod_deployment (previous READY SHA still served)
      const readyState = latestProd?.ready_state || "READY";
      const dplId = latestProd?.dpl_id || "";
      const latestSha = latestProd?.commit_sha || "";
      const deployedSha = activeProd?.commit_sha || latestSha;
      const buildSec = latestProd?.build_sec || 0;
      const logsUrl =
        latestProd?.logs_url ||
        `https://vercel.com/dashboard?search=${encodeURIComponent(p.name)}`;

      let dashUrl = `https://vercel.com/dashboard?search=${encodeURIComponent(p.name)}`;
      if (latestProd?.logs_url.includes("vercel.com/")) {
        const marker = `/${p.name}/`;
        const cut = latestProd.logs_url.indexOf(marker);
        if (cut > 0) {
          dashUrl = latestProd.logs_url.slice(0, cut + p.name.length + 1);
        }
      }

      let updatedMs = p.updatedAt || Date.now();
      if (latestProd) {
        const depMs = new Date(latestProd.created_at).getTime();
        if (depMs > updatedMs) updatedMs = depMs;
      }

      results[idx] = {
        info: {
          project_id: p.id,
          project: p.name,
          framework: prettyFramework(p.framework),
          git_repo: gitRepo || undefined,
          dpl_id: dplId,
          ready_state: readyState,
          deployed_sha: deployedSha,
          latest_sha: latestSha,
          build_sec: buildSec,
          region,
          domains,
          previews,
          url: dashUrl,
          logs_url: logsUrl,
          latest_deployment: latestProd,
          prod_deployment: activeProd,
        },
        recentDeployments: recent,
        updatedAtIso: new Date(updatedMs).toISOString(),
      };
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(10, projects.length) }, () => worker())
  );
  return { projects: results, tokenExpiresAt };
}
