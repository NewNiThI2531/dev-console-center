import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCachedSnapshot, getSnapshot } from "@/server/aggregator";
import { getServerConfig } from "@/server/config";
import { toUserDTO } from "@/server/db";
import type { SnapshotResponse } from "@/types/console";
import { DevConsoleApp } from "@/components/DevConsoleApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const cfg = getServerConfig();
  let snapshot: SnapshotResponse | null = null;
  let error: string | null = null;

  if (cfg.demoMode) {
    try {
      snapshot = await getSnapshot(false);
    } catch (err) {
      error =
        err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลคอนโซลได้";
    }
  } else {
    // Non-blocking SSR: return warm cache immediately if available; otherwise
    // render the Console shell + skeleton instantly and stream snapshot on client.
    snapshot = getCachedSnapshot();
  }

  return (
    <DevConsoleApp
      initialSnapshot={snapshot}
      initialError={error}
      initialUser={toUserDTO(user)}
      mfaEnabled={cfg.mfaEnabled}
    />
  );
}
