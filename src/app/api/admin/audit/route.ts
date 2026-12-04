import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getStore } from "@/server/db";

export async function GET(request: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const rawLimit = Number.parseInt(
    request.nextUrl.searchParams.get("limit") || "150",
    10
  );
  const limit = Number.isFinite(rawLimit) ? rawLimit : 150;
  const logs = await getStore().listAuditLogs(limit);

  return NextResponse.json(
    { logs },
    { headers: { "Cache-Control": "no-store" } }
  );
}
