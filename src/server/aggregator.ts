import type {
  CloudinaryInfo,
  DeploymentSummary,
  EventItem,
  GitHubInfo,
  Incident,
  NeonBranchDetail,
  NeonInfo,
  Project,
  ProjectDetailResponse,
  ProjectLink,
  ProviderHealthMap,
  ProviderStatus,
  SnapshotResponse,
  UnlinkedDB,
  UnlinkedRepo,
  UpsertLinkRequest,
  VercelInfo,
} from "@/types/console";
import { getServerConfig } from "./config";
import { getStore } from "./db";
import { buildDemoDataset } from "./demo";
import { fetchGitHubRepos } from "./providers/github";
import { checkDomainsHealth, type HealthProbeResult } from "./providers/health";
import { fetchNeonProjects } from "./providers/neon";
import { fetchCloudinaryUsage } from "./providers/cloudinary";
import {
  fetchVercelProjects,
  type VercelProjectBundle,
} from "./providers/vercel";

interface AggregatorCache {
  snapshot: SnapshotResponse | null;
  cachedAtMs: number;
  inflight: Promise<SnapshotResponse> | null;
  deploymentsByProject: Map<string, DeploymentSummary[]>;
  branchesByDb: Map<string, NeonBranchDetail[]>;
}

const globalForCache = globalThis as unknown as {
  __devconsoleAggCache?: AggregatorCache;
};

function getCache(): AggregatorCache {
  if (!globalForCache.__devconsoleAggCache) {
    globalForCache.__devconsoleAggCache = {
      snapshot: null,
      cachedAtMs: 0,
      inflight: null,
      deploymentsByProject: new Map(),
      branchesByDb: new Map(),
    };
  }
  return globalForCache.__devconsoleAggCache;
}

export function getCachedSnapshot(): SnapshotResponse | null {
  const cfg = getServerConfig();
  const cache = getCache();
  if (cache.snapshot && Date.now() - cache.cachedAtMs < cfg.cacheTtlMs) {
    return {
      ...cache.snapshot,
      meta: { ...cache.snapshot.meta, cached: true },
    };
  }
  return null;
}

export function invalidateSnapshotCache(): void {
  const cache = getCache();
  cache.snapshot = null;
  cache.cachedAtMs = 0;
  cache.inflight = null;
}

function cleanDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

function humanAge(nowMs: number, iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const diffMins = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function computeDrift(gh?: GitHubInfo | null, vc?: VercelInfo | null): boolean {
  if (!gh || !vc) return false;
  if (!gh.head_sha || !vc.deployed_sha) return false;
  return gh.head_sha.toLowerCase() !== vc.deployed_sha.toLowerCase();
}

function deriveStatus(
  vc: VercelInfo | null | undefined,
  httpCode: number
): Project["status"] {
  if (httpCode >= 400) return "error";
  if (vc?.ready_state === "ERROR") return "error";
  if (vc?.ready_state === "BUILDING") return "building";
  return "ready";
}

function formatHHMM(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "00:00";
  return d.toTimeString().slice(0, 5);
}

function synthesizeEvents(projects: Project[], nowIso: string): EventItem[] {
  const events: EventItem[] = [];
  for (const p of projects) {
    if (p.vercel?.latest_deployment) {
      const d = p.vercel.latest_deployment;
      const ts = d.created_at || p.updated_iso;
      const branch = p.github?.default_branch || "main";
      let kind: EventItem["kind"] = "web";
      let msg = `Promoted ${d.dpl_id} to ${p.domain || p.vercel.project} (${d.build_sec}s)`;
      if (d.ready_state === "ERROR") {
        kind = "error";
        msg = `Build failed on ${branch}@${d.commit_sha} (${d.build_sec}s)`;
      } else if (d.ready_state === "BUILDING") {
        kind = "building";
        msg = `Building ${d.dpl_id} from ${branch}@${d.commit_sha} (${d.build_sec}s)`;
      }
      events.push({
        time: formatHHMM(ts),
        timestamp: ts,
        kind,
        actor: "Vercel",
        project: p.name,
        msg,
        url: d.logs_url,
      });
    }

    if (p.github?.head_sha) {
      const ts = p.github.pushed_at || nowIso;
      events.push({
        time: formatHHMM(ts),
        timestamp: ts,
        kind: "github",
        actor: "GitHub",
        project: p.name,
        msg: `${p.github.default_branch}@${p.github.head_sha} — ${p.github.commit_msg}`,
        url: p.github.commit_url,
      });
    }

    if (p.neon && p.neon.branches.length > 1) {
      const ts = new Date(
        new Date(p.updated_iso).getTime() - 18 * 60_000
      ).toISOString();
      events.push({
        time: formatHHMM(ts),
        timestamp: ts,
        kind: "neon",
        actor: "Neon",
        project: p.name,
        msg: `Active branch ${p.neon.branches[p.neon.branches.length - 1]} (${p.neon.storage_mb} MB · ${p.neon.pg_version})`,
        url: p.neon.url,
      });
    }
  }

  return events
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    )
    .slice(0, 10);
}

