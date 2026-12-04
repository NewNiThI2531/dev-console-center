import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getStore, toUserDTO } from "@/server/db";
import type { UserRole } from "@/types/console";

export async function GET() {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const users = await getStore().listUsers();
  return NextResponse.json({
    users: users.map(toUserDTO),
  });
}

export async function POST(request: NextRequest) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  let body: {
    username?: string;
    display_name?: string;
    email?: string;
    role?: UserRole;
    password?: string;
    active?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const username = (body.username || "").trim().toLowerCase();
  const password = (body.password || "").trim();
  const role: UserRole =
    body.role === "admin" || body.role === "operator" || body.role === "viewer"
      ? body.role
      : "viewer";

  if (!/^[a-z0-9._-]{2,32}$/.test(username)) {
    return NextResponse.json(
      { error: "Username ต้องเป็น a-z, 0-9, ., _, - ยาว 2-32 ตัวอักษร" },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" },
      { status: 400 }
    );
  }

  try {
    const created = await getStore().createUser({
      username,
      display_name: (body.display_name || "").trim() || username,
      email: (body.email || "").trim(),
      role,
      password,
      active: body.active !== false,
    });
    await recordAudit(
      {
        actor_username: actor.username,
        actor_role: actor.role,
        action: "user.created",
        target: created.username,
        detail: `Role: ${created.role}`,
      },
      request
    );
    return NextResponse.json(
      { ok: true, user: toUserDTO(created) },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "สร้างผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}
