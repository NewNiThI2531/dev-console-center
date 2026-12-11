"use client";

import type {
  Project,
  ProviderHealthMap,
  ProviderState,
  ProviderStatus,
  UserProfileDTO,
  ViewTab,
} from "@/types/console";
import { SYNC_SCHEDULE_DESCRIPTION } from "@/lib/sync-schedule";
import { BrandLogo } from "@/components/shell/BrandLogo";

interface SidebarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  projects: Project[];
  githubCount: number;
  neonCount: number;
  cloudinaryCount?: number;
  providerHealth: ProviderHealthMap;
  demoMode: boolean;
  syncTimeLabel: string;
  syncCadence?: "30m" | "1h";
  currentUser: UserProfileDTO;
  onLogout: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

function providerDotClass(state: ProviderState, okColor: string): string {
  if (state === "degraded") return "bg-[var(--error)]";
  if (state === "unconfigured") return "bg-[var(--muted-foreground)] opacity-45";
  return okColor;
}

function providerStatusText(state: ProviderState): {
  label: string;
  className: string;
} {
  switch (state) {
    case "ok":
      return { label: "Active", className: "text-[var(--success)]" };
    case "demo":
      return { label: "Demo", className: "text-[var(--warning)]" };
    case "degraded":
      return { label: "Error", className: "text-[var(--error)]" };
    default:
      return { label: "Unset", className: "text-[var(--muted-foreground)]" };
  }
}

function formatTokenExpiry(raw?: string | null): {
  text: string;
  className: string;
  title: string;
} {
  if (!raw) {
    return {
      text: "—",
      className: "text-[var(--muted-foreground)] opacity-75",
      title: "ไม่ทราบวันหมดอายุ",
    };
  }
  if (raw === "never") {
    return {
      text: "No Expiry",
      className: "text-[var(--muted-foreground)]",
      title: "Token ไม่มีวันหมดอายุ",
    };
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    return {
      text: raw,
      className: "text-[var(--muted-foreground)]",
      title: raw,
    };
  }
  const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const dd = String(bkk.getUTCDate()).padStart(2, "0");
  const mm = String(bkk.getUTCMonth() + 1).padStart(2, "0");
  const yy = String(bkk.getUTCFullYear()).slice(-2);
  const daysLeft = Math.ceil((d.getTime() - Date.now()) / (24 * 60 * 60 * 1000));

  let className = "text-[var(--muted-foreground)]";
  if (daysLeft <= 0) {
    className = "text-[var(--error)]";
  } else if (daysLeft <= 14) {
    className = "text-[var(--warning)]";
  }

  return {
    text: `${dd}.${mm}.${yy}`,
    className,
    title:
      daysLeft <= 0
        ? `หมดอายุแล้ว (${dd}.${mm}.${bkk.getUTCFullYear()})`
        : `หมดอายุ ${dd}.${mm}.${bkk.getUTCFullYear()} (เหลือ ${daysLeft} วัน)`,
  };
}

