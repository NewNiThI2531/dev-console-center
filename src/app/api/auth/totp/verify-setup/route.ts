import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  createSignedToken,
  getSetupEligibleUser,
  isHttpsRequest,
  MFA_SETUP_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { getServerConfig } from "@/server/config";
import { getStore, toUserDTO } from "@/server/db";
import {
  decryptSecret,
  generateRecoveryCodes,
  verifyTotpCode,
} from "@/server/totp";

export async function POST(request: NextRequest) {
  const user = await getSetupEligibleUser();
  if (!user) {
    return NextResponse.json(
      { error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง" },
      { status: 401 }
    );
  }

  if (user.totp_enabled) {
    return NextResponse.json(
      { error: "TOTP ถูกลงทะเบียนไว้แล้ว" },
      { status: 409 }
    );
  }

  let body: { code?: string };
  try {
    body = (await request.json()) as { code?: string };
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  if (!user.pending_secret_enc) {
    return NextResponse.json(
      { error: "ยังไม่ได้สร้าง QR Code กรุณากดสร้างใหม่" },
      { status: 400 }
    );
  }

  const cfg = getServerConfig();
  let secret: string;
  try {
    secret = decryptSecret(user.pending_secret_enc, cfg.authSecret);
  } catch {
    return NextResponse.json(
      { error: "ไม่สามารถถอดรหัส TOTP Secret ได้ กรุณาเริ่มใหม่" },
      { status: 500 }
    );
  }

  const check = verifyTotpCode(secret, body.code || "", 0);
  if (!check.valid) {
    metric("console.auth.attempts", 1, {
      method: "totp_enroll",
      outcome: "denied",
    });
    return NextResponse.json(
      { error: "รหัส 6 หลักไม่ถูกต้อง กรุณาตรวจสอบเวลาบนมือถือแล้วลองใหม่" },
      { status: 401 }
    );
  }

  const { plaintext: recoveryCodes, hashes } = generateRecoveryCodes(8);
  const store = getStore();
  const updated = await store.saveUser({
    ...user,
    totp_enabled: true,
    totp_secret_enc: user.pending_secret_enc,
    pending_secret_enc: "",
    last_used_step: check.step,
    recovery_code_hashes: hashes,
    failed_attempts: 0,
    locked_until: null,
    enrolled_at: new Date().toISOString(),
  });

  const sessionToken = createSignedToken(updated, "session");
  metric("console.auth.attempts", 1, {
    method: "totp_enroll",
    outcome: "success",
  });

  const response = NextResponse.json({
    ok: true,
    enrolled: true,
    recoveryCodes,
    user: toUserDTO(updated),
  });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    sessionToken,
    sessionCookieOptions(request)
  );
  response.cookies.set(MFA_SETUP_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: 0,
  });
  return response;
}
