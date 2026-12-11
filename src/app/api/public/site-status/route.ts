import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/server/db";

function normalizeHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/:\d+$/, "");
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const projectParam = (
    request.nextUrl.searchParams.get("project") || ""
  ).trim();
  const domainParam = normalizeHost(
    request.nextUrl.searchParams.get("domain") || ""
  );

  if (!projectParam && !domainParam) {
    return NextResponse.json(
      { error: "project or domain query parameter is required" },
      { status: 400, headers: CORS_HEADERS }
    );
  }

  const store = getStore();
  const [runtimeMap, links] = await Promise.all([
    store.listRuntimeStates(),
    store.listLinks(),
  ]);

  const matchedLink = links.find(
    (l) =>
      (projectParam &&
        (l.id === projectParam || l.vercel_project_id === projectParam)) ||
      (domainParam && normalizeHost(l.custom_domain) === domainParam)
  );

  const candidateIds = new Set<string>();
  if (projectParam) candidateIds.add(projectParam);
  if (matchedLink?.id) candidateIds.add(matchedLink.id);
  if (matchedLink?.vercel_project_id) {
    candidateIds.add(matchedLink.vercel_project_id);
  }

  let runtimeRecord = undefined;
  for (const cid of candidateIds) {
    const rec = runtimeMap.get(cid);
    if (rec) {
      runtimeRecord = rec;
      break;
    }
  }

  const resolvedProjectId =
    runtimeRecord?.project_id ||
    matchedLink?.vercel_project_id ||
    matchedLink?.id ||
    projectParam;

  const isMaintenance = runtimeRecord?.runtime_state === "stopped";
  const siteName =
    matchedLink?.display_name || domainParam || resolvedProjectId || "Service";

  const origin = request.nextUrl.origin;
  const maintenanceUrl = `${origin}/maintenance?site=${encodeURIComponent(
    siteName
  )}${domainParam ? `&domain=${encodeURIComponent(domainParam)}` : ""}`;

  return NextResponse.json(
    {
      projectId: resolvedProjectId,
      siteName,
      domain: domainParam || matchedLink?.custom_domain || "",
      maintenance: isMaintenance,
      runtimeState: runtimeRecord?.runtime_state || "running",
      updatedAt: runtimeRecord?.updated_at || null,
      maintenanceUrl,
    },
    { headers: CORS_HEADERS }
  );
}
