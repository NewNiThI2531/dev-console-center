import { NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { canOperate, getCurrentUser } from "@/lib/auth";
import { deleteProjectLinkServer } from "@/server/aggregator";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!canOperate(user.role)) {
    return NextResponse.json(
      { error: "สิทธิ์ Monitor Only ไม่สามารถลบการเชื่อมโยงได้" },
      { status: 403 }
    );
  }

  try {
    const { id } = await context.params;
    await deleteProjectLinkServer(id);
    metric("console.api.requests", 1, {
      endpoint: "links.delete",
      outcome: "success",
    });
    return NextResponse.json({ deleted: id });
  } catch (err) {
    metric("console.api.requests", 1, {
      endpoint: "links.delete",
      outcome: "not_found",
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "link not found" },
      { status: 404 }
    );
  }
}
