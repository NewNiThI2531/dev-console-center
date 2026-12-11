import { getSyncIntervalMs } from "@/lib/sync-schedule";

export interface ServerConfig {
  authSecret: string;
  consoleUsername: string;
  consolePassword: string;
  mfaEnabled: boolean;

  githubToken: string;
  vercelToken: string;
  vercelTeamId: string;
  neonApiKey: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  databaseUrl: string;

  demoMode: boolean;
  cacheTtlMs: number;
  providerTimeoutMs: number;
  healthTimeoutMs: number;
  stateStoreFile: string;
}

export function getServerConfig(): ServerConfig {
  const githubToken = process.env.GITHUB_TOKEN?.trim() || "";
  const vercelToken = process.env.VERCEL_TOKEN?.trim() || "";
  const neonApiKey = process.env.NEON_API_KEY?.trim() || "";

  let cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  let cloudinaryApiKey = process.env.CLOUDINARY_API_KEY?.trim() || "";
  let cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET?.trim() || "";
  const cloudinaryUrl = process.env.CLOUDINARY_URL?.trim() || "";
  if (
    cloudinaryUrl &&
    (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret)
  ) {
    const match = cloudinaryUrl.match(
      /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/
    );
    if (match) {
      cloudinaryApiKey = cloudinaryApiKey || match[1].trim();
      cloudinaryApiSecret = cloudinaryApiSecret || match[2].trim();
      cloudinaryCloudName = cloudinaryCloudName || match[3].trim();
    }
  }

  let demoMode = process.env.DEMO_MODE?.trim().toLowerCase() === "true";
  if (
    process.env.DEMO_MODE === undefined &&
    !githubToken &&
    !vercelToken &&
    !neonApiKey
  ) {
    demoMode = true;
  }

  // Demo version on main disables MFA by default; set MFA_ENABLED=true to re-enable TOTP MFA
  const mfaEnabled = process.env.MFA_ENABLED?.trim().toLowerCase() === "true";

  const parsedTtl = Number.parseInt(process.env.CACHE_TTL_SECONDS || "", 10);
  const cacheTtlMs =
    Number.isFinite(parsedTtl) && parsedTtl > 0
      ? parsedTtl * 1000
      : getSyncIntervalMs();

  const authSecret =
    process.env.AUTH_SECRET?.trim() ||
    "devconsole-demo-auth-secret-change-in-production-32b";

  const consoleUsername = process.env.CONSOLE_USERNAME?.trim() || "admin";
  const consolePassword =
    process.env.CONSOLE_PASSWORD?.trim() || "@min122241233612448";

  return {
    authSecret,
    consoleUsername,
    consolePassword,
    mfaEnabled,
    githubToken,
    vercelToken,
    vercelTeamId: process.env.VERCEL_TEAM_ID?.trim() || "",
    neonApiKey,
    cloudinaryCloudName,
    cloudinaryApiKey,
    cloudinaryApiSecret,
    databaseUrl: process.env.DATABASE_URL?.trim() || "",
    demoMode,
    cacheTtlMs,
    providerTimeoutMs: 8_000,
    healthTimeoutMs: 3_000,
    stateStoreFile:
      process.env.STATE_STORE_FILE?.trim() || ".data/console_state.json",
  };
}
