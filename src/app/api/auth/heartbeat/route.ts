import { NextRequest, NextResponse } from "next/server";
import {
  createSignedToken,
  getCurrentUser,
  SESSION_COOKIE_NAME,
  SESSION_IDLE_SECONDS,
  sessionCookieOptions,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const freshToken = createSignedToken(user, "session");
  const response = NextResponse.json({
    ok: true,
    expiresInSec: SESSION_IDLE_SECONDS,
  });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    freshToken,
    sessionCookieOptions(request)
  );
  return response;
}
