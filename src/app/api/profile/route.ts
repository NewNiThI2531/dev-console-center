import { NextRequest, NextResponse } from "next/server";
import {
  createSignedToken,
  getCurrentUser,
  isAdmin,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { getStore, toUserDTO } from "@/server/db";
import { hashPassword, verifyPasswordHash } from "@/server/password";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ user: toUserDTO(user) });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: {
    username?: string;
    display_name?: string;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  let nextPasswordHash = user.password_hash;
  if (body.newPassword && body.newPassword.trim()) {
    const np = body.newPassword.trim();
    if (np.length < 6) {
      return NextResponse.json(
        { error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" },
        { status: 400 }
      );
    }
    // Require current password verification when changing own password (unless admin updating without MFA issues — verify if provided)
    if (body.currentPassword) {
      if (!verifyPasswordHash(body.currentPassword, user.password_hash)) {
        return NextResponse.json(
          { error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" },
          { status: 401 }
        );
      }
    } else if (!user.totp_enabled) {
      return NextResponse.json(
        { error: "กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันการเปลี่ยนรหัสผ่าน" },
        { status: 400 }
      );
    }
    nextPasswordHash = hashPassword(np);
  }

  let nextUsername = user.username;
  if (body.username && body.username.trim()) {
    const candidate = body.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,32}$/.test(candidate)) {
      return NextResponse.json(
        { error: "Username ต้องเป็น a-z, 0-9, ., _, - ยาว 2-32 ตัวอักษร" },
        { status: 400 }
      );
    }
    if (candidate !== user.username && !isAdmin(user.role)) {
      return NextResponse.json(
        { error: "เฉพาะ Admin เท่านั้นที่เปลี่ยน Username ได้" },
        { status: 403 }
      );
    }
    nextUsername = candidate;
  }

  try {
    const updated = await getStore().saveUser({
      ...user,
      username: nextUsername,
      display_name:
        body.display_name !== undefined
          ? body.display_name.trim() || nextUsername
          : user.display_name,
      email: body.email !== undefined ? body.email.trim() : user.email,
      password_hash: nextPasswordHash,
    });

    const response = NextResponse.json({
      ok: true,
      user: toUserDTO(updated),
    });

    // Refresh signed session cookie if username changed
    if (updated.username !== user.username) {
      response.cookies.set(
        SESSION_COOKIE_NAME,
        createSignedToken(updated, "session"),
        sessionCookieOptions(request)
      );
    }
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "อัปเดตข้อมูลไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
