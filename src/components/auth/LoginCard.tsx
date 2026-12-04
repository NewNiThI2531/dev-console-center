"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/types/console";
import { BrandLogo } from "@/components/shell/BrandLogo";

interface LoginCardProps {
  configured: boolean;
  mfaEnabled: boolean;
  idleExpired?: boolean;
}

type Stage =
  | "direct-login"
  | "identify"
  | "password"
  | "mfa-choice"
  | "setup-totp"
  | "recovery-codes"
  | "totp-login";

interface SetupQrPayload {
  username: string;
  issuer: string;
  manualSecret: string;
  qrDataUrl: string;
}

export function LoginCard({
  configured,
  mfaEnabled,
  idleExpired = false,
}: LoginCardProps) {
  const router = useRouter();

  const [stage, setStage] = useState<Stage>(
    mfaEnabled ? "identify" : "direct-login"
  );
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [userRole, setUserRole] = useState<UserRole>("viewer");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [resetTotpOnRecovery, setResetTotpOnRecovery] = useState(false);

  const [qrPayload, setQrPayload] = useState<SetupQrPayload | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [error, setError] = useState("");

  function enterConsole() {
    if (navigating) return;
    setNavigating(true);
    setError("");
    router.replace("/");
  }

  useEffect(() => {
    if (stage !== "setup-totp" || qrPayload) return;
    let cancelled = false;

    fetch("/api/auth/totp/setup", { method: "POST" })
      .then(async (res) => {
        const data = (await res.json()) as SetupQrPayload & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || "ไม่สามารถสร้าง QR Code ได้");
          return;
        }
        setQrPayload(data);
      })
      .catch(() => {
        if (!cancelled) setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
      });

    return () => {
      cancelled = true;
    };
  }, [stage, qrPayload]);

  async function handleIdentify(e: FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/auth/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim() }),
      });
      const data = (await res.json()) as {
        found?: boolean;
        username?: string;
        displayName?: string;
        role?: UserRole;
        totpEnabled?: boolean;
        lockoutSeconds?: number;
        error?: string;
      };

      if (!res.ok || !data.found) {
        setError(data.error || "ไม่พบผู้ใช้งานนี้");
        return;
      }

      setUsername(data.username || username.trim());
      setDisplayName(data.displayName || username.trim());
      setUserRole(data.role || "viewer");

      if (data.lockoutSeconds && data.lockoutSeconds > 0) {
        setError(
          `บัญชีนี้ถูกล็อกชั่วคราว กรุณารออีก ${Math.ceil(data.lockoutSeconds / 60)} นาที`
        );
      }

      setStage(data.totpEnabled ? "totp-login" : "password");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (!password) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        next?: string;
        totpEnabled?: boolean;
      };

      if (data.totpEnabled && mfaEnabled) {
        setStage("totp-login");
        setPassword("");
        setError(data.error || "");
        return;
      }

      if (!res.ok || !data.ok) {
        setError(data.error || "Username หรือ Password ไม่ถูกต้อง");
        return;
      }

      setPassword("");
      if (!mfaEnabled || data.next === "workspace") {
        enterConsole();
        return;
      }
      setStage("mfa-choice");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifySetup(e: FormEvent) {
    e.preventDefault();
    if (!totpCode.trim()) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/auth/totp/verify-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        recoveryCodes?: string[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "รหัส 6 หลักไม่ถูกต้อง");
        return;
      }

      setRecoveryCodes(data.recoveryCodes || []);
      setTotpCode("");
      setStage("recovery-codes");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTotpLogin(e: FormEvent) {
    e.preventDefault();
    if (!totpCode.trim()) return;
    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/auth/login-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          code: totpCode.trim(),
          mode: useRecovery ? "recovery" : "totp",
          resetTotp: useRecovery ? resetTotpOnRecovery : false,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        next?: string;
        totpEnabled?: boolean;
      };

      if (data.totpEnabled === false) {
        setStage("password");
        setError(data.error || "");
        return;
      }

      if (!res.ok || !data.ok) {
        setError(data.error || "รหัสยืนยันไม่ถูกต้อง");
        return;
      }

      if (data.next === "setup-totp") {
        setTotpCode("");
        setUseRecovery(false);
        setResetTotpOnRecovery(false);
        setQrPayload(null);
        setStage("setup-totp");
        return;
      }

      enterConsole();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  }

  function handleCopyText(text: string, which: "key" | "codes") {
    navigator.clipboard?.writeText(text).then(() => {
      if (which === "key") {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 1800);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 1800);
      }
    });
  }

  function resetToIdentify() {
    setStage("identify");
    setPassword("");
    setTotpCode("");
    setUseRecovery(false);
    setError("");
  }

  const badgeLabel =
    stage === "direct-login"
      ? "DEMO"
      : stage === "identify"
        ? "SIGN IN"
        : stage === "password"
          ? "PASSWORD"
          : stage === "mfa-choice"
            ? "MFA"
            : stage === "setup-totp"
              ? "TOTP SETUP"
              : stage === "recovery-codes"
                ? "BACKUP"
                : "TOTP MFA";

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4">
      <div className="w-full max-w-sm panel-frame rounded-[4px] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 panel-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BrandLogo />
            <span className="font-mono text-xs font-semibold tracking-tight">
              Console Center
            </span>
          </div>
          <span className="px-1.5 py-0.5 rounded-[2px] tag-web font-mono text-xs">
            {badgeLabel}
          </span>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {idleExpired && !error && (
            <div className="border border-[var(--warning)]/40 bg-[var(--warning)]/10 rounded-[3px] px-3 py-2 text-[var(--warning)] font-mono">
              ออกจากระบบอัตโนมัติเนื่องจากไม่มีการใช้งานเกิน 20 นาที
            </div>
          )}

          {error && (
            <div className="alert-strip rounded-[3px] px-3 py-2 text-[var(--error)] font-mono">
              {error}
            </div>
          )}

          {!configured && (
            <div className="border border-[var(--border)] rounded-[3px] p-3 surface-subtle space-y-1.5 font-mono text-[var(--muted-foreground)]">
              <div className="text-[var(--warning)] font-semibold">
                ยังไม่ได้ตั้งค่าบัญชีผู้ดูแลระบบ
              </div>
              <div>
                ตั้งค่า{" "}
                <code className="text-[var(--foreground)]">CONSOLE_USERNAME</code>{" "}
                และ{" "}
                <code className="text-[var(--foreground)]">CONSOLE_PASSWORD</code>{" "}
                ในไฟล์ <code className="text-[var(--foreground)]">.env.local</code>
              </div>
            </div>
          )}

          {/* DIRECT LOGIN (Demo mode without MFA) */}
          {stage === "direct-login" && configured && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div className="space-y-1">
                <h1 className="text-sm font-semibold text-[var(--foreground)]">
                  เข้าสู่ระบบ Console Center
                </h1>
                <p className="text-[var(--muted-foreground)]">
                  กรอก Username และ Password เพื่อเข้าใช้งาน
                </p>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="direct-username"
                  className="block font-mono text-[var(--muted-foreground)]"
                >
                  Username
                </label>
                <input
                  id="direct-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  autoFocus
                  className="w-full h-9 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="direct-password"
                  className="block font-mono text-[var(--muted-foreground)]"
                >
                  Password
                </label>
                <input
                  id="direct-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || navigating || !username.trim() || !password}
                className="w-full h-9 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {submitting || navigating ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
              </button>
            </form>
          )}

          {/* STEP 1: Identify Username (when MFA_ENABLED=true) */}
          {stage === "identify" && configured && (
            <form onSubmit={handleIdentify} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="login-username"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]"
                >
                  Username
                </label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username"
                  autoFocus
                  className="w-full h-10 px-3 rounded-[3px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !username.trim()}
                className="w-full h-10 rounded-[3px] surface-paper font-semibold tracking-tight hover:opacity-90 cursor-pointer disabled:opacity-45 transition-opacity"
              >
                {submitting ? "Signing in..." : "Sign in"}
              </button>
            </form>
          )}

          {/* STEP 2A: Password Login (when MFA is NOT enabled) */}
          {stage === "password" && (
            <form onSubmit={handlePasswordSubmit} className="space-y-3">
              <div className="flex items-center justify-between border border-[var(--border)] rounded-[2px] px-3 py-2 surface-subtle font-mono">
                <div className="min-w-0">
                  <div className="text-[var(--foreground)] font-semibold truncate">
                    {displayName}
                  </div>
                  <div className="text-[var(--muted-foreground)] text-[11px]">
                    @{username} · {userRole.toUpperCase()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetToIdentify}
                  className="text-[var(--link)] hover:underline cursor-pointer shrink-0"
                >
                  เปลี่ยนชื่อ
                </button>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="login-password"
                  className="block font-mono text-[var(--muted-foreground)]"
                >
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoFocus
                  className="w-full h-9 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !password}
                className="w-full h-9 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {submitting ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
              </button>
            </form>
          )}

          {/* STEP 2A-2: Optional MFA Choice (Enroll now OR Skip!) */}
          {stage === "mfa-choice" && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--success)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)]" />
                  เข้าสู่ระบบสำเร็จ
                </div>
                <h1 className="text-sm font-semibold text-[var(--foreground)]">
                  ตั้งค่า Authenticator (MFA)
                </h1>
                <p className="text-[var(--muted-foreground)] leading-relaxed">
                  เปิดใช้รหัสยืนยัน 6 หลักสำหรับครั้งถัดไป หรือตั้งค่าภายหลังได้ที่หน้า{" "}
                  <span className="text-[var(--foreground)]">โปรไฟล์</span>
                </p>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={navigating}
                  onClick={() => {
                    setQrPayload(null);
                    setError("");
                    setStage("setup-totp");
                  }}
                  className="w-full h-10 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 transition-opacity"
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <span>ตั้งค่า Authenticator</span>
                </button>
                <button
                  type="button"
                  disabled={navigating}
                  onClick={enterConsole}
                  className="w-full h-10 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover text-[var(--muted-foreground)] hover:text-[var(--foreground)] font-medium cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {navigating
                    ? "กำลังเข้าสู่ Console..."
                    : "ข้าม (Skip) เข้าใช้งาน →"}
                </button>
              </div>
            </div>
          )}

          {/* TOTP QR Code Setup */}
          {stage === "setup-totp" && (
            <form onSubmit={handleVerifySetup} className="space-y-3.5">
              <div className="space-y-1">
                <h1 className="text-sm font-semibold text-[var(--foreground)]">
                  ลงทะเบียน Authenticator App
                </h1>
                <p className="text-[var(--muted-foreground)]">
                  สแกน QR ด้วย Google / Microsoft Authenticator, 1Password หรือ Apple
                  Passwords แล้วกรอกรหัส 6 หลักเพื่อยืนยัน
                </p>
              </div>

              {qrPayload ? (
                <div className="space-y-2.5">
                  <div className="surface-paper rounded-[3px] p-3 flex flex-col items-center gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrPayload.qrDataUrl}
                      alt="TOTP QR Code"
                      width={196}
                      height={196}
                      className="rounded-[2px]"
                    />
                    <div className="font-mono text-xs surface-paper-muted">
                      {qrPayload.issuer} · {qrPayload.username}
                    </div>
                  </div>

                  <div className="border border-[var(--border)] rounded-[2px] p-2.5 surface-subtle flex items-center justify-between gap-2 font-mono">
                    <div className="min-w-0">
                      <div className="text-[var(--muted-foreground)] text-[11px]">
                        Setup Key (กรอกเอง)
                      </div>
                      <div className="truncate select-all text-[var(--foreground)]">
                        {qrPayload.manualSecret}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(qrPayload.manualSecret, "key")
                      }
                      className="px-2 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover shrink-0 cursor-pointer"
                    >
                      {copiedKey ? "คัดลอกแล้ว" : "คัดลอก"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="h-44 border border-[var(--border)] rounded-[3px] surface-subtle flex items-center justify-center font-mono text-[var(--muted-foreground)]">
                  กำลังสร้าง QR Code...
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="setup-code"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]"
                >
                  Authenticator Code
                </label>
                <input
                  id="setup-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={7}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="000000"
                  autoFocus
                  className="w-full h-10 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono text-center text-base tracking-[0.35em] tabular-nums placeholder:text-[var(--placeholder)] ring-focus"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || navigating}
                  onClick={enterConsole}
                  className="h-9 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer disabled:opacity-50"
                >
                  {navigating ? "กำลังเข้า..." : "ข้ามก่อน"}
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    navigating ||
                    totpCode.replace(/\D/g, "").length < 6
                  }
                  className="flex-1 h-9 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "กำลังยืนยัน..." : "ยืนยันและเปิดใช้งาน"}
                </button>
              </div>
            </form>
          )}

          {/* One-Time Recovery Codes */}
          {stage === "recovery-codes" && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <h1 className="text-sm font-semibold text-[var(--success)]">
                  ลงทะเบียน MFA สำเร็จแล้ว
                </h1>
                <p className="text-[var(--muted-foreground)]">
                  เก็บรหัสกู้คืน 8 ชุดนี้ไว้ในที่ปลอดภัย (แสดงครั้งเดียว)
                  ครั้งถัดไปให้ล็อกอินด้วย Username + รหัส 6 หลักจากแอป
                </p>
              </div>

              <div className="border border-[var(--border)] rounded-[3px] p-3 surface-subtle grid grid-cols-2 gap-1.5 font-mono text-center">
                {recoveryCodes.map((rc) => (
                  <div
                    key={rc}
                    className="py-1 px-2 rounded-[2px] bg-[var(--background)] border border-[var(--border)] tabular-nums select-all"
                  >
                    {rc}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(recoveryCodes.join("\n"), "codes")
                  }
                  className="flex-1 h-9 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover font-medium cursor-pointer"
                >
                  {copiedCodes ? "คัดลอกแล้ว" : "คัดลอกทั้งหมด"}
                </button>
                <button
                  type="button"
                  disabled={navigating}
                  onClick={enterConsole}
                  className="flex-1 h-9 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  {navigating ? "กำลังเข้าสู่ Console..." : "เข้าสู่ Console →"}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2B: Subsequent Login via TOTP 6-digit (or Recovery Code) */}
          {stage === "totp-login" && (
            <form onSubmit={handleTotpLogin} className="space-y-3">
              <div className="flex items-center justify-between border border-[var(--border)] rounded-[2px] px-3 py-2 surface-subtle font-mono">
                <div className="min-w-0">
                  <div className="text-[var(--foreground)] font-semibold truncate">
                    {displayName}
                  </div>
                  <div className="text-[var(--muted-foreground)] text-[11px]">
                    @{username} · MFA Active
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetToIdentify}
                  className="text-[var(--link)] hover:underline cursor-pointer shrink-0"
                >
                  เปลี่ยนชื่อ
                </button>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="totp-input"
                  className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]"
                >
                  {useRecovery ? "Recovery Code" : "Authenticator Code"}
                </label>
                <input
                  id="totp-input"
                  type="text"
                  inputMode={useRecovery ? "text" : "numeric"}
                  autoComplete="one-time-code"
                  maxLength={useRecovery ? 12 : 7}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder={useRecovery ? "XXXX-XXXX" : "000000"}
                  autoFocus
                  className={`w-full h-10 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus ${
                    useRecovery
                      ? "uppercase tracking-wider"
                      : "text-center text-base tracking-[0.35em] tabular-nums"
                  }`}
                />
              </div>

              {useRecovery && (
                <label className="inline-flex items-center gap-2 text-[var(--muted-foreground)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={resetTotpOnRecovery}
                    onChange={(e) => setResetTotpOnRecovery(e.target.checked)}
                    className="accent-[var(--warning)]"
                  />
                  <span>รีเซ็ตเพื่อผูก Authenticator เครื่องใหม่ทันที</span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting || navigating || !totpCode.trim()}
                className="w-full h-9 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {submitting || navigating ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecovery((v) => !v);
                    setTotpCode("");
                    setError("");
                  }}
                  className="font-mono text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  {useRecovery
                    ? "← กลับไปใช้ Authenticator Code"
                    : "มือถือหาย? ใช้ Recovery Code"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
