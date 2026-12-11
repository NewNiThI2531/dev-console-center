import type { CloudinaryInfo } from "@/types/console";

const DEFAULT_BASE_URL = "https://api.cloudinary.com/v1_1";

interface ApiCloudinaryUsage {
  plan?: string;
  last_updated?: string;
  transformations?: { usage?: number };
  bandwidth?: { usage?: number };
  storage?: { usage?: number };
  credits?: {
    usage?: number;
    limit?: number;
    used_percent?: number;
  };
  resources?: number;
  derived_resources?: number;
  requests?: number;
}

export interface CloudinaryFetchResult {
  info: CloudinaryInfo;
  tokenExpiresAt: string | null;
}

export async function fetchCloudinaryUsage(
  cloudName: string,
  apiKey: string,
  apiSecret: string,
  timeoutMs = 8000,
  baseUrl = DEFAULT_BASE_URL
): Promise<CloudinaryFetchResult> {
  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error("CLOUDINARY credentials not configured");
  }

  const base = baseUrl.replace(/\/$/, "");
  const auth = Buffer.from(`${apiKey}:${apiSecret}`, "utf8").toString("base64");
  const res = await fetch(`${base}/${encodeURIComponent(cloudName)}/usage`, {
    headers: {
      Authorization: `Basic ${auth}`,
      Accept: "application/json",
      "User-Agent": "devconsole/2.0",
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Cloudinary API ${res.status}`);
  }

  const data = (await res.json()) as ApiCloudinaryUsage;
  const storageBytes = Number(data.storage?.usage) || 0;
  const bandwidthBytes = Number(data.bandwidth?.usage) || 0;
  const creditsUsed = Number(data.credits?.usage) || 0;
  const creditsLimit = Number(data.credits?.limit) || 25;
  const creditsPct =
    typeof data.credits?.used_percent === "number"
      ? Math.round(data.credits.used_percent * 100) / 100
      : creditsLimit > 0
        ? Math.round((creditsUsed / creditsLimit) * 10000) / 100
        : 0;

  return {
    info: {
      cloud_name: cloudName,
      plan: data.plan || "Free",
      last_updated: data.last_updated || new Date().toISOString().slice(0, 10),
      credits_used: Math.round(creditsUsed * 100) / 100,
      credits_limit: creditsLimit,
      credits_pct: creditsPct,
      storage_mb: Math.round((storageBytes / (1024 * 1024)) * 10) / 10,
      bandwidth_mb: Math.round((bandwidthBytes / (1024 * 1024)) * 10) / 10,
      transformations: Number(data.transformations?.usage) || 0,
      resources: Number(data.resources) || 0,
      derived_resources: Number(data.derived_resources) || 0,
      requests: Number(data.requests) || 0,
      url: "https://console.cloudinary.com/app",
    },
    tokenExpiresAt: "never",
  };
}
