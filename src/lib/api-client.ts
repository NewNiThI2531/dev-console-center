import type {
  AuditLogDTO,
  ProjectDetailResponse,
  ProjectHealthSummaryDTO,
  ProjectLink,
  SnapshotResponse,
  UpsertLinkRequest,
  UserProfileDTO,
  UserRole,
} from "@/types/console";

async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
    throw new Error("Unauthorized");
  }
  const text = await res.text();
  if (!res.ok) {
    try {
      const parsed = JSON.parse(text) as { error?: string };
      throw new Error(parsed.error || `Request failed (${res.status})`);
    } catch (e) {
      if (e instanceof Error && e.message) throw e;
      throw new Error(text || `Request failed (${res.status})`);
    }
  }
  return JSON.parse(text) as T;
}

export async function fetchSnapshot(refresh = false): Promise<SnapshotResponse> {
  const qs = refresh ? "?refresh=true" : "";
  const res = await fetch(`/api/console/snapshot${qs}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseResponse<SnapshotResponse>(res);
}

export async function syncConsole(): Promise<SnapshotResponse> {
  const res = await fetch("/api/console/sync", {
    method: "POST",
    cache: "no-store",
  });
  return parseResponse<SnapshotResponse>(res);
}

export async function fetchProjectDetail(
  projectId: string
): Promise<ProjectDetailResponse> {
  const res = await fetch(
    `/api/console/projects/${encodeURIComponent(projectId)}`,
    {
      method: "GET",
      cache: "no-store",
    }
  );
  return parseResponse<ProjectDetailResponse>(res);
}

export async function toggleProjectPin(
  projectId: string,
  pinned?: boolean
): Promise<{ id: string; pinned: boolean }> {
  const res = await fetch(
    `/api/console/projects/${encodeURIComponent(projectId)}/pin`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pinned === undefined ? {} : { pinned }),
    }
  );
  return parseResponse<{ id: string; pinned: boolean }>(res);
}

export async function runProjectAction(
  projectId: string,
  action: "stop" | "run" | "redeploy"
): Promise<{
  project_id: string;
  runtime_state: "running" | "stopped";
  message: string;
}> {
  const res = await fetch(
    `/api/console/projects/${encodeURIComponent(projectId)}/action`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }
  );
  return parseResponse(res);
}

export async function upsertProjectLink(
  payload: UpsertLinkRequest
): Promise<ProjectLink> {
  const res = await fetch("/api/console/links", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<ProjectLink>(res);
}

export async function deleteProjectLink(
  linkId: string
): Promise<{ deleted: string }> {
  const res = await fetch(`/api/console/links/${encodeURIComponent(linkId)}`, {
    method: "DELETE",
  });
  return parseResponse<{ deleted: string }>(res);
}

// ---------- Profile & Self-MFA ----------

export async function fetchMyProfile(): Promise<{ user: UserProfileDTO }> {
  const res = await fetch("/api/profile", { method: "GET", cache: "no-store" });
  return parseResponse<{ user: UserProfileDTO }>(res);
}

export async function updateMyProfile(payload: {
  username?: string;
  display_name?: string;
  email?: string;
  currentPassword?: string;
  newPassword?: string;
}): Promise<{ ok: boolean; user: UserProfileDTO }> {
  const res = await fetch("/api/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ ok: boolean; user: UserProfileDTO }>(res);
}

export async function startTotpSetup(): Promise<{
  ok: boolean;
  username: string;
  issuer: string;
  manualSecret: string;
  qrDataUrl: string;
}> {
  const res = await fetch("/api/auth/totp/setup", { method: "POST" });
  return parseResponse(res);
}

export async function verifyTotpSetup(code: string): Promise<{
  ok: boolean;
  enrolled: boolean;
  recoveryCodes: string[];
  user: UserProfileDTO;
}> {
  const res = await fetch("/api/auth/totp/verify-setup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return parseResponse(res);
}

export async function removeMyMfa(
  password?: string
): Promise<{ ok: boolean; user: UserProfileDTO }> {
  const res = await fetch("/api/profile/mfa", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(password ? { password } : {}),
  });
  return parseResponse<{ ok: boolean; user: UserProfileDTO }>(res);
}

// ---------- Admin Users CRUD & Export ----------

export async function fetchAdminUsers(): Promise<{ users: UserProfileDTO[] }> {
  const res = await fetch("/api/admin/users", {
    method: "GET",
    cache: "no-store",
  });
  return parseResponse<{ users: UserProfileDTO[] }>(res);
}

export async function createAdminUser(payload: {
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  password: string;
  active?: boolean;
}): Promise<{ ok: boolean; user: UserProfileDTO }> {
  const res = await fetch("/api/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ ok: boolean; user: UserProfileDTO }>(res);
}

export async function updateAdminUser(
  userId: string,
  payload: {
    username?: string;
    display_name?: string;
    email?: string;
    role?: UserRole;
    active?: boolean;
    newPassword?: string;
  }
): Promise<{ ok: boolean; user: UserProfileDTO }> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ ok: boolean; user: UserProfileDTO }>(res);
}

export async function resetUserMfa(
  userId: string
): Promise<{ ok: boolean; user: UserProfileDTO }> {
  const res = await fetch(
    `/api/admin/users/${encodeURIComponent(userId)}/mfa`,
    { method: "DELETE" }
  );
  return parseResponse<{ ok: boolean; user: UserProfileDTO }>(res);
}

export async function deleteAdminUser(
  userId: string
): Promise<{ ok: boolean; deleted: string }> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
  return parseResponse<{ ok: boolean; deleted: string }>(res);
}

export async function fetchAuditLogs(
  limit = 150
): Promise<{ logs: AuditLogDTO[] }> {
  const res = await fetch(`/api/admin/audit?limit=${limit}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseResponse<{ logs: AuditLogDTO[] }>(res);
}

export async function fetchHealthHistory(
  hours = 24
): Promise<{ hours: number; summaries: ProjectHealthSummaryDTO[] }> {
  const res = await fetch(`/api/console/health-history?hours=${hours}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseResponse<{ hours: number; summaries: ProjectHealthSummaryDTO[] }>(
    res
  );
}

export async function logoutSession(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" });
}
