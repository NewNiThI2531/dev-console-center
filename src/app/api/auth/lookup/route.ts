import { NextRequest, NextResponse } from "next/server";
import { getLockoutRemainingSeconds } from "@/lib/auth";
import { getServerConfig } from "@/server/config";
import { getStore } from "@/server/db";

export async function POST(request: NextRequest) {
  let body: { username?: string };
  try {
    body = (await request.json()) as { username?: string };
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const username = (body.username || "").trim();
  if (!username) {
    return NextResponse.json({ error: "กรุณากรอก Username" }, { status: 400 });
  }

  const cfg = getServerConfig();
  const store = getStore();
  const user = await store.getUserByUsername(username);
  if (!user) {
    return NextResponse.json(
      { error: "ไม่พบผู้ใช้งานนี้ในระบบ" },
      { status: 404 }
    );
  }

  if (!user.active) {
    return NextResponse.json(
      { error: "บัญชีนี้ถูกปิดใช้งานชั่วคราว กรุณาติดต่อ Admin" },
      { status: 403 }
    );
  }

  return NextResponse.json({
    found: true,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    totpEnabled: cfg.mfaEnabled && user.totp_enabled,
    mfaEnabled: cfg.mfaEnabled,
    lockoutSeconds: getLockoutRemainingSeconds(user),
  });
}