export function Sidebar({
  activeTab,
  onSelectTab,
  projects,
  githubCount,
  neonCount,
  cloudinaryCount = 0,
  providerHealth,
  demoMode,
  syncTimeLabel,
  syncCadence = "30m",
  currentUser,
  onLogout,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const actorLogin = currentUser.username;
  const pinnedProjects = projects.filter((p) => p.pinned);

  const handleSelect = (tab: ViewTab) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  const navItemClass = (tab: ViewTab) =>
    activeTab === tab
      ? "w-full min-h-[38px] lg:min-h-[30px] flex items-center justify-between px-2.5 py-1.5 rounded-[3px] text-xs font-semibold text-left cursor-pointer surface-active text-[var(--foreground)] border-l-2 border-[var(--link)] transition-colors"
      : "w-full min-h-[38px] lg:min-h-[30px] flex items-center justify-between px-2.5 py-1.5 rounded-[3px] text-xs font-medium text-left cursor-pointer text-[var(--muted-foreground)] hover:text-[var(--foreground)] surface-hover border-l-2 border-transparent transition-colors";

  const sidebarBody = (
    <>
      {/* Workspace Header */}
      <div className="h-12 px-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo />
          <span className="font-mono text-xs font-semibold tracking-tight truncate">
            Console Center
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`px-1.5 py-0.5 rounded-[2px] font-mono text-xs ${
              demoMode ? "tag-warning" : "tag-web"
            }`}
            title={demoMode ? "Running in DEMO_MODE" : "Live upstream APIs"}
          >
            {demoMode ? "DEMO" : "LIVE"}
          </span>
          {mobileOpen && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="ปิดเมนู"
              className="lg:hidden w-8 h-8 rounded-[2px] surface-hover flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 p-2.5 space-y-3 overflow-y-auto no-scrollbar">
        <div className="space-y-0.5">
          <div className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
            Views
          </div>

          <button
            type="button"
            onClick={() => handleSelect("home")}
            className={navItemClass("home")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="3" y="3" width="18" height="7" />
                <rect x="3" y="14" width="18" height="7" />
              </svg>
              <span>Overview</span>
            </span>
            <span className="text-xs font-mono opacity-75">Map+List</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("mindmap")}
            className={navItemClass("mindmap")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0"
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
              <span>Mind Map</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("dashboard")}
            className={navItemClass("dashboard")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0"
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
              <span>Dashboard</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("list")}
            className={navItemClass("list")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0"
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
              <span>Projects List</span>
            </span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {projects.length}
            </span>
          </button>
        </div>

        <div className="border-t border-[var(--border)] pt-3 space-y-0.5">
          <div className="px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
            Platforms
          </div>

          <button
            type="button"
            onClick={() => handleSelect("vercel")}
            className={navItemClass("vercel")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0 text-[var(--foreground)]"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 4L21 19H3L12 4z" />
              </svg>
              <span>Vercel</span>
            </span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {projects.filter((p) => p.vercel).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("github")}
            className={navItemClass("github")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0 text-[var(--chart-4)]"
                viewBox="0 0 24 24"
                fill="currentColor"
              >
                <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.72-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
              </svg>
              <span>GitHub</span>
            </span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {githubCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("neon")}
            className={navItemClass("neon")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0 text-[var(--success)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <ellipse cx="12" cy="5" rx="8" ry="3" />
                <path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" />
                <path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3" />
              </svg>
              <span>Neon DB</span>
            </span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {neonCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect("cloudinary")}
            className={navItemClass("cloudinary")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0 text-[var(--link)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
              </svg>
              <span>Cloudinary</span>
            </span>
            <span className="text-xs font-mono tabular-nums opacity-75">
              {cloudinaryCount}
            </span>
          </button>
        </div>

        {/* Account & Admin Management */}
        <div className="border-t border-[var(--border)] pt-3 space-y-0.5">
          <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-[var(--muted-foreground)]">
            User &amp; Systems Management
          </div>

          <button
            type="button"
            onClick={() => handleSelect("profile")}
            className={navItemClass("profile")}
          >
            <span className="flex items-center gap-2">
              <svg
                className="w-3.5 h-3.5 shrink-0 text-[var(--link)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>โปรไฟล์ / MFA</span>
            </span>
            <span
              className={`text-[10px] font-mono px-1 rounded-[2px] ${
                currentUser.totp_enabled ? "tag-neon" : "tag-muted"
              }`}
            >
              {currentUser.totp_enabled ? "MFA" : "PW"}
            </span>
          </button>

          {currentUser.role === "admin" && (
            <button
              type="button"
              onClick={() => handleSelect("admin")}
              className={navItemClass("admin")}
            >
              <span className="flex items-center gap-2">
                <svg
                  className="w-3.5 h-3.5 shrink-0 text-[var(--warning)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span>Admin &amp; Users</span>
              </span>
              <span className="text-[10px] font-mono px-1 rounded-[2px] tag-error">
                ADM
              </span>
            </button>
          )}
        </div>

        {/* Crisp Light-Paper Favorite Quick-Launch Card */}
        <div className="pt-2">
          <div className="surface-paper rounded-[3px] p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-semibold uppercase tracking-wider">
                ★ Favorite
              </span>
            </div>
            <div className="space-y-0.5">
              {pinnedProjects.length > 0 ? (
                pinnedProjects.map((p) =>
                  p.domain ? (
                    <a
                      key={p.id}
                      href={`https://${p.domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between px-2 py-1.5 lg:py-1 rounded-[2px] text-xs font-medium surface-paper-hover transition-colors"
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="font-mono text-xs tabular-nums surface-paper-muted shrink-0">
                        {p.latency_ms > 0 ? `${p.latency_ms}ms` : "live"} ↗
                      </span>
                    </a>
                  ) : (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-2 py-1 rounded-[2px] text-xs font-medium"
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="font-mono text-xs surface-paper-muted shrink-0">
                        no domain
                      </span>
                    </div>
                  )
                )
              ) : (
                <div className="px-2 py-1 text-xs surface-paper-muted">
                  กด ★ เพื่อเพิ่มใน Favorite
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Platform API Health Footer */}
      <div className="p-3 border-t border-[var(--border)] text-xs font-mono text-[var(--muted-foreground)] space-y-2 safe-bottom">
        <div className="space-y-1.5">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
            APIs Status
          </div>
          {(
            [
              {
                name: "GitHub",
                info: providerHealth.github,
                okColor: "bg-[var(--chart-4)]",
              },
              {
                name: "Vercel",
                info: providerHealth.vercel,
                okColor: "bg-[var(--foreground)]",
              },
              {
                name: "Neon DB",
                info: providerHealth.neon,
                okColor: "bg-[var(--success)]",
              },
              ...(providerHealth.cloudinary
                ? [
                    {
                      name: "Cloudinary",
                      info: providerHealth.cloudinary,
                      okColor: "bg-[var(--link)]",
                    },
                  ]
                : []),
            ] as Array<{ name: string; info: ProviderStatus; okColor: string }>
          ).map(({ name, info, okColor }) => {
            const st = providerStatusText(info.status);
            const exp = formatTokenExpiry(info.token_expires_at);
            return (
              <div
                key={name}
                className="space-y-0.5"
                title={`${name}: ${st.label}${info.message ? ` (${info.message})` : ""}`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--foreground)]">
                    <span
                      className={`w-1.5 h-1.5 rounded-[1px] shrink-0 ${providerDotClass(
                        info.status,
                        okColor
                      )}`}
                    />
                    {name}
                  </span>
                  <span className={`font-medium ${st.className}`}>
                    {st.label}
                  </span>
                </div>
                <div
                  className="flex items-center justify-between pl-3 text-[10px]"
                  title={exp.title}
                >
                  <span className="text-[var(--muted-foreground)] opacity-80">
                    Expire Token
                  </span>
                  <span
                    suppressHydrationWarning
                    className={`tabular-nums ${exp.className}`}
                  >
                    {exp.text}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <div
          className="pt-1.5 border-t border-[var(--border)] flex items-center justify-between gap-2"
          title={SYNC_SCHEDULE_DESCRIPTION}
        >
          <span className="inline-flex items-center gap-1.5">
            <span>Sync</span>
            <span
              suppressHydrationWarning
              className="px-1 rounded-[2px] border border-[var(--border)] text-[10px] text-[var(--muted-foreground)]"
            >
              Auto {syncCadence}
            </span>
          </span>
          <span
            suppressHydrationWarning
            className="text-[var(--foreground)] tabular-nums"
          >
            {syncTimeLabel}
          </span>
        </div>
        <div className="pt-1.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="truncate opacity-85">{actorLogin}</span>
            <span
              className={`px-1 rounded-[2px] text-[10px] shrink-0 ${
                currentUser.role === "admin"
                  ? "tag-error"
                  : currentUser.role === "operator"
                    ? "tag-warning"
                    : "tag-web"
              }`}
            >
              {currentUser.role.toUpperCase()}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              onLogout();
            }}
            className="text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer shrink-0 py-1 px-1.5"
          >
            Sign Out
          </button>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Persistent Sidebar on Desktop & iPad Landscape (lg: 1024px+) */}
      <aside className="hidden lg:flex lg:flex-col w-60 shrink-0 bg-[var(--sidebar)] border-r border-[var(--border)] select-none sticky top-0 h-screen">
        {sidebarBody}
      </aside>

      {/* Slide-over Sidebar Drawer on iPhone & iPad Portrait (< lg) */}
      {mobileOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile?.();
          }}
          className="fixed inset-0 z-50 lg:hidden bg-black/60 flex justify-start"
        >
          <aside className="w-[280px] max-w-[85vw] h-full bg-[var(--sidebar)] border-r border-[var(--border)] flex flex-col select-none safe-top shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      )}
    </>
  );
}
