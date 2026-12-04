import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getCurrentUser } from "@/lib/auth";
import { getSnapshot } from "@/server/aggregator";

export async function GET(request: NextRequest) {
  const startedAt = performance.now();
  const user = await getCurrentUser();
  if (!user) {
    metric("console.api.requests", 1, {
      endpoint: "snapshot",
      outcome: "unauthorized",
    });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const refresh =
      request.nextUrl.searchParams.get("refresh")?.toLowerCase() === "true";
    const snapshot = await getSnapshot(refresh);
    metric("console.api.requests", 1, {
      endpoint: "snapshot",
      outcome: "success",
    });
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    metric("console.api.requests", 1, {
      endpoint: "snapshot",
      outcome: "error",
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "snapshot failed" },
      { status: 500 }
    );
  } finally {
    metric("console.api.duration_ms", performance.now() - startedAt, {
      endpoint: "snapshot",
    });
  }
}
