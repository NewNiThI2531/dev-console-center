import { NextResponse } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { recordAudit } from "@/server/audit";
import { getStore, toUserDTO } from "@/server/db";

export async function DELETE(
  _request: Request,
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

  const updated = await store.saveUser({
    ...target,
    totp_enabled: false,
    totp_secret_enc: "",
    pending_secret_enc: "",
    last_used_step: 0,
    recovery_code_hashes: [],
    enrolled_at: null,
    failed_attempts: 0,
    locked_until: null,
  });

  await recordAudit({
    actor_username: actor.username,
    actor_role: actor.role,
    action: "user.mfa_reset",
    target: updated.username,
    detail: "Admin removed TOTP MFA",
  });

  return NextResponse.json({
    ok: true,
    user: toUserDTO(updated),
  });
}
