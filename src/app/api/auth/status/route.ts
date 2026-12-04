import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getStore, toUserDTO } from "@/server/db";

export async function GET() {
  const store = getStore();
  await store.ensureBootstrapAdmin();
  const [user, users] = await Promise.all([getCurrentUser(), store.listUsers()]);

  return NextResponse.json({
    configured: users.length > 0,
    authenticated: Boolean(user),
    user: user ? toUserDTO(user) : null,
    storeDriver: store.driver,
  });
}
