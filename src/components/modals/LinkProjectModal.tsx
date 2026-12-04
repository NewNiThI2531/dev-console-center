"use client";

import { useEffect, useState, type FormEvent } from "react";
import type {
  DiscoveredCatalog,
  Project,
  ProjectLink,
  UpsertLinkRequest,
} from "@/types/console";

interface LinkProjectModalProps {
  open: boolean;
  initialProject?: Project | null;
  catalog: DiscoveredCatalog;
  links: ProjectLink[];
  onClose: () => void;
  onSave: (payload: UpsertLinkRequest) => Promise<void>;
  onDelete: (linkId: string) => Promise<void>;
}

export function LinkProjectModal({
  open,
  initialProject,
  catalog,
  links,
  onClose,
  onSave,
  onDelete,
}: LinkProjectModalProps) {
  const [linkId, setLinkId] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [vercelProjectId, setVercelProjectId] = useState("");
  const [githubRepo, setGithubRepo] = useState("");
  const [neonProjectId, setNeonProjectId] = useState("");
  const [customDomain, setCustomDomain] = useState("");
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (initialProject) {
      setLinkId(initialProject.link_id || "");
      setDisplayName(initialProject.name || "");
      setVercelProjectId(initialProject.vercel?.project_id || "");
      setGithubRepo(initialProject.github?.full_name || "");
      setNeonProjectId(initialProject.neon?.project_id || "");
      setCustomDomain(initialProject.domain || "");
      setPinned(Boolean(initialProject.pinned));
    } else {
      setLinkId("");
      setDisplayName("");
      setVercelProjectId("");
      setGithubRepo("");
      setNeonProjectId("");
      setCustomDomain("");
      setPinned(false);
    }
  }, [open, initialProject]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (
      !displayName.trim() &&
      !vercelProjectId &&
      !githubRepo &&
      !neonProjectId
    ) {
      setError("กรุณาเลือกอย่างน้อย 1 แพลตฟอร์ม หรือระบุชื่อโปรเจกต์");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await onSave({
        id: linkId || undefined,
        display_name: displayName.trim(),
        vercel_project_id: vercelProjectId,
        github_repo_full_name: githubRepo,
        neon_project_id: neonProjectId,
        custom_domain: customDomain.trim(),
        pinned,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกการเชื่อมโยงไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg panel-frame rounded-[4px] overflow-hidden shadow-xl max-h-[90vh] flex flex-col">
        <div className="px-4 py-3 panel-header flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">
              {initialProject ? `แก้ไขการผูกบริการ · ${initialProject.name}` : "เพิ่ม / ผูกโปรเจกต์"}
            </span>
            <span className="px-1.5 py-0.5 rounded-[2px] tag-muted font-mono text-xs">
              project_links
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-[2px] surface-hover text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            aria-label="ปิด"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-4 space-y-3.5 text-xs overflow-y-auto"
        >
          {error && (
            <div className="alert-strip rounded-[3px] px-3 py-2 text-[var(--error)] font-mono">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block font-mono text-[var(--muted-foreground)]">
                ชื่อแสดงผล (Display Name)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="เช่น KhaoHom Shop"
                className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] placeholder:text-[var(--placeholder)] ring-focus"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-mono text-[var(--muted-foreground)]">
                Custom Domain (Optional)
              </label>
              <input
                type="text"
                value={customDomain}
                onChange={(e) => setCustomDomain(e.target.value)}
                placeholder="app.example.com"
                className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono placeholder:text-[var(--placeholder)] ring-focus"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[var(--muted-foreground)]">
              Vercel Project
            </label>
            <select
              value={vercelProjectId}
              onChange={(e) => setVercelProjectId(e.target.value)}
              className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus"
            >
              <option value="">— ไม่ผูก Vercel —</option>
              {catalog.vercel_projects.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                  {opt.meta ? ` (${opt.meta})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[var(--muted-foreground)]">
              GitHub Repository
            </label>
            <select
              value={githubRepo}
              onChange={(e) => setGithubRepo(e.target.value)}
              className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus"
            >
              <option value="">— ไม่ผูก GitHub —</option>
              {catalog.github_repos.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                  {opt.meta ? ` [${opt.meta}]` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[var(--muted-foreground)]">
              Neon Postgres Database
            </label>
            <select
              value={neonProjectId}
              onChange={(e) => setNeonProjectId(e.target.value)}
              className="w-full h-8 px-2.5 rounded-[2px] bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] font-mono ring-focus"
            >
              <option value="">— ไม่ผูก Neon DB —</option>
              {catalog.neon_projects.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                  {opt.meta ? ` (${opt.meta})` : ""}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
              className="accent-[var(--warning)]"
            />
            <span>ปักหมุดไว้ใน ★ ปักหมุดด่วน</span>
          </label>

          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-[3px] surface-paper font-semibold hover:opacity-90 cursor-pointer disabled:opacity-60"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกการเชื่อมโยง"}
            </button>
          </div>

          {/* Saved Custom Links */}
          {links.length > 0 && (
            <div className="pt-3 border-t border-[var(--border)] space-y-2">
              <div className="font-mono text-[var(--muted-foreground)] uppercase">
                Custom Links ที่บันทึกไว้ ({links.length})
              </div>
              <div className="border border-[var(--border)] rounded-[3px] divide-y divide-[var(--border)]">
                {links.map((l) => (
                  <div
                    key={l.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 font-mono"
                  >
                    <div className="min-w-0">
                      <div className="font-sans font-medium truncate">
                        {l.display_name || l.vercel_project_id || l.github_repo_full_name}
                      </div>
                      <div className="text-[var(--muted-foreground)] truncate">
                        {[l.vercel_project_id, l.github_repo_full_name, l.neon_project_id]
                          .filter(Boolean)
                          .join(" ↔ ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(l.id)}
                      className="px-2 py-0.5 rounded-[2px] tag-error cursor-pointer shrink-0"
                    >
                      ลบ
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