export async function getSnapshot(
  forceRefresh = false
): Promise<SnapshotResponse> {
  const cfg = getServerConfig();
  const cache = getCache();

  if (
    !forceRefresh &&
    cache.snapshot &&
    Date.now() - cache.cachedAtMs < cfg.cacheTtlMs
  ) {
    return {
      ...cache.snapshot,
      meta: { ...cache.snapshot.meta, cached: true },
    };
  }

  if (!forceRefresh && cache.inflight) {
    return cache.inflight;
  }

  const task = computeSnapshot(forceRefresh);
  if (!forceRefresh) {
    cache.inflight = task;
  }
  try {
    return await task;
  } finally {
    if (cache.inflight === task) {
      cache.inflight = null;
    }
  }
}

async function computeSnapshot(
  forceRefresh: boolean
): Promise<SnapshotResponse> {
  const cfg = getServerConfig();
  const cache = getCache();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const store = getStore();
  const [links, runtimeMap, pinOverrides] = await Promise.all([
    store.listLinks(),
    store.listRuntimeStates(),
    store.listPinOverrides(),
  ]);

  let vcList: VercelProjectBundle[] = [];
  let ghList: GitHubInfo[] = [];
  let neonList: NeonInfo[] = [];
  let cloudinaryInfo: CloudinaryInfo | null = null;
  let healthMap = new Map<string, HealthProbeResult>();

  let demoNames: Record<string, string> = {};
  let demoPins: Record<string, boolean> = {};
  let demoNeonMap: Record<string, string> = {};

  const providerHealth: ProviderHealthMap = {
    github: { status: "unconfigured", latency_ms: 0, checked_at: nowIso },
    vercel: { status: "unconfigured", latency_ms: 0, checked_at: nowIso },
    neon: { status: "unconfigured", latency_ms: 0, checked_at: nowIso },
    cloudinary: { status: "unconfigured", latency_ms: 0, checked_at: nowIso },
    health: { status: "ok", latency_ms: 0, checked_at: nowIso },
  };

  if (cfg.demoMode) {
    const ds = buildDemoDataset(nowMs, forceRefresh);
    vcList = ds.vercelProjects;
    ghList = ds.githubRepos;
    neonList = ds.neonProjects;
    cloudinaryInfo = ds.cloudinary;
    demoNames = ds.displayNames;
    demoPins = ds.defaultPins;
    demoNeonMap = ds.defaultNeonMap;

    for (const [domain, ms] of Object.entries(ds.latencies)) {
      healthMap.set(domain, { domain, httpCode: 200, latencyMs: ms, ok: true });
    }

    const demoExpIso = new Date(nowMs + 90 * 24 * 60 * 60 * 1000).toISOString();
    const demoStatus: ProviderStatus = {
      status: "demo",
      message: "demo dataset active",
      latency_ms: 8,
      checked_at: nowIso,
      token_expires_at: demoExpIso,
    };
    providerHealth.github = demoStatus;
    providerHealth.vercel = demoStatus;
    providerHealth.neon = { ...demoStatus, token_expires_at: "never" };
    providerHealth.cloudinary = { ...demoStatus, token_expires_at: "never" };
    providerHealth.health = demoStatus;
  } else {
    // Concurrent fan-out with graceful partial degradation
    const runProvider = async <T>(
      configured: boolean,
      unconfiguredMsg: string,
      fn: () => Promise<T>
    ): Promise<{ data: T | null; status: ProviderStatus }> => {
      if (!configured) {
        return {
          data: null,
          status: {
            status: "unconfigured",
            message: unconfiguredMsg,
            latency_ms: 0,
            checked_at: nowIso,
          },
        };
      }
      const start = performance.now();
      try {
        const data = await fn();
        return {
          data,
          status: {
            status: "ok",
            latency_ms: Math.round(performance.now() - start),
            checked_at: nowIso,
          },
        };
      } catch (err) {
        return {
          data: null,
          status: {
            status: "degraded",
            message: err instanceof Error ? err.message : "request failed",
            latency_ms: Math.round(performance.now() - start),
            checked_at: nowIso,
          },
        };
      }
    };

    const ghPromise = runProvider(
      Boolean(cfg.githubToken),
      "GITHUB_TOKEN not set",
      () => fetchGitHubRepos(cfg.githubToken, cfg.providerTimeoutMs)
    );
    const vcPromise = runProvider(
      Boolean(cfg.vercelToken),
      "VERCEL_TOKEN not set",
      () =>
        fetchVercelProjects(
          cfg.vercelToken,
          cfg.vercelTeamId,
          cfg.providerTimeoutMs
        )
    );
    const neonPromise = runProvider(
      Boolean(cfg.neonApiKey),
      "NEON_API_KEY not set",
      () => fetchNeonProjects(cfg.neonApiKey, cfg.providerTimeoutMs)
    );
    const hasCloudinary = Boolean(
      cfg.cloudinaryCloudName && cfg.cloudinaryApiKey && cfg.cloudinaryApiSecret
    );
    const cldPromise = runProvider(
      hasCloudinary,
      "CLOUDINARY credentials not set",
      () =>
        fetchCloudinaryUsage(
          cfg.cloudinaryCloudName,
          cfg.cloudinaryApiKey,
          cfg.cloudinaryApiSecret,
          cfg.providerTimeoutMs
        )
    );

    // Start live HTTP health probes as soon as Vercel projects resolve (overlaps with GitHub & Neon)
    const healthPromise = vcPromise.then(async (vcOut) => {
      const start = performance.now();
      const vcProjects = vcOut.data?.projects || [];
      const linkByVcEarly = new Map<string, ProjectLink>();
      const domainsToProbe: string[] = [];
      for (const l of links) {
        if (l.vercel_project_id) linkByVcEarly.set(l.vercel_project_id, l);
        if (l.custom_domain) {
          const cleaned = cleanDomain(l.custom_domain);
          if (cleaned) domainsToProbe.push(cleaned);
        }
      }
      for (const vp of vcProjects) {
        const link = linkByVcEarly.get(vp.info.project_id);
        const dom = cleanDomain(link?.custom_domain || vp.info.domains[0] || "");
        if (dom) domainsToProbe.push(dom);
      }
      const probed = await checkDomainsHealth(
        domainsToProbe,
        cfg.healthTimeoutMs,
        12
      );
      return {
        map: probed,
        latencyMs: Math.round(performance.now() - start),
      };
    });

    const [ghRes, vcRes, neonRes, cldRes, healthRes] = await Promise.all([
      ghPromise,
      vcPromise,
      neonPromise,
      cldPromise,
      healthPromise,
    ]);

    ghList = ghRes.data?.repos || [];
    vcList = vcRes.data?.projects || [];
    neonList = neonRes.data?.projects || [];
    cloudinaryInfo = cldRes.data?.info || null;
    healthMap = healthRes.map;
    providerHealth.github = {
      ...ghRes.status,
      token_expires_at:
        ghRes.data?.tokenExpiresAt ??
        process.env.GITHUB_TOKEN_EXPIRES_AT?.trim() ??
        null,
    };
    providerHealth.vercel = {
      ...vcRes.status,
      token_expires_at:
        vcRes.data?.tokenExpiresAt ??
        process.env.VERCEL_TOKEN_EXPIRES_AT?.trim() ??
        null,
    };
    providerHealth.neon = {
      ...neonRes.status,
      token_expires_at:
        neonRes.data?.tokenExpiresAt ??
        process.env.NEON_API_KEY_EXPIRES_AT?.trim() ??
        null,
    };
    providerHealth.cloudinary = {
      ...cldRes.status,
      token_expires_at: cldRes.data?.tokenExpiresAt ?? null,
    };
    providerHealth.health = {
      status: "ok",
      latency_ms: healthRes.latencyMs,
      checked_at: nowIso,
    };
  }

  const ghByName = new Map<string, GitHubInfo>();
  for (const r of ghList) ghByName.set(r.full_name.toLowerCase(), r);

  const neonById = new Map<string, NeonInfo>();
  const branchesByDb = new Map<string, NeonBranchDetail[]>();
  for (const db of neonList) {
    neonById.set(db.project_id, db);
    branchesByDb.set(db.project_id, db.branch_details || []);
  }

  const vcById = new Map<string, VercelProjectBundle>();
  const deploymentsByProject = new Map<string, DeploymentSummary[]>();
  for (const vp of vcList) {
    vcById.set(vp.info.project_id, vp);
    deploymentsByProject.set(vp.info.project_id, vp.recentDeployments);
  }

  const linkByVc = new Map<string, ProjectLink>();
  const extraLinks: ProjectLink[] = [];
  for (const l of links) {
    if (l.vercel_project_id && vcById.has(l.vercel_project_id)) {
      linkByVc.set(l.vercel_project_id, l);
      continue;
    }
    if (
      l.display_name ||
      l.github_repo_full_name ||
      l.neon_project_id ||
      l.custom_domain
    ) {
      extraLinks.push(l);
    }
  }

  const usedGh = new Set<string>();
  const usedNeon = new Set<string>();
  const projects: Project[] = [];

  for (const vp of vcList) {
    const vInfo = vp.info;
    const link = linkByVc.get(vInfo.project_id);
    const projId = vInfo.project_id;

    const name =
      link?.display_name || demoNames[projId] || vInfo.project;

    const repoKey = (
      link?.github_repo_full_name ||
      vInfo.git_repo ||
      ""
    ).toLowerCase();
    let ghInfo: GitHubInfo | null = null;
    if (repoKey && ghByName.has(repoKey)) {
      ghInfo = ghByName.get(repoKey)!;
      usedGh.add(repoKey);
    }

    let neonId = link?.neon_project_id || demoNeonMap[projId] || "";
    if (!neonId) {
      const heuristic = neonList.find(
        (db) =>
          !usedNeon.has(db.project_id) &&
          db.project.toLowerCase() === vInfo.project.toLowerCase()
      );
      if (heuristic) neonId = heuristic.project_id;
    }
    let neonInfo: NeonInfo | null = null;
    if (neonId && neonById.has(neonId)) {
      neonInfo = neonById.get(neonId)!;
      usedNeon.add(neonId);
    }

    const domain = cleanDomain(
      link?.custom_domain || vInfo.domains[0] || ""
    );

    let pinned = Boolean(demoPins[projId]);
    if (link) {
      pinned = link.pinned;
    } else if (pinOverrides.has(projId)) {
      pinned = Boolean(pinOverrides.get(projId));
    }

    let updatedIso = vp.updatedAtIso || nowIso;
    if (
      ghInfo?.pushed_at &&
      new Date(ghInfo.pushed_at).getTime() > new Date(updatedIso).getTime()
    ) {
      updatedIso = ghInfo.pushed_at;
    }
    const updatedMins = Math.max(
      0,
      Math.floor((nowMs - new Date(updatedIso).getTime()) / 60_000)
    );

    projects.push({
      id: projId,
      link_id: link?.id,
      name,
      pinned,
      framework: vInfo.framework,
      status: deriveStatus(vInfo, 200),
      runtime_state: runtimeMap.get(projId)?.runtime_state || "running",
      has_drift: computeDrift(ghInfo, vInfo),
      updated_at: humanAge(nowMs, updatedIso),
      updated_mins: updatedMins,
      updated_iso: updatedIso,
      domain,
      http_code: 200,
      latency_ms: 0,
      github: ghInfo,
      vercel: vInfo,
      neon: neonInfo,
    });
  }

  for (const l of extraLinks) {
    const ghKey = l.github_repo_full_name.toLowerCase();
    const ghInfo = ghKey && ghByName.has(ghKey) ? ghByName.get(ghKey)! : null;
    if (ghInfo) usedGh.add(ghKey);

    const neonInfo =
      l.neon_project_id && neonById.has(l.neon_project_id)
        ? neonById.get(l.neon_project_id)!
        : null;
    if (neonInfo) usedNeon.add(l.neon_project_id);

    const name =
      l.display_name || ghInfo?.full_name || neonInfo?.project || "";
    if (!name) continue;

    let updatedIso = l.updated_at || nowIso;
    if (
      ghInfo?.pushed_at &&
      new Date(ghInfo.pushed_at).getTime() > new Date(updatedIso).getTime()
    ) {
      updatedIso = ghInfo.pushed_at;
    }
    const updatedMins = Math.max(
      0,
      Math.floor((nowMs - new Date(updatedIso).getTime()) / 60_000)
    );

    projects.push({
      id: l.id,
      link_id: l.id,
      name,
      pinned: l.pinned,
      framework: "Custom Link",
      status: "ready",
      runtime_state: runtimeMap.get(l.id)?.runtime_state || "running",
      has_drift: false,
      updated_at: humanAge(nowMs, updatedIso),
      updated_mins: updatedMins,
      updated_iso: updatedIso,
      domain: cleanDomain(l.custom_domain),
      http_code: 200,
      latency_ms: 0,
      github: ghInfo,
      vercel: null,
      neon: neonInfo,
    });
  }

  // Live HTTP health probes already ran in parallel with GitHub/Neon above when not in demo mode

  const incidents: Incident[] = [];
  let prodOnline = 0;
  let prodTotal = 0;
  let latencySum = 0;
  let latencyCount = 0;
  let buildErrors = 0;
  let shaDrifts = 0;

  for (const p of projects) {
    if (p.domain) {
      prodTotal++;
      const probe = healthMap.get(p.domain);
      if (probe) {
        p.http_code = probe.httpCode;
        p.latency_ms = probe.latencyMs;
        if (probe.ok) {
          prodOnline++;
          latencySum += probe.latencyMs;
          latencyCount++;
        }
      } else if (cfg.demoMode) {
        p.http_code = 200;
        p.latency_ms = 88;
        prodOnline++;
        latencySum += 88;
        latencyCount++;
      }
    }

    p.status = deriveStatus(p.vercel, p.http_code);
    if (p.has_drift) shaDrifts++;

    const isBuildErr = p.vercel?.ready_state === "ERROR";
    const isHttpDown = Boolean(p.domain) && (p.http_code === 0 || p.http_code >= 400);
    if (isBuildErr) buildErrors++;

    if (isBuildErr || isHttpDown) {
      const failingSha = p.vercel?.latest_sha || p.github?.head_sha || "";
      const servedSha = p.vercel?.deployed_sha || "";
      const commitUrl =
        p.github?.commit_url ||
        (p.github && failingSha ? `${p.github.url}/commit/${failingSha}` : "");

      incidents.push({
        project_id: p.id,
        project_name: p.name,
        domain: p.domain,
        ready_state: p.vercel?.ready_state || "ERROR",
        failing_sha: failingSha,
        served_sha: servedSha,
        http_code: p.http_code,
        message: isBuildErr
          ? `Build ล้มเหลวที่ #${failingSha}`
          : `HTTP ${p.http_code} บน ${p.domain}`,
        logs_url: p.vercel?.logs_url || "",
        commit_url: commitUrl,
      });
    }
  }

  const unlinkedRepos: UnlinkedRepo[] = [];
  for (const r of ghList) {
    if (usedGh.has(r.full_name.toLowerCase())) continue;
    let note = "Standalone Repo";
    if (r.full_name.toLowerCase().includes("cli")) {
      note = "CLI tool (npm)";
    } else if (
      r.commit_msg.toLowerCase().includes("wip") ||
      r.default_branch !== "main"
    ) {
      note = "WIP · ยังไม่ Deploy";
    }
    unlinkedRepos.push({
      id: `ul-gh-${r.id ?? r.full_name}`,
      full_name: r.full_name,
      is_private: r.is_private,
      default_branch: r.default_branch,
      head_sha: r.head_sha,
      commit_msg: r.commit_msg,
      ci_status: r.ci_status,
      open_prs: r.open_prs,
      updated_at: humanAge(nowMs, r.pushed_at),
      pushed_at: r.pushed_at,
      note,
      url: r.url,
    });
  }

  const unlinkedDbs: UnlinkedDB[] = [];
  for (const db of neonList) {
    if (usedNeon.has(db.project_id)) continue;
    unlinkedDbs.push({
      id: `ul-db-${db.project_id}`,
      project_id: db.project_id,
      project: db.project,
      pg_version: db.pg_version,
      state: db.state,
      compute_cu: db.compute_cu,
      storage_mb: db.storage_mb,
      quota_mb: db.quota_mb,
      compute_hrs: db.compute_hrs,
      compute_quota_hrs: db.compute_quota_hrs,
      branches: db.branches,
      region: db.region,
      note: "Standalone DB",
      url: db.url,
    });
  }

  const avgLatency =
    latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0;
  const neonActive = neonList.filter((d) => d.state === "active").length;
  const neonStorageMb = neonList.reduce((acc, d) => acc + d.storage_mb, 0);

  const events = synthesizeEvents(projects, nowIso);
  for (const [pid, rt] of runtimeMap.entries()) {
    const proj = projects.find((p) => p.id === pid);
    if (!proj || !rt.last_action) continue;
    events.push({
      time: formatHHMM(rt.updated_at),
      timestamp: rt.updated_at,
      kind: rt.runtime_state === "stopped" ? "error" : "web",
      actor: rt.updated_by || "Console",
      project: proj.name,
      msg:
        rt.last_action === "stop"
          ? "Stopped service via DevConsole"
          : rt.last_action === "redeploy"
            ? "Triggered redeploy via DevConsole"
            : "Started service via DevConsole",
    });
  }
  events.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  const snapshot: SnapshotResponse = {
    telemetry: {
      prod_online: prodOnline,
      prod_total: prodTotal,
      avg_latency_ms: avgLatency,
      build_errors: buildErrors,
      sha_drift_count: shaDrifts,
      neon_active: neonActive,
      neon_total: neonList.length,
      neon_storage_gb: Math.round((neonStorageMb / 1024) * 100) / 100,
      unlinked_repos_count: unlinkedRepos.length,
      unlinked_dbs_count: unlinkedDbs.length,
    },
    incidents,
    projects,
    unlinked_repos: unlinkedRepos,
    unlinked_dbs: unlinkedDbs,
    events: events.slice(0, 12),
    links,
    catalog: {
      vercel_projects: vcList.map((vp) => ({
        id: vp.info.project_id,
        label: vp.info.project,
        meta: vp.info.domains[0] || "",
      })),
      github_repos: ghList.map((r) => ({
        id: r.full_name,
        label: r.full_name,
        meta: r.default_branch,
      })),
      neon_projects: neonList.map((d) => ({
        id: d.project_id,
        label: d.project,
        meta: `${d.pg_version} · ${d.region}`,
      })),
    },
    provider_health: providerHealth,
    cloudinary: cloudinaryInfo,
    meta: {
      demo_mode: cfg.demoMode,
      cached: false,
      project_count: projects.length,
      unlinked_count: unlinkedRepos.length + unlinkedDbs.length,
    },
    synced_at: nowIso,
  };

  cache.snapshot = snapshot;
  cache.cachedAtMs = Date.now();
  cache.deploymentsByProject = deploymentsByProject;
  cache.branchesByDb = branchesByDb;

  // Record ping samples into health_history on fresh compute/sync
  const healthSamples = projects
    .filter((p) => Boolean(p.domain))
    .map((p) => ({
      project_id: p.id,
      domain: p.domain,
      http_code: p.http_code,
      latency_ms: p.latency_ms,
      ok: p.http_code >= 200 && p.http_code < 400 && p.runtime_state !== "stopped",
      checked_at: nowIso,
    }));
  if (healthSamples.length > 0) {
    void store.recordHealthSamples(healthSamples).catch(() => {});
  }

  return snapshot;
}

