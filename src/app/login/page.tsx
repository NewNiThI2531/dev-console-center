import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getServerConfig } from "@/server/config";
import { getStore } from "@/server/db";
import { LoginCard } from "@/components/auth/LoginCard";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  const params = await searchParams;
  const cfg = getServerConfig();
  const store = getStore();
  await store.ensureBootstrapAdmin();
  const users = await store.listUsers();

  return (
    <LoginCard
      configured={users.length > 0}
      mfaEnabled={cfg.mfaEnabled}
      idleExpired={params?.reason === "idle"}
    />
  );
}
