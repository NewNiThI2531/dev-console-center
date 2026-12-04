import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { UserRole } from "@/types/console";
import { getServerConfig } from "@/server/config";
import { getStore, type ConsoleUserRecord } from "@/server/db";

export const SESSION_COOKIE_NAME = "devconsole_session";
export const MFA_SETUP_COOKIE_NAME = "devconsole_mfa_setup";

export const SESSION_IDLE_SECONDS = 60 * 20; // 20 minutes inactivity timeout
const SESSION_TTL_SECONDS = SESSION_IDLE_SECONDS;
const MFA_SETUP_TTL_SECONDS = 60 * 15; // 15 minutes
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export interface SessionPayload {
  userId: string;
  login: string;
  role: UserRole;
  kind: "session" | "mfa_setup";
  iat: number;
  exp: number;
}

function sign(data: string): string {
  const { authSecret } = getServerConfig();
  return crypto
    .createHmac("sha256", authSecret)
    .update(data)
    .digest("base64url");
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedToken(
  user: Pick<ConsoleUserRecord, "id" | "username" | "role">,
  kind: "session" | "mfa_setup"
): string {
  const now = Math.floor(Date.now() / 1000);
  const ttl = kind === "session" ? SESSION_TTL_SECONDS : MFA_SETUP_TTL_SECONDS;
  const payload: SessionPayload = {
    userId: user.id,
    login: user.username,
    role: user.role,
    kind,
    iat: now,
    exp: now + ttl,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  return `${encoded}.${sign(encoded)}`;
}

export function verifySignedToken(
  token: string | undefined,
  expectedKind: "session" | "mfa_setup"
): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  let expected: string;
  try {
    expected = sign(encoded);
  } catch {
    return null;
  }

  if (!constantTimeEquals(signature, expected)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (parsed.kind !== expectedKind) return null;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifySignedToken(jar.get(SESSION_COOKIE_NAME)?.value, "session");
}

export async function getMfaSetupSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifySignedToken(jar.get(MFA_SETUP_COOKIE_NAME)?.value, "mfa_setup");
}

/**
 * Loads the live ConsoleUserRecord from storage for the current session.
 * Immediately reflects role changes, disablement, or username updates.
 */
export async function getCurrentUser(): Promise<ConsoleUserRecord | null> {
  const session = await getServerSession();
  if (!session) return null;
  const store = getStore();
  const user =
    (session.userId ? await store.getUserById(session.userId) : null) ||
    (session.login ? await store.getUserByUsername(session.login) : null);
  if (!user || !user.active) return null;
  return user;
}

/**
 * Resolves a user allowed to perform TOTP setup (either already signed in via Workspace Profile
 * or holding a short-lived mfa_setup cookie from Recovery Code reset).
 */
export async function getSetupEligibleUser(): Promise<ConsoleUserRecord | null> {
  const active = await getCurrentUser();
  if (active) return active;
  const setup = await getMfaSetupSession();
  if (!setup) return null;
  const store = getStore();
  const user = await store.getUserById(setup.userId);
  if (!user || !user.active) return null;
  return user;
}

export function canOperate(role: UserRole): boolean {
  return role === "admin" || role === "operator";
}

export function isAdmin(role: UserRole): boolean {
  return role === "admin";
}

export function isHttpsRequest(request?: NextRequest): boolean {
  if (!request) return process.env.NODE_ENV === "production";
  const fwdProto = request.headers.get("x-forwarded-proto");
  if (fwdProto) return fwdProto.split(",")[0].trim() === "https";
  return request.nextUrl.protocol === "https:";
}

export function sessionCookieOptions(request?: NextRequest) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function mfaSetupCookieOptions(request?: NextRequest) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: MFA_SETUP_TTL_SECONDS,
  };
}

export function getLockoutRemainingSeconds(user: ConsoleUserRecord): number {
  if (!user.locked_until) return 0;
  const diffMs = new Date(user.locked_until).getTime() - Date.now();
  return diffMs > 0 ? Math.ceil(diffMs / 1000) : 0;
}

export function applyFailedAttempt(user: ConsoleUserRecord): ConsoleUserRecord {
  const nextAttempts = (user.failed_attempts || 0) + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    return {
      ...user,
      failed_attempts: 0,
      locked_until: new Date(
        Date.now() + LOCKOUT_MINUTES * 60_000
      ).toISOString(),
    };
  }
  return {
    ...user,
    failed_attempts: nextAttempts,
  };
}