export async function getProjectDetail(
  projectId: string
): Promise<ProjectDetailResponse | null> {
  const snap = await getSnapshot(false);
  const found = snap.projects.find((p) => p.id === projectId);
  if (!found) return null;

  const cache = getCache();
  let recentDeployments: DeploymentSummary[] = [];
  if (found.vercel) {
    recentDeployments =
      cache.deploymentsByProject.get(found.vercel.project_id) || [];
    if (recentDeployments.length === 0) {
      if (found.vercel.latest_deployment) {
        recentDeployments.push(found.vercel.latest_deployment);
      }
      if (
        found.vercel.prod_deployment &&
        found.vercel.prod_deployment.dpl_id !==
          found.vercel.latest_deployment?.dpl_id
      ) {
        recentDeployments.push(found.vercel.prod_deployment);
      }
    }
  }

  const neonBranches = found.neon
    ? cache.branchesByDb.get(found.neon.project_id) ||
      found.neon.branch_details ||
      []
    : [];

  return {
    project: found,
    recent_deployments: recentDeployments,
    neon_branches: neonBranches,
  };
}

export async function togglePinProject(
  projectId: string,
  pinned?: boolean
): Promise<boolean> {
  const cfg = getServerConfig();
  let defaultPinned = false;
  if (cfg.demoMode) {
    const ds = buildDemoDataset(Date.now(), false);
    defaultPinned = Boolean(ds.defaultPins[projectId]);
  }
  const next = await getStore().setPinned(projectId, pinned, defaultPinned);
  invalidateSnapshotCache();
  return next;
}

