import { NextResponse } from "next/server";
import { getServerConfig } from "@/server/config";
import { getStore } from "@/server/db";

export async function GET() {
  const cfg = getServerConfig();
  const store = getStore();
  return NextResponse.json({
    status: "ok",
    service: "devconsole",
    store: store.driver,
    demo_mode: cfg.demoMode,
    time: new Date().toISOString(),
  });
}
