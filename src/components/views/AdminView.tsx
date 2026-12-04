"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AuditLogDTO, UserProfileDTO, UserRole } from "@/types/console";
import {
  createAdminUser,
  deleteAdminUser,
  fetchAdminUsers,
  fetchAuditLogs,
  resetUserMfa,
  updateAdminUser,
} from "@/lib/api-client";

interface AdminViewProps {
  currentUser: UserProfileDTO;
  onCurrentUserUpdated: (user: UserProfileDTO) => void;
  onGoToProfile: () => void;
  onToast: (msg: string) => void;
}

type AdminSubTab = "users" | "admin-account" | "audit";

const ROLE_LABELS: Record<UserRole, { label: string; tag: string; desc: string }> = {
  admin: {
    label: "Admin",
    tag: "tag-error",
    desc: "สิทธิ์เต็ม + จัดการผู้ใช้ + Export Excel",
  },
  operator: {
    label: "Operator",
    tag: "tag-warning",
    desc: "Monitor + สั่ง Stop/Run/Redeploy/แก้ไขโปรเจกต์",
  },
  viewer: {
    label: "Monitor Only",
    tag: "tag-web",
    desc: "ดูสถานะและลิงก์อย่างเดียว (ห้ามแก้ไข/สั่งงาน)",
  },
};

