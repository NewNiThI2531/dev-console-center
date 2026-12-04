"use client";

import type { UserProfileDTO, ViewTab } from "@/types/console";

interface HeaderProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  projectCount: number;
  unlinkedCount: number;
  syncing: boolean;
  onSync: () => void;
  onOpenLinkModal: () => void;
  currentUser: UserProfileDTO;
}

const VIEW_TITLES: Record<ViewTab, string> = {
  home: "ภาพรวม",
  mindmap: "Mind Map / Tree",
  dashboard: "Dashboard",
  list: "รายการโปรเจกต์",
  vercel: "Vercel Deployments",
  github: "GitHub Repositories",
  neon: "Neon Databases",
  profile: "โปรไฟล์ & ความปลอดภัย (MFA)",
  admin: "จัดการผู้ดูแลระบบ & ผู้ใช้งาน",
};

export function Header({
  activeTab,
  onSelectTab,
  projectCount,
  unlinkedCount,
  syncing,
  onSync,
  onOpenLinkModal,
  currentUser,
}: HeaderProps) {
  const canOperate =
    currentUser.role === "admin" || currentUser.role === "operator";
  const mobileTabs: Array<{ id: ViewTab; label: string }> = [
    { id: "home", label: "ภาพรวม" },
    { id: "mindmap", label: "Mind Map" },
    { id: "dashboard", label: "Dashboard" },
    { id: "list", label: "รายการ" },
    { id: "vercel", label: "Vercel" },
    { id: "github", label: "GitHub" },
    { id: "neon", label: "Neon" },
    { id: "profile", label: "โปรไฟล์/MFA" },
    ...(currentUser.role === "admin"
      ? [{ id: "admin" as const, label: "Admin" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-20 bg-[var(--background)] border-b border-[var(--border)]">
      <div className="h-12 px-4 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="md:hidden w-5 h-5 rounded-[2px] surface-paper flex items-center justify-center font-mono text-xs font-bold shrink-0">
            C
          </span>
          <h1 className="text-sm font-semibold truncate">
            {VIEW_TITLES[activeTab]}
          </h1>
          {activeTab !== "profile" && activeTab !== "admin" && (
            <span className="hidden sm:inline text-xs font-mono text-[var(--muted-foreground)] truncate tabular-nums">
              · {projectCount} โปรเจกต์ · {unlinkedCount} unlinked
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="h-7 px-2.5 rounded-[3px] text-xs font-medium bg-[var(--card)] border border-[var(--border)] surface-hover inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
          >
            <svg
              className={`w-3.5 h-3.5 text-[var(--link)] ${
                syncing ? "animate-spin-fast" : ""
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>Sync</span>
          </button>

          {canOperate ? (
            <button
              type="button"
              onClick={onOpenLinkModal}
              className="h-7 px-3 rounded-[3px] text-xs font-semibold surface-paper hover:opacity-90 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>+ เพิ่มโปรเจกต์</span>
            </button>
          ) : (
            <span className="h-7 px-2.5 rounded-[2px] tag-web font-mono text-xs inline-flex items-center">
              Monitor Only
            </span>
          )}
        </div>
      </div>

      {/* Mobile Horizontal Nav Strip */}
      <div className="flex md:hidden items-center border-t border-[var(--border)] overflow-x-auto no-scrollbar px-2">
        {mobileTabs.map((t) => {
          const isCurrent = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={
                isCurrent
                  ? "shrink-0 px-3 py-2 text-xs font-semibold whitespace-nowrap border-b-2 border-[var(--link)] text-[var(--foreground)] cursor-pointer"
                  : "shrink-0 px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 border-transparent text-[var(--muted-foreground)] cursor-pointer"
              }
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </header>
  );
}
