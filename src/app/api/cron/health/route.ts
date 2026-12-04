import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSnapshot } from "@/server/aggregator";
import { getServerConfig } from "@/server/config";

function isAuthorizedCron(request: NextRequest): boolean {
  const expected =
    process.env.CRON_SECRET?.trim() || getServerConfig().authSecret;
  if (!expected) return false;
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return false;
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function runHealthSweep(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const snap = await getSnapshot(true);
  return NextResponse.json({
    ok: true,
    checked: snap.projects.filter((p) => Boolean(p.domain)).length,
    prod_online: snap.telemetry.prod_online,
    avg_latency_ms: snap.telemetry.avg_latency_ms,
    synced_at: snap.synced_at,
  });
}

export async function GET(request: NextRequest) {
  return runHealthSweep(request);
}

export async function POST(request: NextRequest) {
  return runHealthSweep(request);
}