export async function upsertProjectLinkServer(
  req: UpsertLinkRequest
): Promise<ProjectLink> {
  const saved = await getStore().upsertLink(req);
  invalidateSnapshotCache();
  return saved;
}

export async function deleteProjectLinkServer(id: string): Promise<void> {
  await getStore().deleteLink(id);
  invalidateSnapshotCache();
}

export async function executeProjectAction(
  projectId: string,
  action: "stop" | "run" | "redeploy",
  actor: string
): Promise<{ project_id: string; runtime_state: "running" | "stopped"; message: string }> {
  const cfg = getServerConfig();
  const nextState: "running" | "stopped" =
    action === "stop" ? "stopped" : "running";

  // Soft Maintenance Mode on "stop" so child sites checking /api/public/site-status
  // can render the custom /maintenance UI instead of Vercel's hard pause screen.
  // On "run", invoke Vercel unpause as well to recover any previously paused project.
  const hardPause = process.env.VERCEL_HARD_PAUSE?.trim().toLowerCase() === "true";
  if (
    !cfg.demoMode &&
    cfg.vercelToken &&
    (action === "run" || (action === "stop" && hardPause))
  ) {
    const endpoint = action === "stop" ? "pause" : "unpause";
    const teamQs = cfg.vercelTeamId
      ? `?teamId=${encodeURIComponent(cfg.vercelTeamId)}`
      : "";
    try {
      await fetch(
        `https://api.vercel.com/v1/projects/${encodeURIComponent(projectId)}/${endpoint}${teamQs}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${cfg.vercelToken}` },
          signal: AbortSignal.timeout(cfg.providerTimeoutMs),
        }
      );
    } catch {
      // Fall through and record local control state gracefully
    }
  }

  await getStore().setRuntimeState(projectId, nextState, action, actor);
  invalidateSnapshotCache();

  const message =
    action === "stop"
      ? "สั่ง Stop บริการเรียบร้อยแล้ว"
      : action === "redeploy"
        ? "สั่ง Redeploy เรียบร้อยแล้ว"
        : "สั่ง Run บริการเรียบร้อยแล้ว";

  return { project_id: projectId, runtime_state: nextState, message };
}
