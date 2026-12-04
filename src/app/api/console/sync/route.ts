import { NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getCurrentUser } from "@/lib/auth";
import { getSnapshot } from "@/server/aggregator";

export async function POST() {
  const startedAt = performance.now();
  const user = await getCurrentUser();
  if (!user) {
    metric("console.api.requests", 1, {
      endpoint: "sync",
      outcome: "unauthorized",
    });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const snapshot = await getSnapshot(true);
    metric("console.api.requests", 1, { endpoint: "sync", outcome: "success" });
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    metric("console.api.requests", 1, { endpoint: "sync", outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "sync failed" },
      { status: 500 }
    );
  } finally {
    metric("console.api.duration_ms", performance.now() - startedAt, {
      endpoint: "sync",
    });
  }
}
