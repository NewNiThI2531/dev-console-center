"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { UserProfileDTO } from "@/types/console";
import {
  removeMyMfa,
  startTotpSetup,
  updateMyProfile,
  verifyTotpSetup,
} from "@/lib/api-client";

interface ProfileViewProps {
  user: UserProfileDTO;
  mfaEnabled: boolean;
  onUserUpdated: (user: UserProfileDTO) => void;
  onToast: (msg: string) => void;
}

const ROLE_DESCRIPTIONS = {
  admin: "สิทธิ์ผู้ดูแลระบบเต็มรูปแบบ (Monitor + สั่ง Stop/Run/Edit + จัดการ Admin/Users + Export Excel)",
  operator: "สิทธิ์ปฏิบัติการ (Monitor + สั่ง Stop/Run/Redeploy + ปักหมุดและผูกโปรเจกต์)",
  viewer: "สิทธิ์ดูข้อมูลอย่างเดียว (Monitor Only — ดู Mind Map, Dashboard, Logs และลิงก์ภายนอก)",
};

export function ProfileView({
  user,
  mfaEnabled,
  onUserUpdated,
  onToast,
}: ProfileViewProps) {
  const [username, setUsername] = useState(user.username);
  const [displayName, setDisplayName] = useState(user.display_name);
  const [email, setEmail] = useState(user.email);

  useEffect(() => {
    setUsername(user.username);
    setDisplayName(user.display_name);
    setEmail(user.email);
  }, [user.username, user.display_name, user.email]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState("");

  // MFA enrollment state
  const [enrolling, setEnrolling] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [manualSecret, setManualSecret] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaErr, setMfaErr] = useState("");

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileErr("");

    try {
      const res = await updateMyProfile({
        username: user.role === "admin" ? username : undefined,
        display_name: displayName,
        email,
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
      });
      onUserUpdated(res.user);
      setCurrentPassword("");
      setNewPassword("");
      onToast("อัปเดตข้อมูลโปรไฟล์เรียบร้อยแล้ว");
    } catch (err) {
      setProfileErr(
        err instanceof Error ? err.message : "อัปเดตข้อมูลไม่สำเร็จ"
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleBeginEnroll() {
    setMfaBusy(true);
    setMfaErr("");
    setRecoveryCodes([]);
    try {
      const res = await startTotpSetup();
      setQrDataUrl(res.qrDataUrl);
      setManualSecret(res.manualSecret);
      setEnrolling(true);
    } catch (err) {
      setMfaErr(err instanceof Error ? err.message : "ไม่สามารถสร้าง QR ได้");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleConfirmEnroll(e: FormEvent) {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setMfaBusy(true);
    setMfaErr("");
    try {
      const res = await verifyTotpSetup(verifyCode.trim());
      onUserUpdated(res.user);
      setRecoveryCodes(res.recoveryCodes);
      setEnrolling(false);
      setQrDataUrl("");
      setManualSecret("");
      setVerifyCode("");
      onToast("เปิดใช้งาน Authenticator (MFA) เรียบร้อยแล้ว");
    } catch (err) {
      setMfaErr(err instanceof Error ? err.message : "รหัส 6 หลักไม่ถูกต้อง");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleDisableMfa() {
    if (
      !window.confirm(
        "ยืนยันการลบ MFA? บัญชีของคุณจะกลับไปใช้ Username + Password ในการเข้าสู่ระบบ"
      )
    ) {
      return;
    }
    setMfaBusy(true);
    setMfaErr("");
    try {
      const res = await removeMyMfa();
      onUserUpdated(res.user);
      setRecoveryCodes([]);
      onToast("ลบ MFA เรียบร้อยแล้ว (กลับไปใช้รหัสผ่าน)");
    } catch (err) {
      setMfaErr(err instanceof Error ? err.message : "ไม่สามารถลบ MFA ได้");
    } finally {
      setMfaBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
      {/* Left: Profile & Password */}
      <div className="lg:col-span-6 space-y-4">
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-4 panel-header flex items-center justify-between">
            <span className="font-semibold">ข้อมูลบัญชีผู้ใช้ (Profile)</span>
            <span
              className={`px-1.5 py-0.5 rounded-[2px] font-mono ${
                user.role === "admin"
                  ? "tag-error"
                  : user.role === "operator"
                    ? "tag-warning"
                    : "tag-web"
              }`}
            >
              {user.role.toUpperCase()}
            </span>
          </div>

          <form onSubmit={handleSaveProfile} className="p-4 space-y-3.5">
            <div className="border border-[var(--border)] rounded-[2px] px-3 py-2 surface-subtle text-[var(--muted-foreground)]">
              {ROLE_DESCRIPTIONS[user.role]}
            </div>

            {profileErr && (
              <div className="alert-strip rounded-[3px] px-3 py-2 font-mono text-[var(--error)]">
                {profileErr}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  disabled={user.role !== "admin"}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus disabled:opacity-60"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  ชื่อแสดงผล (Display Name)
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] ring-focus"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-mono text-[var(--muted-foreground)]">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
              />
            </div>

            <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
              <div className="font-mono text-[var(--muted-foreground)] uppercase">
                เปลี่ยนรหัสผ่าน (เว้นว่างหากไม่เปลี่ยน)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    รหัสผ่านปัจจุบัน
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="h-8 px-4 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? "กำลังบันทึก..." : "บันทึกข้อมูลโปรไฟล์"}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Right: TOTP MFA Self-Service Management */}
      <div className="lg:col-span-6 space-y-4">
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-4 panel-header flex items-center justify-between">
            <span className="font-semibold">
              ความปลอดภัย · Authenticator (TOTP MFA)
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-[2px] font-mono ${
                user.totp_enabled ? "tag-neon" : "tag-muted"
              }`}
            >
              {user.totp_enabled ? "MFA ACTIVE" : "PASSWORD ONLY"}
            </span>
          </div>

          <div className="p-4 space-y-4">
            {mfaErr && (
              <div className="alert-strip rounded-[3px] px-3 py-2 font-mono text-[var(--error)]">
                {mfaErr}
              </div>
            )}

            {!mfaEnabled && (
              <div className="border border-[var(--border)] rounded-[3px] p-3 surface-subtle font-mono text-[var(--muted-foreground)]">
                <span className="text-[var(--warning)] font-semibold">
                  DEMO VERSION:
                </span>{" "}
                ระบบ MFA ถูกปิดไว้ชั่วคราวสำหรับการเดโม (ใช้ Username + Password)
                หากต้องการเปิดใช้งาน MFA ให้ตั้งค่า{" "}
                <code className="text-[var(--foreground)]">MFA_ENABLED=true</code>{" "}
                ในไฟล์ <code className="text-[var(--foreground)]">.env.local</code>
              </div>
            )}

            {mfaEnabled && user.totp_enabled ? (
              <div className="space-y-3">
                <div className="border border-[var(--border)] rounded-[3px] divide-y divide-[var(--border)] font-mono">
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-[var(--muted-foreground)]">
                      วิธีล็อกอินปัจจุบัน
                    </span>
                    <span className="text-[var(--success)]">
                      Username + รหัส 6 หลัก (TOTP)
                    </span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-[var(--muted-foreground)]">
                      ลงทะเบียนเมื่อ
                    </span>
                    <span>
                      {user.enrolled_at
                        ? new Date(user.enrolled_at).toLocaleString("th-TH")
                        : "—"}
                    </span>
                  </div>
                  <div className="px-3 py-2 flex justify-between">
                    <span className="text-[var(--muted-foreground)]">
                      Recovery Codes คงเหลือ
                    </span>
                    <span className="tabular-nums">
                      {user.remaining_recovery_codes} / 8
                    </span>
                  </div>
                </div>

                {recoveryCodes.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[var(--success)] font-semibold">
                      รหัสกู้คืน 8 ชุด (เก็บบันทึกไว้ก่อนออกจากหน้านี้):
                    </div>
                    <div className="border border-[var(--border)] rounded-[3px] p-3 surface-subtle grid grid-cols-2 gap-1.5 font-mono text-center">
                      {recoveryCodes.map((rc) => (
                        <div
                          key={rc}
                          className="py-1 px-2 rounded-[2px] bg-[var(--background)] border border-[var(--border)] select-all"
                        >
                          {rc}
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(recoveryCodes.join("\n"));
                        onToast("คัดลอก Recovery Codes ทั้งหมดแล้ว");
                      }}
                      className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
                    >
                      คัดลอก Recovery Codes ทั้งหมด
                    </button>
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between gap-2">
                  <span className="text-[var(--muted-foreground)]">
                    หากต้องการกลับไปใช้รหัสผ่านหรือเปลี่ยนเครื่อง สามารถลบ MFA ได้
                  </span>
                  <button
                    type="button"
                    disabled={mfaBusy}
                    onClick={handleDisableMfa}
                    className="h-8 px-3 rounded-[3px] tag-error font-medium cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {mfaBusy ? "กำลังลบ..." : "ลบ MFA"}
                  </button>
                </div>
              </div>
            ) : !mfaEnabled ? null : !enrolling ? (
              <div className="space-y-3">
                <p className="text-[var(--muted-foreground)]">
                  ปัจจุบันบัญชีนี้ล็อกอินด้วย{" "}
                  <span className="font-mono text-[var(--foreground)]">
                    Username + Password
                  </span>{" "}
                  คุณสามารถเปิดใช้งานแอป Authenticator (Google Authenticator,
                  Microsoft Authenticator, 1Password, Apple Passwords)
                  เพื่อให้ล็อกอินรอบถัดไปใช้รหัส 6 หลักแทนรหัสผ่านได้
                </p>
                <button
                  type="button"
                  disabled={mfaBusy}
                  onClick={handleBeginEnroll}
                  className="h-8 px-4 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {mfaBusy
                    ? "กำลังสร้าง QR Code..."
                    : "+ ลงทะเบียน Authenticator (TOTP)"}
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmEnroll} className="space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="surface-paper rounded-[3px] p-2.5 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="TOTP QR Code"
                      width={168}
                      height={168}
                      className="rounded-[2px]"
                    />
                  </div>
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="font-semibold">
                      1. สแกน QR ด้วยแอป Authenticator
                    </div>
                    <div className="border border-[var(--border)] rounded-[2px] p-2 surface-subtle font-mono">
                      <div className="text-[11px] text-[var(--muted-foreground)]">
                        Setup Key
                      </div>
                      <div className="break-all select-all">{manualSecret}</div>
                    </div>
                    <div className="font-semibold pt-1">
                      2. กรอกรหัส 6 หลักเพื่อยืนยัน
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={7}
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="000000"
                      className="w-full h-9 px-3 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono text-center text-sm tracking-[0.3em] ring-focus"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEnrolling(false);
                      setVerifyCode("");
                      setMfaErr("");
                    }}
                    className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={
                      mfaBusy || verifyCode.replace(/\D/g, "").length < 6
                    }
                    className="h-8 px-4 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    {mfaBusy ? "กำลังยืนยัน..." : "ยืนยันและเปิดใช้งาน"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
