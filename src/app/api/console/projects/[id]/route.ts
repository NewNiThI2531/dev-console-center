import { NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { getCurrentUser } from "@/lib/auth";
import { getProjectDetail } from "@/server/aggregator";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const startedAt = performance.now();
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const detail = await getProjectDetail(id);
    if (!detail) {
      metric("console.api.requests", 1, {
        endpoint: "projects.detail",
        outcome: "not_found",
      });
      return NextResponse.json({ error: "project not found" }, { status: 404 });
    }
    metric("console.api.requests", 1, {
      endpoint: "projects.detail",
      outcome: "success",
    });
    return NextResponse.json(detail, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    metric("console.api.requests", 1, {
      endpoint: "projects.detail",
      outcome: "error",
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "failed" },
      { status: 500 }
    );
  } finally {
    metric("console.api.duration_ms", performance.now() - startedAt, {
      endpoint: "projects.detail",
    });
  }
}
