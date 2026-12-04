"use client";

import type { UserProfileDTO, ViewTab } from "@/types/console";

interface MobileBottomNavProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  onOpenMenu: () => void;
  currentUser: UserProfileDTO;
}

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenMenu,
  currentUser,
}: MobileBottomNavProps) {
  const itemCls = (active: boolean) =>
    `flex-1 min-h-[48px] pt-1.5 pb-1 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors ${
      active ? "text-[var(--link)]" : "text-[var(--muted-foreground)]"
    }`;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 mobile-dock safe-bottom safe-x"
    >
      <div className="flex items-stretch justify-around">
        <button
          type="button"
          onClick={() => onSelectTab("home")}
          className={itemCls(activeTab === "home")}
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="3" y="3" width="18" height="7" />
            <rect x="3" y="14" width="18" height="7" />
          </svg>
          <span>ภาพรวม</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("mindmap")}
          className={itemCls(activeTab === "mindmap")}
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <rect x="2" y="9" width="5" height="6" />
            <rect x="17" y="3" width="5" height="5" />
            <rect x="17" y="10" width="5" height="5" />
            <rect x="17" y="17" width="5" height="5" />
            <path d="M7 12h5V5.5h5M12 12h5M12 12v7.5h5" />
          </svg>
          <span>Map</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("dashboard")}
          className={itemCls(activeTab === "dashboard")}
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 3v18h18" />
            <rect x="7" y="10" width="3" height="7" />
            <rect x="12" y="6" width="3" height="11" />
            <rect x="17" y="13" width="3" height="4" />
          </svg>
          <span>Ops</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab("list")}
          className={itemCls(activeTab === "list")}
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <rect x="3" y="5" width="2" height="2" />
            <rect x="3" y="11" width="2" height="2" />
            <rect x="3" y="17" width="2" height="2" />
          </svg>
          <span>รายการ</span>
        </button>

        <button
          type="button"
          onClick={() =>
            currentUser.role === "admin"
              ? onSelectTab("admin")
              : onOpenMenu()
          }
          className={itemCls(
            activeTab === "admin" || activeTab === "profile"
          )}
        >
          <svg
            className="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span>{currentUser.role === "admin" ? "Admin" : "โปรไฟล์"}</span>
        </button>
      </div>
    </nav>
  );
}
