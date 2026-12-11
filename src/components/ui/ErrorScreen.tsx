"use client";

import Link from "next/link";
import { BrandLogo } from "@/components/shell/BrandLogo";

export type HttpErrorCode = 400 | 401 | 403 | 404 | 429 | 500 | 502 | 503;

interface ErrorPreset {
  badge: string;
  title: string;
  description: string;
  tone: "error" | "warning";
}

const ERROR_PRESETS: Record<number, ErrorPreset> = {
  400: {
    badge: "BAD REQUEST",
    title: "คำขอไม่ถูกต้อง",
    description: "ข้อมูลที่ส่งไปยังเซิร์ฟเวอร์ไม่ครบถ้วนหรือรูปแบบไม่ถูกต้อง",
    tone: "warning",
  },
  401: {
    badge: "UNAUTHORIZED",
    title: "ยังไม่ได้เข้าสู่ระบบ หรือเซสชันหมดอายุ",
    description: "กรุณาเข้าสู่ระบบใหม่อีกครั้งเพื่อดำเนินการต่อ",
    tone: "warning",
  },
  403: {
    badge: "FORBIDDEN",
    title: "ไม่มีสิทธิ์เข้าถึงหน้านี้",
    description: "บัญชีของคุณไม่มีสิทธิ์เพียงพอสำหรับทรัพยากรหรือคำสั่งนี้",
    tone: "warning",
  },
  404: {
    badge: "NOT FOUND",
    title: "ไม่พบหน้าที่คุณต้องการ",
    description: "URL นี้อาจถูกย้าย ลบออก หรือพิมพ์ที่อยู่ไม่ถูกต้อง",
    tone: "warning",
  },
  429: {
    badge: "RATE LIMITED",
    title: "ส่งคำขอถี่เกินกำหนด",
    description: "กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
    tone: "warning",
  },
  500: {
    badge: "INTERNAL ERROR",
    title: "เกิดข้อผิดพลาดภายในระบบ",
    description: "ระบบไม่สามารถประมวลผลคำขอนี้ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง",
    tone: "error",
  },
  502: {
    badge: "BAD GATEWAY",
    title: "เชื่อมต่อบริการปลายทางไม่สำเร็จ",
    description: "Upstream API ตอบสนองผิดพลาดชั่วคราว กรุณาลองใหม่",
    tone: "error",
  },
  503: {
    badge: "UNAVAILABLE",
    title: "ระบบไม่พร้อมให้บริการชั่วคราว",
    description: "เซิร์ฟเวอร์หรือฐานข้อมูลกำลังพัก/ปรับปรุง กรุณาลองใหม่ภายหลัง",
    tone: "error",
  },
};

interface ErrorScreenProps {
  code: number;
  title?: string;
  description?: string;
  detail?: string;
  digest?: string;
  onRetry?: () => void;
  showLoginAction?: boolean;
}

export function ErrorScreen({
  code,
  title,
  description,
  detail,
  digest,
  onRetry,
  showLoginAction = false,
}: ErrorScreenProps) {
  const preset = ERROR_PRESETS[code] || ERROR_PRESETS[500];
  const isError = preset.tone === "error";

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[var(--background)] text-[var(--foreground)] safe-top safe-bottom">
      <div className="w-full max-w-md panel-frame rounded-[4px] overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 panel-header flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrandLogo />
            <span className="font-mono text-xs font-semibold tracking-tight truncate">
              Console Center
            </span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded-[2px] font-mono text-[11px] shrink-0 ${
              isError ? "tag-error" : "tag-warning"
            }`}
          >
            HTTP {code} · {preset.badge}
          </span>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Big Monospace Code Display */}
          <div className="flex items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]">
                Status Code
              </div>
              <div
                className={`text-5xl sm:text-6xl font-mono font-bold tracking-tight tabular-nums leading-none ${
                  isError ? "text-[var(--error)]" : "text-[var(--warning)]"
                }`}
              >
                {code}
              </div>
            </div>
            <div className="text-right font-mono text-[11px] text-[var(--muted-foreground)] space-y-0.5">
              <div>{preset.badge}</div>
              {digest && (
                <div className="opacity-80">ID: {digest.slice(0, 12)}</div>
              )}
            </div>
          </div>

          {/* Message */}
          <div className="space-y-1.5">
            <h1 className="text-sm font-semibold text-[var(--foreground)]">
              {title || preset.title}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
              {description || preset.description}
            </p>
          </div>

          {/* Technical Detail Strip */}
          {detail && (
            <div className="border border-[var(--border)] bg-[var(--background)] rounded-[3px] px-3 py-2 font-mono text-[11px] text-[var(--muted-foreground)] break-words">
              {detail}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="flex-1 min-w-[120px] h-9 px-3 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer"
              >
                ลองใหม่อีกครั้ง
              </button>
            )}

            <Link
              href="/"
              className={`${
                onRetry
                  ? "flex-1 min-w-[120px] border border-[var(--border)] bg-[var(--background)] surface-hover text-[var(--foreground)] font-medium"
                  : "flex-1 surface-paper font-semibold hover:opacity-90"
              } h-9 px-3 rounded-[3px] inline-flex items-center justify-center`}
            >
              กลับหน้า Overview
            </Link>

            {(showLoginAction || code === 401 || code === 403) && (
              <Link
                href="/login"
                className="h-9 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover text-[var(--muted-foreground)] hover:text-[var(--foreground)] font-medium inline-flex items-center justify-center"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
