import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  applyFailedAttempt,
  createSignedToken,
  getLockoutRemainingSeconds,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getServerConfig } from "@/server/config";
import { getStore, toUserDTO } from "@/server/db";
import { verifyPasswordHash } from "@/server/password";

export async function POST(request: NextRequest) {
  let body: { username?: string; password?: string };
  try {
    body = (await request.json()) as { username?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const username = (body.username || "").trim();
  const password = body.password || "";
  if (!username || !password) {
    return NextResponse.json(
      { error: "กรุณากรอก Username และ Password" },
      { status: 400 }
    );
  }

  const cfg = getServerConfig();
  const store = getStore();
  const user = await store.getUserByUsername(username);
  if (!user) {
    metric("console.auth.attempts", 1, { method: "password", outcome: "denied" });
    return NextResponse.json(
      { error: "Username หรือ Password ไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "บัญชีนี้ถูกปิดใช้งานชั่วคราว กรุณาติดต่อ Admin" },
      { status: 403 }
    );
  }

  // Once a user has enrolled TOTP (when MFA is enabled), password-only login is disabled
  if (cfg.mfaEnabled && user.totp_enabled) {
    metric("console.auth.attempts", 1, {
      method: "password",
      outcome: "totp_required",
    });
    return NextResponse.json(
      {
        error:
          "บัญชีนี้เปิดใช้งาน Authenticator (MFA) แล้ว กรุณาเข้าสู่ระบบด้วย Username + รหัส 6 หลัก",
        totpEnabled: true,
      },
      { status: 403 }
    );
  }

  const lockSec = getLockoutRemainingSeconds(user);
  if (lockSec > 0) {
    metric("console.auth.attempts", 1, { method: "password", outcome: "locked" });
    return NextResponse.json(
      {
        error: `กรอกผิดเกินกำหนด กรุณารออีก ${Math.ceil(lockSec / 60)} นาที`,
        lockoutSeconds: lockSec,
      },
      { status: 429 }
    );
  }

  if (!verifyPasswordHash(password, user.password_hash)) {
    await store.saveUser(applyFailedAttempt(user));
    await recordAudit(
      {
        actor_username: user.username,
        actor_role: user.role,
        action: "auth.login_failed",
        status: "denied",
        detail: "Invalid password",
      },
      request
    );
    metric("console.auth.attempts", 1, { method: "password", outcome: "denied" });
    return NextResponse.json(
      { error: "Username หรือ Password ไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  const updated = await store.saveUser({
    ...user,
    failed_attempts: 0,
    locked_until: null,
    last_login_at: new Date().toISOString(),
  });

  const sessionToken = createSignedToken(updated, "session");
  await recordAudit(
    {
      actor_username: updated.username,
      actor_role: updated.role,
      action: "auth.login",
      detail: cfg.mfaEnabled ? "Password login (MFA optional)" : "Demo password login",
    },
    request
  );
  metric("console.auth.attempts", 1, { method: "password", outcome: "success" });

  const response = NextResponse.json({
    ok: true,
    next: cfg.mfaEnabled ? "mfa-choice" : "workspace",
    canSkipMfa: true,
    mfaEnabled: cfg.mfaEnabled,
    user: toUserDTO(updated),
  });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    sessionToken,
    sessionCookieOptions(request)
  );
  return response;
}
