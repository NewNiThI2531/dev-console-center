"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  MindmapMode,
  MindmapSurface,
  Project,
  SnapshotResponse,
  SortKey,
  UpsertLinkRequest,
  UserProfileDTO,
  ViewTab,
} from "@/types/console";
import {
  deleteProjectLink,
  fetchSnapshot,
  logoutSession,
  runProjectAction,
  syncConsole,
  toggleProjectPin,
  upsertProjectLink,
} from "@/lib/api-client";
import {
  getNextSyncDelayMs,
  getSyncCadenceLabel,
  getSyncIntervalMs,
} from "@/lib/sync-schedule";
import { Sidebar } from "@/components/shell/Sidebar";
import { Header } from "@/components/shell/Header";
import { MobileBottomNav } from "@/components/shell/MobileBottomNav";
import { TelemetryRibbon } from "@/components/shell/TelemetryRibbon";
import { IncidentStrip } from "@/components/shell/IncidentStrip";
import { Toolbar } from "@/components/shell/Toolbar";
import { HomeView } from "@/components/views/HomeView";
import { MindmapView } from "@/components/views/MindmapView";
import { DashboardView } from "@/components/views/DashboardView";
import { ListView } from "@/components/views/ListView";
import { VercelView } from "@/components/views/VercelView";
import { GitHubView } from "@/components/views/GitHubView";
import { NeonView } from "@/components/views/NeonView";
import { ProfileView } from "@/components/views/ProfileView";
import { AdminView } from "@/components/views/AdminView";
import { ProjectInspectorDrawer } from "@/components/drawer/ProjectInspectorDrawer";
import { LinkProjectModal } from "@/components/modals/LinkProjectModal";

interface DevConsoleAppProps {
  initialSnapshot: SnapshotResponse | null;
  initialError: string | null;
  initialUser: UserProfileDTO;
  mfaEnabled: boolean;
}

function initialExpandedSet(snapshot: SnapshotResponse | null): Set<string> {
  const next = new Set<string>(["cat-vercel"]);
  if (!snapshot) return next;
  for (const p of snapshot.projects) {
    if (p.status === "error" || p.status === "building") {
      next.add(p.id);
    }
  }
  return next;
}

function formatSyncTime(iso?: string): string {
  if (!iso) return "เมื่อสักครู่";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "เมื่อสักครู่";
  return d.toTimeString().slice(0, 8);
}

