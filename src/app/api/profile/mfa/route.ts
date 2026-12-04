import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStore, toUserDTO } from "@/server/db";
import { verifyPasswordHash } from "@/server/password";

export async function DELETE(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!user.totp_enabled) {
    return NextResponse.json(
      { error: "บัญชีนี้ยังไม่ได้เปิดใช้งาน MFA" },
      { status: 400 }
    );
  }

  // Optional password confirmation if sent; authenticated user can disable their own MFA to return to password-only login
  let password = "";
  try {
    const body = (await request.json()) as { password?: string };
    password = body.password || "";
  } catch {
    password = "";
  }

  if (password && !verifyPasswordHash(password, user.password_hash)) {
    return NextResponse.json(
      { error: "รหัสผ่านไม่ถูกต้อง" },
      { status: 401 }
    );
  }

  const updated = await getStore().saveUser({
    ...user,
    totp_enabled: false,
    totp_secret_enc: "",
    pending_secret_enc: "",
    last_used_step: 0,
    recovery_code_hashes: [],
    enrolled_at: null,
    failed_attempts: 0,
    locked_until: null,
  });

  return NextResponse.json({
    ok: true,
    user: toUserDTO(updated),
  });
}