export function AdminView({
  currentUser,
  onCurrentUserUpdated,
  onGoToProfile,
  onToast,
}: AdminViewProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>("users");
  const [users, setUsers] = useState<UserProfileDTO[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDTO[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [search, setSearch] = useState("");

  // Add / Edit User Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfileDTO | null>(null);
  const [fUsername, setFUsername] = useState("");
  const [fDisplayName, setFDisplayName] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fRole, setFRole] = useState<UserRole>("viewer");
  const [fPassword, setFPassword] = useState("");
  const [fActive, setFActive] = useState(true);
  const [fSaving, setFSaving] = useState(false);
  const [fErr, setFErr] = useState("");

  // Admin self-account edit state (keep synced when currentUser updates)
  const [admUsername, setAdmUsername] = useState(currentUser.username);
  const [admDisplayName, setAdmDisplayName] = useState(currentUser.display_name);
  const [admEmail, setAdmEmail] = useState(currentUser.email);
  const [admPassword, setAdmPassword] = useState("");
  const [admSaving, setAdmSaving] = useState(false);

  useEffect(() => {
    setAdmUsername(currentUser.username);
    setAdmDisplayName(currentUser.display_name);
    setAdmEmail(currentUser.email);
  }, [currentUser.username, currentUser.display_name, currentUser.email]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminUsers();
      setUsers(res.users);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ไม่สามารถโหลดรายชื่อผู้ใช้ได้"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await fetchAuditLogs(150);
      setAuditLogs(res.logs);
    } catch {
      // ignore
    } finally {
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (subTab === "audit") {
      loadAudit();
    }
  }, [subTab, loadAudit]);

  function openCreateModal() {
    setEditingUser(null);
    setFUsername("");
    setFDisplayName("");
    setFEmail("");
    setFRole("viewer");
    setFPassword("");
    setFActive(true);
    setFErr("");
    setModalOpen(true);
  }

  function openEditModal(u: UserProfileDTO) {
    setEditingUser(u);
    setFUsername(u.username);
    setFDisplayName(u.display_name);
    setFEmail(u.email);
    setFRole(u.role);
    setFPassword("");
    setFActive(u.active);
    setFErr("");
    setModalOpen(true);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setFSaving(true);
    setFErr("");
    try {
      if (editingUser) {
        const res = await updateAdminUser(editingUser.id, {
          username: fUsername,
          display_name: fDisplayName,
          email: fEmail,
          role: fRole,
          active: fActive,
          newPassword: fPassword || undefined,
        });
        if (res.user.id === currentUser.id) {
          onCurrentUserUpdated(res.user);
        }
        onToast(`อัปเดตผู้ใช้ ${res.user.username} แล้ว`);
      } else {
        const res = await createAdminUser({
          username: fUsername,
          display_name: fDisplayName,
          email: fEmail,
          role: fRole,
          password: fPassword,
          active: fActive,
        });
        onToast(`เพิ่มผู้ใช้ ${res.user.username} (${ROLE_LABELS[res.user.role].label}) แล้ว`);
      }
      setModalOpen(false);
      await loadUsers();
    } catch (err) {
      setFErr(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setFSaving(false);
    }
  }

  async function handleResetMfa(u: UserProfileDTO) {
    if (
      !window.confirm(
        `ยืนยันการลบ MFA ของ @${u.username}? ผู้ใช้นี้จะกลับไปใช้ Username + Password ในการล็อกอิน`
      )
    ) {
      return;
    }
    try {
      const res = await resetUserMfa(u.id);
      if (res.user.id === currentUser.id) {
        onCurrentUserUpdated(res.user);
      }
      onToast(`ลบ MFA ของ @${u.username} แล้ว`);
      await loadUsers();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ลบ MFA ไม่สำเร็จ");
    }
  }

  async function handleDeleteUser(u: UserProfileDTO) {
    if (!window.confirm(`ยืนยันการลบบัญชี @${u.username}?`)) return;
    try {
      await deleteAdminUser(u.id);
      onToast(`ลบผู้ใช้ @${u.username} แล้ว`);
      await loadUsers();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "ลบผู้ใช้ไม่สำเร็จ");
    }
  }

  async function handleSaveAdminAccount(e: FormEvent) {
    e.preventDefault();
    setAdmSaving(true);
    try {
      const res = await updateAdminUser(currentUser.id, {
        username: admUsername,
        display_name: admDisplayName,
        email: admEmail,
        newPassword: admPassword || undefined,
      });
      onCurrentUserUpdated(res.user);
      setAdmPassword("");
      onToast("บันทึกข้อมูลผู้ดูแลระบบแล้ว");
      await loadUsers();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "บันทึกข้อมูลไม่สำเร็จ");
    } finally {
      setAdmSaving(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${u.username} ${u.display_name} ${u.email} ${u.role}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const adminCount = users.filter((u) => u.role === "admin").length;
  const operatorCount = users.filter((u) => u.role === "operator").length;
  const viewerCount = users.filter((u) => u.role === "viewer").length;
  const mfaCount = users.filter((u) => u.totp_enabled).length;

  return (
    <div className="space-y-4 text-xs">
      {/* Sub-tabs + Export Excel */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex border border-[var(--border)] rounded-[3px] overflow-hidden">
          <button
            type="button"
            onClick={() => setSubTab("users")}
            className={`px-3 py-1.5 font-medium cursor-pointer ${
              subTab === "users"
                ? "surface-paper font-semibold"
                : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
            }`}
          >
            จัดการผู้ใช้งาน ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("admin-account")}
            className={`px-3 py-1.5 border-l border-[var(--border)] font-medium cursor-pointer ${
              subTab === "admin-account"
                ? "surface-paper font-semibold"
                : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
            }`}
          >
            ตั้งค่าผู้ดูแลระบบ (Admin)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("audit")}
            className={`px-3 py-1.5 border-l border-[var(--border)] font-medium cursor-pointer ${
              subTab === "audit"
                ? "surface-paper font-semibold"
                : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
            }`}
          >
            ประวัติการใช้งาน (Audit)
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              window.location.href =
                subTab === "audit"
                  ? "/api/admin/audit/export"
                  : "/api/admin/users/export";
            }}
            className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--card)] surface-hover font-mono font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span className="text-[var(--success)]">↓</span>
            <span>
              {subTab === "audit"
                ? "Export Audit (.xlsx)"
                : "Export Users (.xlsx)"}
            </span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-8 px-3 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer"
          >
            + เพิ่มผู้ใช้งาน
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="panel-frame rounded-[3px] grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 divide-x divide-[var(--border)] font-mono">
        <div className="px-3.5 py-2 flex items-center justify-between">
          <span className="text-[var(--muted-foreground)]">Total Users</span>
          <span className="font-semibold tabular-nums">{users.length}</span>
        </div>
        <div className="px-3.5 py-2 flex items-center justify-between">
          <span className="text-[var(--muted-foreground)]">Admins</span>
          <span className="text-[var(--error)] font-semibold tabular-nums">
            {adminCount}
          </span>
        </div>
        <div className="px-3.5 py-2 flex items-center justify-between">
          <span className="text-[var(--muted-foreground)]">Operators</span>
          <span className="text-[var(--warning)] font-semibold tabular-nums">
            {operatorCount}
          </span>
        </div>
        <div className="px-3.5 py-2 flex items-center justify-between">
          <span className="text-[var(--muted-foreground)]">Monitor Only</span>
          <span className="text-[var(--link)] font-semibold tabular-nums">
            {viewerCount}
          </span>
        </div>
        <div className="px-3.5 py-2 flex items-center justify-between col-span-2 lg:col-span-1">
          <span className="text-[var(--muted-foreground)]">MFA Enrolled</span>
          <span className="text-[var(--success)] font-semibold tabular-nums">
            {mfaCount}/{users.length}
          </span>
        </div>
      </div>

      {error && (
        <div className="alert-strip rounded-[3px] px-3.5 py-2 font-mono text-[var(--error)]">
          {error}
        </div>
      )}

      {/* SUBTAB 1: Users Management */}
      {subTab === "users" && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหา username, ชื่อ, email..."
              className="w-full sm:max-w-xs h-8 px-2.5 rounded-[2px] bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--placeholder)] ring-focus"
            />
            <div className="flex items-center gap-1">
              {(["all", "admin", "operator", "viewer"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`h-8 px-2.5 rounded-[3px] border cursor-pointer ${
                    roleFilter === r
                      ? "surface-paper font-semibold"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
                  }`}
                >
                  {r === "all" ? "ทั้งหมด" : ROLE_LABELS[r].label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-frame rounded-[4px] overflow-hidden">
            {/* Stacked User Cards for iPhone (< md) */}
            <div className="md:hidden divide-y divide-[var(--border)]">
              {loading ? (
                <div className="py-8 text-center font-mono text-[var(--muted-foreground)]">
                  กำลังโหลดรายชื่อผู้ใช้...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-8 text-center text-[var(--muted-foreground)]">
                  ไม่พบผู้ใช้งาน
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const roleMeta = ROLE_LABELS[u.role];
                  return (
                    <div key={`mob-u-${u.id}`} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold truncate">
                              {u.display_name}
                            </span>
                            {u.id === currentUser.id && (
                              <span className="px-1 py-0.5 rounded-[2px] tag-muted font-mono text-[10px]">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[var(--muted-foreground)] truncate">
                            @{u.username}
                            {u.email ? ` · ${u.email}` : ""}
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] font-mono shrink-0 ${roleMeta.tag}`}
                        >
                          {roleMeta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                        <span
                          className={
                            u.active
                              ? "text-[var(--success)]"
                              : "text-[var(--error)]"
                          }
                        >
                          ● {u.active ? "Active" : "Disabled"}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] ${
                            u.totp_enabled ? "tag-neon" : "tag-muted"
                          }`}
                        >
                          {u.totp_enabled ? "MFA Active" : "Password Only"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 font-mono pt-0.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="h-8 px-3 rounded-[2px] border border-[var(--border)] bg-[var(--background)] cursor-pointer"
                        >
                          แก้ไข
                        </button>
                        {u.totp_enabled && (
                          <button
                            type="button"
                            onClick={() => handleResetMfa(u)}
                            className="h-8 px-3 rounded-[2px] tag-warning cursor-pointer"
                          >
                            ลบ MFA
                          </button>
                        )}
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u)}
                            className="h-8 px-3 rounded-[2px] tag-error cursor-pointer"
                          >
                            ลบ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Table for iPad & Desktop (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[var(--border)] panel-header font-mono text-[var(--muted-foreground)]">
                    <th className="py-2.5 px-3.5 font-normal">ผู้ใช้งาน</th>
                    <th className="py-2.5 px-3.5 font-normal">สิทธิ์ (Role)</th>
                    <th className="py-2.5 px-3.5 font-normal">สถานะ</th>
                    <th className="py-2.5 px-3.5 font-normal">MFA (TOTP)</th>
                    <th className="py-2.5 px-3.5 font-normal">เข้าใช้งานล่าสุด</th>
                    <th className="py-2.5 px-3.5 font-normal text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {loading ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center font-mono text-[var(--muted-foreground)]"
                      >
                        กำลังโหลดรายชื่อผู้ใช้...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center text-[var(--muted-foreground)]"
                      >
                        ไม่พบผู้ใช้งาน
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const roleMeta = ROLE_LABELS[u.role];
                      return (
                        <tr key={u.id} className="surface-hover">
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[var(--foreground)]">
                                {u.display_name}
                              </span>
                              {u.id === currentUser.id && (
                                <span className="px-1 py-0.5 rounded-[2px] tag-muted font-mono text-[10px]">
                                  YOU
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[var(--muted-foreground)]">
                              @{u.username}
                              {u.email ? ` · ${u.email}` : ""}
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5">
                            <span
                              className={`px-1.5 py-0.5 rounded-[2px] font-mono ${roleMeta.tag}`}
                            >
                              {roleMeta.label}
                            </span>
                            <div className="text-[var(--muted-foreground)] mt-0.5">
                              {roleMeta.desc}
                            </div>
                          </td>

                          <td className="py-2.5 px-3.5 font-mono whitespace-nowrap">
                            {u.active ? (
                              <span className="inline-flex items-center gap-1.5 text-[var(--success)]">
                                <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--success)]" />
                                Active
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-[var(--error)]">
                                <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--error)]" />
                                Disabled
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3.5 font-mono whitespace-nowrap">
                            {u.totp_enabled ? (
                              <span className="px-1.5 py-0.5 rounded-[2px] tag-neon">
                                MFA Active
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-[2px] tag-muted">
                                Password Only
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-3.5 font-mono tabular-nums text-[var(--muted-foreground)] whitespace-nowrap">
                            {u.last_login_at
                              ? new Date(u.last_login_at).toLocaleString("th-TH")
                              : "ยังไม่เคยเข้าใช้"}
                          </td>

                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap font-mono">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="px-2 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
                              >
                                แก้ไข
                              </button>
                              {u.totp_enabled && (
                                <button
                                  type="button"
                                  onClick={() => handleResetMfa(u)}
                                  className="px-2 py-1 rounded-[2px] tag-warning cursor-pointer"
                                  title="ลบ MFA เพื่อให้กลับไปใช้รหัสผ่าน"
                                >
                                  ลบ MFA
                                </button>
                              )}
                              {u.id !== currentUser.id && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="px-2 py-1 rounded-[2px] tag-error cursor-pointer"
                                >
                                  ลบ
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: Admin Account Settings */}
      {subTab === "admin-account" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 panel-frame rounded-[4px] overflow-hidden">
            <div className="h-10 px-4 panel-header flex items-center justify-between">
              <span className="font-semibold">แก้ไขข้อมูลบัญชีผู้ดูแลระบบ (Admin)</span>
              <span className="px-1.5 py-0.5 rounded-[2px] tag-error font-mono">
                ADMIN
              </span>
            </div>
            <form onSubmit={handleSaveAdminAccount} className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    Admin Username
                  </label>
                  <input
                    type="text"
                    value={admUsername}
                    onChange={(e) => setAdmUsername(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={admDisplayName}
                    onChange={(e) => setAdmDisplayName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] ring-focus"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  Email
                </label>
                <input
                  type="email"
                  value={admEmail}
                  onChange={(e) => setAdmEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  ตั้งรหัสผ่าน Admin ใหม่ (เว้นว่างหากไม่เปลี่ยน)
                </label>
                <input
                  type="password"
                  value={admPassword}
                  onChange={(e) => setAdmPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={admSaving}
                  className="h-8 px-4 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {admSaving ? "กำลังบันทึก..." : "บันทึกข้อมูล Admin"}
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 panel-frame rounded-[4px] overflow-hidden">
            <div className="h-10 px-4 panel-header flex items-center justify-between">
              <span className="font-semibold">สถานะ MFA ของ Admin</span>
              <span
                className={`px-1.5 py-0.5 rounded-[2px] font-mono ${
                  currentUser.totp_enabled ? "tag-neon" : "tag-muted"
                }`}
              >
                {currentUser.totp_enabled ? "MFA ACTIVE" : "PASSWORD ONLY"}
              </span>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-[var(--muted-foreground)]">
                {currentUser.totp_enabled
                  ? "บัญชี Admin เปิดใช้งาน TOTP Authenticator อยู่ สามารถลบ MFA เพื่อกลับไปล็อกอินด้วยรหัสผ่านอย่างเดียวได้ทันที"
                  : "บัญชี Admin ยังไม่ได้ลงทะเบียน MFA ปัจจุบันใช้ Username + Password"}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {currentUser.totp_enabled ? (
                  <button
                    type="button"
                    onClick={() => handleResetMfa(currentUser)}
                    className="h-8 px-3 rounded-[3px] tag-error font-medium cursor-pointer"
                  >
                    ลบ MFA ของ Admin (ใช้รหัสผ่านแทน)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="h-8 px-3 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer"
                  >
                    ไปลงทะเบียน MFA ในหน้าโปรไฟล์ →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: Audit Logs */}
      {subTab === "audit" && (
        <div className="panel-frame rounded-[4px] overflow-hidden">
          <div className="h-10 px-3.5 panel-header flex items-center justify-between">
            <span className="font-semibold">
              Security &amp; Operations Audit Trail ({auditLogs.length})
            </span>
            <button
              type="button"
              onClick={loadAudit}
              className="px-2 py-0.5 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover font-mono cursor-pointer"
            >
              รีเฟรช
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px] font-mono">
              <thead>
                <tr className="border-b border-[var(--border)] surface-subtle text-[var(--muted-foreground)]">
                  <th className="py-2 px-3.5 font-normal">เวลา</th>
                  <th className="py-2 px-3.5 font-normal">ผู้ใช้งาน</th>
                  <th className="py-2 px-3.5 font-normal">Action</th>
                  <th className="py-2 px-3.5 font-normal">Target</th>
                  <th className="py-2 px-3.5 font-normal">ผลลัพธ์</th>
                  <th className="py-2 px-3.5 font-normal">รายละเอียด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {auditLoading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[var(--muted-foreground)]"
                    >
                      กำลังโหลด Audit Logs...
                    </td>
                  </tr>
                ) : auditLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-[var(--muted-foreground)]"
                    >
                      ยังไม่มีประวัติการใช้งาน
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id} className="surface-hover">
                      <td className="py-2 px-3.5 tabular-nums text-[var(--muted-foreground)] whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString("th-TH")}
                      </td>
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span className="text-[var(--foreground)]">
                          @{log.actor_username}
                        </span>{" "}
                        <span className="text-[var(--muted-foreground)]">
                          ({log.actor_role})
                        </span>
                      </td>
                      <td className="py-2 px-3.5 whitespace-nowrap text-[var(--link)]">
                        {log.action}
                      </td>
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        {log.target || "—"}
                      </td>
                      <td className="py-2 px-3.5 whitespace-nowrap">
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] ${
                            log.status === "denied" || log.status === "error"
                              ? "tag-error"
                              : "tag-neon"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-2 px-3.5 text-[var(--muted-foreground)] font-sans">
                        {log.detail || "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {modalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md panel-frame rounded-[4px] overflow-hidden shadow-xl">
            <div className="px-4 py-3 panel-header flex items-center justify-between">
              <span className="font-semibold">
                {editingUser
                  ? `แก้ไขผู้ใช้ · @${editingUser.username}`
                  : "เพิ่มผู้ใช้งานใหม่"}
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-[2px] surface-hover text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-4 space-y-3">
              {fErr && (
                <div className="alert-strip rounded-[3px] px-3 py-2 font-mono text-[var(--error)]">
                  {fErr}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={fUsername}
                    onChange={(e) => setFUsername(e.target.value)}
                    placeholder="dev01"
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-mono text-[var(--muted-foreground)]">
                    ชื่อแสดงผล
                  </label>
                  <input
                    type="text"
                    value={fDisplayName}
                    onChange={(e) => setFDisplayName(e.target.value)}
                    placeholder="Somchai Ops"
                    className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] ring-focus"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={fEmail}
                  onChange={(e) => setFEmail(e.target.value)}
                  placeholder="user@company.com"
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  สิทธิ์การใช้งาน (Role)
                </label>
                <select
                  value={fRole}
                  onChange={(e) => setFRole(e.target.value as UserRole)}
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                >
                  <option value="viewer">
                    Monitor Only (ดูข้อมูล / Mind Map / Logs เฉยๆ)
                  </option>
                  <option value="operator">
                    Operator (Monitor + สั่ง Stop/Run/Redeploy/Pin/ผูกโปรเจกต์)
                  </option>
                  <option value="admin">
                    Admin (สิทธิ์เต็ม + จัดการผู้ใช้งาน + Export Excel)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block font-mono text-[var(--muted-foreground)]">
                  {editingUser
                    ? "ตั้งรหัสผ่านใหม่ (เว้นว่างหากไม่เปลี่ยน)"
                    : "รหัสผ่านเริ่มต้น (อย่างน้อย 6 ตัวอักษร)"}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={fPassword}
                  onChange={(e) => setFPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] font-mono ring-focus"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={fActive}
                  onChange={(e) => setFActive(e.target.checked)}
                  className="accent-[var(--success)]"
                />
                <span>เปิดใช้งานบัญชีนี้ (Active)</span>
              </label>

              <div className="pt-2 border-t border-[var(--border)] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={fSaving}
                  className="h-8 px-4 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {fSaving
                    ? "กำลังบันทึก..."
                    : editingUser
                      ? "บันทึกการแก้ไข"
                      : "สร้างผู้ใช้งาน"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
