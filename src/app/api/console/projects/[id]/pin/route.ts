import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { canOperate, getCurrentUser } from "@/lib/auth";
import { togglePinProject } from "@/server/aggregator";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!canOperate(user.role)) {
    return NextResponse.json(
      { error: "สิทธิ์ Monitor Only ไม่สามารถแก้ไขการปักหมุดได้" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    let body: { pinned?: boolean } = {};
    try {
      body = (await request.json()) as { pinned?: boolean };
    } catch {
      body = {};
    }

    const pinned = await togglePinProject(id, body.pinned);
    metric("console.api.requests", 1, {
      endpoint: "projects.pin",
      outcome: "success",
    });
    return NextResponse.json({ id, pinned });
  } catch (err) {
    metric("console.api.requests", 1, {
      endpoint: "projects.pin",
      outcome: "error",
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "failed to toggle pin" },
      { status: 500 }
    );
  }
}
