import type { NextRequest } from "next/server";
import { getStore, type AuditLogInput } from "./db";

export function extractRequestIp(request?: NextRequest): string {
  if (!request) return "";
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "";
}

export async function recordAudit(
  input: AuditLogInput,
  request?: NextRequest
): Promise<void> {
  try {
    await getStore().appendAuditLog({
      ...input,
      ip_address: input.ip_address || extractRequestIp(request),
    });
  } catch {
    // Never break the primary flow if audit persistence encounters a transient error
  }
}
