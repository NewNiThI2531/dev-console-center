import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStore } from "@/server/db";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const rawHours = Number.parseInt(
    request.nextUrl.searchParams.get("hours") || "24",
    10
  );
  const hours = Number.isFinite(rawHours) ? rawHours : 24;
  const summaries = await getStore().getHealthSummaries(hours);

  return NextResponse.json(
    { hours, summaries },
    { headers: { "Cache-Control": "no-store" } }
  );
}
