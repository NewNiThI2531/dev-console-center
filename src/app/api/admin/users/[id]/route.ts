import { NextRequest, NextResponse } from "next/server";
import {
  createSignedToken,
  getCurrentUser,
  isAdmin,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getStore, toUserDTO } from "@/server/db";
import { hashPassword } from "@/server/password";
import type { UserRole } from "@/types/console";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const { id } = await context.params;
  const store = getStore();
  const target = await store.getUserById(id);
  if (!target) {
    return NextResponse.json({ error: "ไม่พบผู้ใช้งาน" }, { status: 404 });
  }

  let body: {
    username?: string;
    display_name?: string;
    email?: string;
    role?: UserRole;
    active?: boolean;
    newPassword?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const nextRole: UserRole =
    body.role === "admin" || body.role === "operator" || body.role === "viewer"
      ? body.role
      : target.role;
  const nextActive =
    body.active !== undefined ? Boolean(body.active) : target.active;

  // Protect the last active admin from being demoted or disabled
  if (target.role === "admin" && (nextRole !== "admin" || !nextActive)) {
    const allUsers = await store.listUsers();
    const otherActiveAdmins = allUsers.filter(
      (u) => u.id !== target.id && u.role === "admin" && u.active
    );
    if (otherActiveAdmins.length === 0) {
      return NextResponse.json(
        { error: "ต้องมีผู้ดูแลระบบ (Admin) ที่เปิดใช้งานอย่างน้อย 1 บัญชี" },
        { status: 400 }
      );
    }
  }

  let nextUsername = target.username;
  if (body.username && body.username.trim()) {
    const candidate = body.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,32}$/.test(candidate)) {
      return NextResponse.json(
        { error: "Username ต้องเป็น a-z, 0-9, ., _, - ยาว 2-32 ตัวอักษร" },
        { status: 400 }
      );
    }
    nextUsername = candidate;
  }

  let nextPasswordHash = target.password_hash;
  if (body.newPassword && body.newPassword.trim()) {
    const np = body.newPassword.trim();
    if (np.length < 6) {
      return NextResponse.json(
        { error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" },
        { status: 400 }
      );
    }
    nextPasswordHash = hashPassword(np);
  }

  try {
    const updated = await store.saveUser({
      ...target,
      username: nextUsername,
      display_name:
        body.display_name !== undefined
          ? body.display_name.trim() || nextUsername
          : target.display_name,
      email: body.email !== undefined ? body.email.trim() : target.email,
      role: nextRole,
      active: nextActive,
      password_hash: nextPasswordHash,
      failed_attempts: 0,
      locked_until: null,
    });

    await recordAudit(
      {
        actor_username: actor.username,
        actor_role: actor.role,
        action: "user.updated",
        target: updated.username,
        detail: `role=${updated.role} active=${updated.active}`,
      },
      request
    );

    const response = NextResponse.json({
      ok: true,
      user: toUserDTO(updated),
    });

    if (actor.id === updated.id && updated.username !== actor.username) {
      response.cookies.set(
        SESSION_COOKIE_NAME,
        createSignedToken(updated, "session"),
        sessionCookieOptions(request)
      );
    }

    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "แก้ไขผู้ใช้ไม่สำเร็จ" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isAdmin(actor.role)) {
    return NextResponse.json({ error: "forbidden: admin only" }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === actor.id) {
    return NextResponse.json(
      { error: "ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้" },
      { status: 400 }
    );
  }

  const store = getStore();
  const target = await store.getUserById(id);
  if (!target) {
    return NextResponse.json({ error: "ไม่พบผู้ใช้งาน" }, { status: 404 });
  }

  if (target.role === "admin") {
    const allUsers = await store.listUsers();
    const otherActiveAdmins = allUsers.filter(
      (u) => u.id !== target.id && u.role === "admin" && u.active
    );
    if (otherActiveAdmins.length === 0) {
      return NextResponse.json(
        { error: "ไม่สามารถลบ Admin คนสุดท้ายได้" },
        { status: 400 }
      );
    }
  }

  await store.deleteUser(id);
  await recordAudit(
    {
      actor_username: actor.username,
      actor_role: actor.role,
      action: "user.deleted",
      target: target.username,
      detail: `Deleted ${target.role} account`,
    },
    _request
  );
  return NextResponse.json({ ok: true, deleted: id });
}
