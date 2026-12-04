import { NextRequest, NextResponse } from "next/server";
import {
  isHttpsRequest,
  MFA_SETUP_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const response = NextResponse.json({ ok: true });
  const expired = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: 0,
  };
  response.cookies.set(SESSION_COOKIE_NAME, "", expired);
  response.cookies.set(MFA_SETUP_COOKIE_NAME, "", expired);
  return response;
}
