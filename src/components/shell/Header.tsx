"use client";

import type { UserProfileDTO, ViewTab } from "@/types/console";
import { BrandLogo } from "@/components/shell/BrandLogo";
import { GlassStackLoader } from "@/components/ui/GlassStackLoader";

interface HeaderProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  projectCount: number;
  unlinkedCount: number;
  syncing: boolean;
  onSync: () => void;
  onOpenLinkModal: () => void;
  onOpenMobileMenu: () => void;
  currentUser: UserProfileDTO;
}

const VIEW_TITLES: Record<ViewTab, string> = {
  home: "Overview",
  mindmap: "Mind Map / Tree",
  dashboard: "Dashboard",
  list: "Projects List",
  vercel: "Vercel Deployments",
  github: "GitHub Repositories",
  neon: "Neon Databases",
  cloudinary: "Cloudinary Media",
  profile: "Profile & Security (MFA)",
  admin: "User & Systems Management",
};

export function Header({
  activeTab,
  onSelectTab,
  projectCount,
  unlinkedCount,
  syncing,
  onSync,
  onOpenLinkModal,
  onOpenMobileMenu,
  currentUser,
}: HeaderProps) {
  const canOperate =
    currentUser.role === "admin" || currentUser.role === "operator";

  const tabletAndMobileStrip: Array<{ id: ViewTab; label: string }> = [
    { id: "home", label: "Overview" },
    { id: "mindmap", label: "Mind Map" },
    { id: "dashboard", label: "Dashboard" },
    { id: "list", label: "Projects" },
    { id: "vercel", label: "Vercel" },
    { id: "github", label: "GitHub" },
    { id: "neon", label: "Neon" },
    { id: "cloudinary", label: "Cloudinary" },
    { id: "profile", label: "Profile" },
    ...(currentUser.role === "admin"
      ? [{ id: "admin" as const, label: "Admin" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-20 bg-[var(--background)]/95 backdrop-blur-md border-b border-[var(--border)] safe-top">
      <div className="h-12 px-3 sm:px-5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {/* Menu button for iPhone & iPad Portrait (< lg) */}
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="เปิดเมนูนำทาง"
            className="lg:hidden w-9 h-9 -ml-1 rounded-[3px] surface-hover flex items-center justify-center text-[var(--foreground)] cursor-pointer shrink-0"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <BrandLogo className="lg:hidden" />
          <h1 className="text-sm font-semibold truncate">
            {VIEW_TITLES[activeTab]}
          </h1>
          {activeTab !== "profile" && activeTab !== "admin" && (
            <span className="hidden sm:inline text-xs font-mono text-[var(--muted-foreground)] truncate tabular-nums">
              · {projectCount} โปรเจกต์ · {unlinkedCount} unlinked
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onSync}
            disabled={syncing}
            className="h-8 sm:h-7 px-2.5 rounded-[3px] text-xs font-medium bg-[var(--card)] border border-[var(--border)] surface-hover inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
          >
            {syncing ? (
              <GlassStackLoader size={18} withFrame={false} />
            ) : (
              <svg
                className="w-3.5 h-3.5 text-[var(--link)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
              </svg>
            )}
            <span className="hidden xs:inline sm:inline">Sync</span>
          </button>

          {canOperate ? (
            <button
              type="button"
              onClick={onOpenLinkModal}
              className="h-8 sm:h-7 px-2.5 sm:px-3 rounded-[3px] text-xs font-semibold surface-paper hover:opacity-90 inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="sm:hidden">+ ผูก</span>
              <span className="hidden sm:inline">+ เพิ่มโปรเจกต์</span>
            </button>
          ) : (
            <span className="h-7 px-2 rounded-[2px] tag-web font-mono text-xs inline-flex items-center">
              Monitor
            </span>
          )}
        </div>
      </div>

      {/* Horizontal Nav Strip on iPad Portrait (md to lg) + Platform quick strip on iPhone */}
      <div className="flex lg:hidden items-center border-t border-[var(--border)] overflow-x-auto no-scrollbar px-2">
        {tabletAndMobileStrip.map((t) => {
          const isCurrent = t.id === activeTab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={
                isCurrent
                  ? "shrink-0 px-3 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 border-[var(--link)] text-[var(--foreground)] cursor-pointer"
                  : "shrink-0 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 border-transparent text-[var(--muted-foreground)] cursor-pointer"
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
