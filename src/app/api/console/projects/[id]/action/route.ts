import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { canOperate, getCurrentUser } from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { executeProjectAction } from "@/server/aggregator";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!canOperate(user.role)) {
    return NextResponse.json(
      { error: "สิทธิ์ Monitor Only ไม่สามารถสั่ง Stop / Run / Redeploy ได้" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let body: { action?: string };
  try {
    body = (await request.json()) as { action?: string };
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const action = body.action;
  if (action !== "stop" && action !== "run" && action !== "redeploy") {
    return NextResponse.json(
      { error: "action must be stop, run, or redeploy" },
      { status: 400 }
    );
  }

  try {
    const result = await executeProjectAction(id, action, user.username);
    await recordAudit(
      {
        actor_username: user.username,
        actor_role: user.role,
        action: `project.${action}`,
        target: id,
        detail: result.message,
      },
      request
    );
    metric("console.api.requests", 1, {
      endpoint: `projects.${action}`,
      outcome: "success",
    });
    return NextResponse.json(result);
  } catch (err) {
    metric("console.api.requests", 1, {
      endpoint: `projects.${action}`,
      outcome: "error",
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "action failed" },
      { status: 500 }
    );
  }
}
