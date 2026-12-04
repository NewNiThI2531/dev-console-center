import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { canOperate, getCurrentUser } from "@/lib/auth";
import { upsertProjectLinkServer } from "@/server/aggregator";
import type { UpsertLinkRequest } from "@/types/console";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!canOperate(user.role)) {
    return NextResponse.json(
      { error: "สิทธิ์ Monitor Only ไม่สามารถผูกโปรเจกต์ได้" },
      { status: 403 }
    );
  }

  let body: UpsertLinkRequest;
  try {
    body = (await request.json()) as UpsertLinkRequest;
  } catch {
    return NextResponse.json({ error: "invalid json payload" }, { status: 400 });
  }

  if (
    !body.display_name?.trim() &&
    !body.vercel_project_id?.trim() &&
    !body.github_repo_full_name?.trim() &&
    !body.neon_project_id?.trim()
  ) {
    return NextResponse.json(
      { error: "at least one resource or display_name is required" },
      { status: 400 }
    );
  }

  try {
    const link = await upsertProjectLinkServer(body);
    metric("console.api.requests", 1, {
      endpoint: "links",
      outcome: "success",
    });
    return NextResponse.json(link);
  } catch (err) {
    metric("console.api.requests", 1, { endpoint: "links", outcome: "error" });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "failed to save link" },
      { status: 500 }
    );
  }
}