export function DevConsoleApp({
  initialSnapshot,
  initialError,
  initialUser,
  mfaEnabled,
}: DevConsoleAppProps) {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserProfileDTO>(initialUser);
  const [snapshot, setSnapshot] = useState<SnapshotResponse | null>(
    initialSnapshot
  );
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [activeTab, setActiveTab] = useState<ViewTab>("home");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("pinned");
  const [sortDir, setSortDir] = useState<1 | -1>(1);

  const [mindmapMode, setMindmapMode] = useState<MindmapMode>("project");
  const [mindmapSurface, setMindmapSurface] = useState<MindmapSurface>("dark");
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() =>
    initialExpandedSet(initialSnapshot)
  );
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);
  const [drawerProjectId, setDrawerProjectId] = useState<string | null>(null);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [syncCadence, setSyncCadence] = useState<"30m" | "1h">(() =>
    getSyncCadenceLabel()
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedAtMsRef = useRef<number>(
    initialSnapshot?.synced_at ? new Date(initialSnapshot.synced_at).getTime() : 0
  );
  const autoSyncingRef = useRef(false);
  const hasSnapshot = snapshot !== null;

  const canOperate =
    currentUser.role === "admin" || currentUser.role === "operator";
  const isAdmin = currentUser.role === "admin";

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2800);
  }, []);

  useEffect(() => {
    if (snapshot) return;
    let cancelled = false;
    setSyncing(true);
    fetchSnapshot(false)
      .then((data) => {
        if (cancelled) return;
        setSnapshot(data);
        setExpandedNodes(initialExpandedSet(data));
        setLoadError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลได้"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [snapshot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const searchEl = searchInputRef.current;
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      const inInput =
        activeTag === "input" ||
        activeTag === "textarea" ||
        activeTag === "select";

      if (e.key === "/" && !inInput && searchEl) {
        e.preventDefault();
        searchEl.focus();
      } else if (e.key === "Escape") {
        if (linkModalOpen) {
          setLinkModalOpen(false);
          return;
        }
        if (drawerProjectId) {
          setDrawerProjectId(null);
          return;
        }
        if (searchEl && document.activeElement === searchEl) {
          searchEl.blur();
          if (searchQuery) setSearchQuery("");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerProjectId, linkModalOpen, searchQuery]);

  useEffect(() => {
    if (snapshot?.synced_at) {
      const ts = new Date(snapshot.synced_at).getTime();
      if (!Number.isNaN(ts)) syncedAtMsRef.current = ts;
    }
  }, [snapshot?.synced_at]);

  // Scheduled auto-sync: every 30m during 06:00–22:00 ICT, every 1h during 22:00–06:00 ICT
  useEffect(() => {
    if (!hasSnapshot) return;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const runQuietSync = async () => {
      if (cancelled || autoSyncingRef.current) return;
      autoSyncingRef.current = true;
      setSyncing(true);
      try {
        const fresh = await syncConsole();
        if (cancelled) return;
        setSnapshot(fresh);
        setLoadError(null);
      } catch {
        // Keep current snapshot on transient background sync failure
      } finally {
        autoSyncingRef.current = false;
        if (!cancelled) {
          setSyncing(false);
          setSyncCadence(getSyncCadenceLabel());
        }
      }
    };

    const scheduleNext = () => {
      if (cancelled) return;
      setSyncCadence(getSyncCadenceLabel());
      const delay = getNextSyncDelayMs();
      timerId = setTimeout(async () => {
        if (!document.hidden) {
          await runQuietSync();
        }
        scheduleNext();
      }, delay);
    };

    const onVisibilityChange = () => {
      if (document.hidden || cancelled) return;
      setSyncCadence(getSyncCadenceLabel());
      const last = syncedAtMsRef.current;
      if (last > 0 && Date.now() - last >= getSyncIntervalMs()) {
        void runQuietSync();
      }
    };

    scheduleNext();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      if (timerId) clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [hasSnapshot]);

  const handleSelectTab = useCallback(
    (tab: ViewTab) => {
      if (tab === "admin" && !isAdmin) return;
      setActiveTab(tab);
      setActiveFilter("all");
    },
    [isAdmin]
  );

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const fresh = await syncConsole();
      setSnapshot(fresh);
      setLoadError(null);
      showToast(`อัปเดตแล้ว · avg ${fresh.telemetry.avg_latency_ms}ms`);
    } catch (err) {
      showToast(
        err instanceof Error ? `Sync ล้มเหลว: ${err.message}` : "Sync ล้มเหลว"
      );
    } finally {
      setSyncing(false);
    }
  }, [showToast]);

  const handleTogglePin = useCallback(
    async (projectId: string) => {
      if (!snapshot || !canOperate) return;
      const target = snapshot.projects.find((p) => p.id === projectId);
      if (!target) return;
      const nextPinned = !target.pinned;

      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              projects: prev.projects.map((p) =>
                p.id === projectId ? { ...p, pinned: nextPinned } : p
              ),
            }
          : prev
      );

      try {
        await toggleProjectPin(projectId, nextPinned);
        showToast(
          nextPinned ? `ปักหมุด ${target.name}` : `เลิกปักหมุด ${target.name}`
        );
      } catch (err) {
        setSnapshot((prev) =>
          prev
            ? {
                ...prev,
                projects: prev.projects.map((p) =>
                  p.id === projectId ? { ...p, pinned: target.pinned } : p
                ),
              }
            : prev
        );
        showToast(
          err instanceof Error ? err.message : "ไม่สามารถบันทึกการปักหมุดได้"
        );
      }
    },
    [snapshot, canOperate, showToast]
  );

  const handleProjectAction = useCallback(
    async (projectId: string, action: "stop" | "run" | "redeploy") => {
      try {
        const res = await runProjectAction(projectId, action);
        const fresh = await fetchSnapshot(true);
        setSnapshot(fresh);
        showToast(res.message);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "สั่งการไม่สำเร็จ");
      }
    },
    [showToast]
  );

  const handleSaveLink = useCallback(
    async (payload: UpsertLinkRequest) => {
      await upsertProjectLink(payload);
      const fresh = await fetchSnapshot(true);
      setSnapshot(fresh);
      showToast("บันทึกการผูกโปรเจกต์แล้ว");
    },
    [showToast]
  );

  const handleDeleteLink = useCallback(
    async (linkId: string) => {
      await deleteProjectLink(linkId);
      const fresh = await fetchSnapshot(true);
      setSnapshot(fresh);
      showToast("ลบการเชื่อมโยงแล้ว");
    },
    [showToast]
  );

  const handleLogout = useCallback(async () => {
    await logoutSession();
    router.replace("/login");
    router.refresh();
  }, [router]);

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((d) => (d === 1 ? -1 : 1));
      } else {
        setSortKey(key);
        setSortDir(1);
      }
    },
    [sortKey]
  );

  const handleToggleNode = useCallback((id: string) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => {
    if (!snapshot) return;
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (mindmapMode === "project") {
        snapshot.projects.forEach((p) => next.add(p.id));
        next.add("unlinked-group");
      } else {
        ["cat-web", "cat-vercel", "cat-github", "cat-neon"].forEach((id) =>
          next.add(id)
        );
      }
      return next;
    });
  }, [mindmapMode, snapshot]);

  const handleCollapseAll = useCallback(() => {
    setExpandedNodes(new Set());
  }, []);

  const filteredProjects = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();

    const filtered = snapshot.projects.filter((p) => {
      if (activeFilter === "issues" && p.status === "ready" && !p.has_drift)
        return false;
      if (activeFilter === "pinned" && !p.pinned) return false;
      if (activeFilter === "ready" && (p.status !== "ready" || p.has_drift))
        return false;
      if (activeFilter === "error" && p.status !== "error") return false;
      if (activeFilter === "drift" && !p.has_drift) return false;
      if (activeFilter === "preview" && !(p.vercel?.previews.length ?? 0))
        return false;

      if (q) {
        const hay = [
          p.name,
          p.domain,
          p.framework,
          p.github?.full_name || "",
          p.github?.head_sha || "",
          p.github?.commit_msg || "",
          p.vercel?.project || "",
          p.vercel?.deployed_sha || "",
          p.neon?.project || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rankStatus = (status: Project["status"]) =>
      status === "error" ? 0 : status === "building" ? 1 : 2;

    return [...filtered].sort((a, b) => {
      if (sortKey === "latency") return (a.latency_ms - b.latency_ms) * sortDir;
      if (sortKey === "updated")
        return (a.updated_mins - b.updated_mins) * sortDir;
      if (sortKey === "status") {
        return (rankStatus(a.status) - rankStatus(b.status)) * sortDir;
      }
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (rankStatus(a.status) !== rankStatus(b.status)) {
        return rankStatus(a.status) - rankStatus(b.status);
      }
      return a.updated_mins - b.updated_mins;
    });
  }, [snapshot, activeFilter, searchQuery, sortKey, sortDir]);

  const drawerProject = useMemo(
    () => snapshot?.projects.find((p) => p.id === drawerProjectId) || null,
    [snapshot, drawerProjectId]
  );

  if (!snapshot) {
    if (loadError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="panel-frame rounded-[4px] max-w-md w-full p-5 space-y-3 text-xs">
            <div className="font-mono font-semibold text-sm">
              ไม่สามารถโหลดข้อมูลคอนโซลได้
            </div>
            <div className="alert-strip rounded-[3px] px-3 py-2 font-mono text-[var(--error)]">
              {loadError}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSync}
                disabled={syncing}
                className="h-8 px-3 rounded-[3px] surface-paper font-semibold cursor-pointer disabled:opacity-50"
              >
                {syncing ? "กำลังลองใหม่..." : "ลองใหม่"}
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="h-8 px-3 rounded-[3px] border border-[var(--border)] bg-[var(--background)] surface-hover cursor-pointer"
              >
                ออกจากระบบ
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen w-full flex bg-[var(--background)]">
        <aside className="hidden lg:flex w-[224px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex-col p-3.5 gap-3">
          <div className="flex items-center gap-2 py-1">
            <span className="w-5 h-5 rounded-[2px] surface-paper flex items-center justify-center font-mono text-xs font-bold">
              C
            </span>
            <span className="font-mono text-xs font-semibold tracking-tight">
              Console Center
            </span>
          </div>
          <div className="space-y-1.5 pt-2">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div
                key={idx}
                className="h-7 rounded-[2px] bg-[var(--surface-hover)] animate-pulse"
              />
            ))}
          </div>
          <div className="mt-auto pt-3 border-t border-[var(--border)] font-mono text-[11px] text-[var(--muted-foreground)] truncate">
            @{currentUser.username} · {currentUser.role.toUpperCase()}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-12 border-b border-[var(--border)] bg-[var(--surface)] px-4 flex items-center justify-between gap-3 safe-x">
            <div className="flex items-center gap-2 min-w-0">
              <span className="lg:hidden w-5 h-5 rounded-[2px] surface-paper flex items-center justify-center font-mono text-xs font-bold shrink-0">
                C
              </span>
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse shrink-0" />
              <span className="font-mono text-xs text-[var(--muted-foreground)] truncate">
                กำลังซิงก์ข้อมูล GitHub · Vercel · Neon...
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1 rounded-[2px] border border-[var(--border)] bg-[var(--background)] surface-hover font-mono text-xs cursor-pointer shrink-0"
            >
              ออกจากระบบ
            </button>
          </header>

          <main className="flex-1 px-3 py-3.5 sm:p-5 space-y-4 max-w-[1360px] w-full mx-auto safe-x">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-16 panel-frame rounded-[3px] p-3 flex flex-col justify-between bg-[var(--surface)]"
                >
                  <div className="h-2.5 w-20 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                  <div className="h-4 w-14 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-36 panel-frame rounded-[3px] p-4 space-y-3 bg-[var(--surface)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-32 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                    <div className="h-4 w-14 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                  </div>
                  <div className="h-3 w-48 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                  <div className="h-3 w-40 rounded-[2px] bg-[var(--surface-hover)] animate-pulse" />
                </div>
              ))}
            </div>
          </main>
        </div>
      </div>
    );
  }

  const githubTotalCount =
    snapshot.projects.filter((p) => p.github).length +
    snapshot.unlinked_repos.length;
  const neonTotalCount =
    snapshot.projects.filter((p) => p.neon).length +
    snapshot.unlinked_dbs.length;
  const rootTitle = "Console Center";
  const isManagementTab = activeTab === "profile" || activeTab === "admin";

  const degradedProviders = (
    [
      ["GitHub", snapshot.provider_health.github],
      ["Vercel", snapshot.provider_health.vercel],
      ["Neon", snapshot.provider_health.neon],
    ] as const
  ).filter(([, st]) => st.status === "degraded");

  return (
    <div className="flex min-h-screen w-full">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        projects={snapshot.projects}
        githubCount={githubTotalCount}
        neonCount={neonTotalCount}
        providerHealth={snapshot.provider_health}
        demoMode={snapshot.meta.demo_mode}
        syncTimeLabel={formatSyncTime(snapshot.synced_at)}
        syncCadence={syncCadence}
        currentUser={currentUser}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          projectCount={snapshot.meta.project_count}
          unlinkedCount={snapshot.meta.unlinked_count}
          syncing={syncing}
          onSync={handleSync}
          onOpenLinkModal={() => {
            if (!canOperate) return;
            setEditingProject(null);
            setLinkModalOpen(true);
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          currentUser={currentUser}
        />

        <main className="flex-1 px-3 py-3.5 sm:p-5 pb-24 md:pb-6 space-y-4 max-w-[1360px] w-full mx-auto safe-x">
          {!isManagementTab && (
            <>
              <TelemetryRibbon telemetry={snapshot.telemetry} />

              {degradedProviders.length > 0 && (
                <div className="panel-frame rounded-[3px] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono border-l-[3px] border-l-[var(--warning)]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded-[2px] tag-warning">
                      DEGRADED
                    </span>
                    <span className="text-[var(--muted-foreground)]">
                      {degradedProviders
                        .map(
                          ([name, st]) => `${name}: ${st.message || "error"}`
                        )
                        .join(" · ")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSync}
                    className="px-2 py-0.5 rounded-[2px] border border-[var(--border)] surface-hover cursor-pointer"
                  >
                    ลองใหม่
                  </button>
                </div>
              )}

              <IncidentStrip
                incidents={snapshot.incidents}
                onInspectProject={(id) => setDrawerProjectId(id)}
              />

              <Toolbar
                activeTab={activeTab}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                activeFilter={activeFilter}
                onFilterChange={setActiveFilter}
                searchInputRef={searchInputRef}
              />
            </>
          )}

          <section>
            {activeTab === "home" && (
              <HomeView
                items={filteredProjects}
                unlinkedRepos={snapshot.unlinked_repos}
                unlinkedDbs={snapshot.unlinked_dbs}
                includeUnlinked={activeFilter === "all" && !searchQuery.trim()}
                rootTitle={rootTitle}
                mindmapMode={mindmapMode}
                onMindmapModeChange={setMindmapMode}
                mindmapSurface={mindmapSurface}
                onMindmapSurfaceChange={setMindmapSurface}
                expandedNodes={expandedNodes}
                onToggleNode={handleToggleNode}
                onExpandAll={handleExpandAll}
                onCollapseAll={handleCollapseAll}
                hoveredProjectId={hoveredProjectId}
                onHoverProject={setHoveredProjectId}
                onTogglePin={handleTogglePin}
                onInspectProject={setDrawerProjectId}
                onSelectTab={handleSelectTab}
                canOperate={canOperate}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
              />
            )}

            {activeTab === "mindmap" && (
              <MindmapView
                items={filteredProjects}
                unlinkedRepos={snapshot.unlinked_repos}
                unlinkedDbs={snapshot.unlinked_dbs}
                includeUnlinked={activeFilter === "all" && !searchQuery.trim()}
                rootTitle={rootTitle}
                mode={mindmapMode}
                onModeChange={setMindmapMode}
                surface={mindmapSurface}
                onSurfaceChange={setMindmapSurface}
                expandedNodes={expandedNodes}
                onToggleNode={handleToggleNode}
                onExpandAll={handleExpandAll}
                onCollapseAll={handleCollapseAll}
                hoveredProjectId={hoveredProjectId}
                onHoverProject={setHoveredProjectId}
                onInspectProject={setDrawerProjectId}
              />
            )}

            {activeTab === "dashboard" && (
              <DashboardView
                projects={snapshot.projects}
                unlinkedDbs={snapshot.unlinked_dbs}
                events={snapshot.events}
                onInspectProject={setDrawerProjectId}
                onSelectTab={handleSelectTab}
              />
            )}

            {activeTab === "list" && (
              <ListView
                items={filteredProjects}
                compactHeader={false}
                sortable
                canOperate={canOperate}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
                hoveredProjectId={hoveredProjectId}
                onHoverProject={setHoveredProjectId}
                onTogglePin={handleTogglePin}
                onInspectProject={setDrawerProjectId}
              />
            )}

            {activeTab === "vercel" && (
              <VercelView
                items={filteredProjects}
                onInspectProject={setDrawerProjectId}
              />
            )}

            {activeTab === "github" && (
              <GitHubView
                items={filteredProjects}
                unlinkedRepos={snapshot.unlinked_repos}
                activeFilter={activeFilter}
                searchQuery={searchQuery}
                onInspectProject={setDrawerProjectId}
              />
            )}

            {activeTab === "neon" && (
              <NeonView
                items={filteredProjects}
                unlinkedDbs={snapshot.unlinked_dbs}
                activeFilter={activeFilter}
                searchQuery={searchQuery}
                onInspectProject={setDrawerProjectId}
              />
            )}

            {activeTab === "profile" && (
              <ProfileView
                user={currentUser}
                mfaEnabled={mfaEnabled}
                onUserUpdated={setCurrentUser}
                onToast={showToast}
              />
            )}

            {activeTab === "admin" && isAdmin && (
              <AdminView
                currentUser={currentUser}
                onCurrentUserUpdated={setCurrentUser}
                onGoToProfile={() => handleSelectTab("profile")}
                onToast={showToast}
              />
            )}
          </section>
        </main>
      </div>

      {/* Slide-over Inspector Drawer */}
      <ProjectInspectorDrawer
        project={drawerProject}
        canOperate={canOperate}
        onClose={() => setDrawerProjectId(null)}
        onEditLink={(proj) => {
          setDrawerProjectId(null);
          setEditingProject(proj);
          setLinkModalOpen(true);
        }}
        onProjectAction={handleProjectAction}
      />

      {/* Link Project Modal (+ เพิ่มโปรเจกต์) */}
      {canOperate && (
        <LinkProjectModal
          open={linkModalOpen}
          initialProject={editingProject}
          catalog={snapshot.catalog}
          links={snapshot.links}
          onClose={() => setLinkModalOpen(false)}
          onSave={handleSaveLink}
          onDelete={handleDeleteLink}
        />
      )}

      {/* iPhone 13+ Bottom Navigation Dock */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenMenu={() => setMobileMenuOpen(true)}
        currentUser={currentUser}
      />

      {/* Status Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] sm:max-w-md surface-paper rounded-[3px] px-3.5 py-2 text-xs font-mono font-medium flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-[1px] bg-[var(--link)] shrink-0" />
          <span className="truncate">{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
