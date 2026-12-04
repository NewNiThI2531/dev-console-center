import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import {
  applyFailedAttempt,
  createSignedToken,
  getLockoutRemainingSeconds,
  MFA_SETUP_COOKIE_NAME,
  mfaSetupCookieOptions,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getServerConfig } from "@/server/config";
import { getStore, toUserDTO } from "@/server/db";
import {
  consumeRecoveryCode,
  decryptSecret,
  verifyTotpCode,
} from "@/server/totp";

export async function POST(request: NextRequest) {
  let body: {
    username?: string;
    code?: string;
    mode?: "totp" | "recovery";
    resetTotp?: boolean;
  };
  try {
    body = (await request.json()) as {
      username?: string;
      code?: string;
      mode?: "totp" | "recovery";
      resetTotp?: boolean;
    };
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const username = (body.username || "").trim();
  const code = (body.code || "").trim();
  if (!username || !code) {
    return NextResponse.json(
      { error: "กรุณากรอก Username และรหัสยืนยัน" },
      { status: 400 }
    );
  }

  const cfg = getServerConfig();
  const store = getStore();
  const user = await store.getUserByUsername(username);

  if (!user) {
    metric("console.auth.attempts", 1, { method: "totp", outcome: "denied" });
    return NextResponse.json(
      { error: "Username หรือรหัสยืนยันไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "บัญชีนี้ถูกปิดใช้งานชั่วคราว กรุณาติดต่อ Admin" },
      { status: 403 }
    );
  }

  if (!user.totp_enabled || !user.totp_secret_enc) {
    return NextResponse.json(
      {
        error: "บัญชีนี้ยังไม่ได้เปิด MFA กรุณาเข้าสู่ระบบด้วย Password",
        totpEnabled: false,
      },
      { status: 400 }
    );
  }

  const lockSec = getLockoutRemainingSeconds(user);
  if (lockSec > 0) {
    metric("console.auth.attempts", 1, { method: "totp", outcome: "locked" });
    return NextResponse.json(
      {
        error: `กรอกผิดเกินกำหนด ระบบล็อกชั่วคราว กรุณารออีก ${Math.ceil(lockSec / 60)} นาที`,
        lockoutSeconds: lockSec,
      },
      { status: 429 }
    );
  }

  if (body.mode === "recovery") {
    const check = consumeRecoveryCode(user.recovery_code_hashes || [], code);
    if (!check.matched) {
      await store.saveUser(applyFailedAttempt(user));
      metric("console.auth.attempts", 1, {
        method: "recovery",
        outcome: "denied",
      });
      return NextResponse.json(
        { error: "Recovery Code ไม่ถูกต้อง" },
        { status: 401 }
      );
    }

    if (body.resetTotp) {
      const updated = await store.saveUser({
        ...user,
        totp_enabled: false,
        totp_secret_enc: "",
        pending_secret_enc: "",
        last_used_step: 0,
        recovery_code_hashes: check.remaining,
        failed_attempts: 0,
        locked_until: null,
        enrolled_at: null,
        last_login_at: new Date().toISOString(),
      });
      const setupToken = createSignedToken(updated, "mfa_setup");
      const sessionToken = createSignedToken(updated, "session");
      metric("console.auth.attempts", 1, {
        method: "recovery",
        outcome: "reset_totp",
      });
      const res = NextResponse.json({
        ok: true,
        next: "setup-totp",
        remainingRecoveryCodes: check.remaining.length,
        user: toUserDTO(updated),
      });
      res.cookies.set(
        SESSION_COOKIE_NAME,
        sessionToken,
        sessionCookieOptions(request)
      );
      res.cookies.set(
        MFA_SETUP_COOKIE_NAME,
        setupToken,
        mfaSetupCookieOptions(request)
      );
      return res;
    }

    const updated = await store.saveUser({
      ...user,
      recovery_code_hashes: check.remaining,
      failed_attempts: 0,
      locked_until: null,
      last_login_at: new Date().toISOString(),
    });
    const sessionToken = createSignedToken(updated, "session");
    metric("console.auth.attempts", 1, {
      method: "recovery",
      outcome: "success",
    });
    const res = NextResponse.json({
      ok: true,
      remainingRecoveryCodes: check.remaining.length,
      user: toUserDTO(updated),
    });
    res.cookies.set(
      SESSION_COOKIE_NAME,
      sessionToken,
      sessionCookieOptions(request)
    );
    return res;
  }

  let secret: string;
  try {
    secret = decryptSecret(user.totp_secret_enc, cfg.authSecret);
  } catch {
    return NextResponse.json(
      { error: "AUTH_SECRET ไม่ตรงกับตอนลงทะเบียน TOTP (ให้ Admin ลบ MFA แล้วลงใหม่)" },
      { status: 500 }
    );
  }

  const check = verifyTotpCode(secret, code, user.last_used_step);
  if (!check.valid) {
    // Check if the code matched the exact already-used step to give a helpful message
    const replayCheck = verifyTotpCode(secret, code, 0);
    if (replayCheck.valid && replayCheck.step <= user.last_used_step) {
      return NextResponse.json(
        {
          error:
            "รหัส 6 หลักนี้ถูกใช้ไปแล้ว กรุณารอให้รหัสรอบใหม่ขึ้นในแอป Authenticator (~30 วินาที)",
        },
        { status: 401 }
      );
    }
    await store.saveUser(applyFailedAttempt(user));
    metric("console.auth.attempts", 1, { method: "totp", outcome: "denied" });
    return NextResponse.json(
      { error: "รหัส 6 หลักไม่ถูกต้อง กรุณาลองใหม่" },
      { status: 401 }
    );
  }

  const updated = await store.saveUser({
    ...user,
    last_used_step: check.step,
    failed_attempts: 0,
    locked_until: null,
    last_login_at: new Date().toISOString(),
  });

  const sessionToken = createSignedToken(updated, "session");
  await recordAudit(
    {
      actor_username: updated.username,
      actor_role: updated.role,
      action: "auth.login_totp",
      detail: "Signed in via 6-digit TOTP",
    },
    request
  );
  metric("console.auth.attempts", 1, { method: "totp", outcome: "success" });

  const response = NextResponse.json({
    ok: true,
    user: toUserDTO(updated),
  });
  response.cookies.set(
    SESSION_COOKIE_NAME,
    sessionToken,
    sessionCookieOptions(request)
  );
  return response;
}
