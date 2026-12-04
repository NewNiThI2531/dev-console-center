"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  MindmapMode,
  MindmapSurface,
  Project,
  UnlinkedDB,
  UnlinkedRepo,
} from "@/types/console";
import {
  accentColorFor,
  buildMindmapTree,
  layoutTree,
  leafTagClass,
} from "./tree-layout";

interface MindMapCanvasProps {
  items: Project[];
  unlinkedRepos: UnlinkedRepo[];
  unlinkedDbs: UnlinkedDB[];
  compact?: boolean;
  includeUnlinked: boolean;
  rootTitle: string;
  mode: MindmapMode;
  onModeChange: (mode: MindmapMode) => void;
  surface: MindmapSurface;
  onSurfaceChange: (surface: MindmapSurface) => void;
  expandedNodes: Set<string>;
  onToggleNode: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  hoveredProjectId: string | null;
  onHoverProject: (projectId: string | null) => void;
  onInspectProject: (projectId: string) => void;
  onOpenFullscreen?: () => void;
}

export function MindMapCanvas({
  items,
  unlinkedRepos,
  unlinkedDbs,
  compact = false,
  includeUnlinked,
  rootTitle,
  mode,
  onModeChange,
  surface,
  onSurfaceChange,
  expandedNodes,
  onToggleNode,
  onExpandAll,
  onCollapseAll,
  hoveredProjectId,
  onHoverProject,
  onInspectProject,
  onOpenFullscreen,
}: MindMapCanvasProps) {
  const defaultZoom = compact ? 0.86 : 0.94;
  const [zoom, setZoom] = useState(defaultZoom);
  const [pan, setPan] = useState({ x: compact ? 14 : 20, y: compact ? 14 : 18 });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(defaultZoom);

  // Adaptive default zoom for iPhone (390-430px) vs iPad/Desktop
  useEffect(() => {
    if (typeof window === "undefined") return;
    const isPhone = window.innerWidth < 640;
    const targetZoom = isPhone ? (compact ? 0.66 : 0.72) : defaultZoom;
    setZoom(targetZoom);
    setPan({ x: isPhone ? 10 : compact ? 18 : 24, y: isPhone ? 12 : 18 });
  }, [mode, compact, defaultZoom]);

  // Native non-passive wheel listener for smooth trackpad pan + Ctrl/Cmd zoom
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        setZoom((z) =>
          Math.min(1.35, Math.max(0.55, +(z + (e.deltaY < 0 ? 0.08 : -0.08)).toFixed(2)))
        );
      } else {
        setPan((prev) => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
      }
    };

    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, []);

  const layout = useMemo(() => {
    if (!items.length) return null;
    const tree = buildMindmapTree({
      items,
      unlinkedRepos,
      unlinkedDbs,
      mode,
      expandedNodes,
      includeUnlinked,
      rootTitle,
    });
    return layoutTree(tree);
  }, [items, unlinkedRepos, unlinkedDbs, mode, expandedNodes, includeUnlinked, rootTitle]);

  function adjustZoom(delta: number) {
    setZoom((z) => Math.min(1.35, Math.max(0.55, +(z + delta).toFixed(2))));
  }

  function resetView() {
    setZoom(defaultZoom);
    setPan({ x: compact ? 18 : 24, y: compact ? 18 : 20 });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("[data-node-action], button, a")) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStartDistRef.current = Math.hypot(
        pts[1].x - pts[0].x,
        pts[1].y - pts[0].y
      );
      pinchStartZoomRef.current = zoom;
      isPanningRef.current = false;
    } else if (activePointersRef.current.size === 1) {
      isPanningRef.current = true;
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (
      activePointersRef.current.size === 2 &&
      pinchStartDistRef.current &&
      pinchStartDistRef.current > 0
    ) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const scale = dist / pinchStartDistRef.current;
      setZoom(
        Math.min(
          1.35,
          Math.max(0.5, +(pinchStartZoomRef.current * scale).toFixed(2))
        )
      );
      return;
    }

    if (!isPanningRef.current) return;
    setPan({
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y,
    });
  }

  function handlePointerUp(e?: React.PointerEvent<HTMLDivElement>) {
    if (e) activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartDistRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      isPanningRef.current = false;
    }
  }

  if (!layout) {
    return (
      <div className="panel-frame rounded-[3px] p-8 text-center text-xs text-[var(--muted-foreground)]">
        ไม่พบโปรเจกต์ที่ตรงกับเงื่อนไข
      </div>
    );
  }

  const isLightBoard = surface === "light";
  const heightCls = compact
    ? "h-[320px] sm:h-[385px]"
    : "h-[calc(100dvh-230px)] min-h-[420px] sm:h-[620px]";

  return (
    <div className="panel-frame rounded-[4px] overflow-hidden">
      {/* Mind Map Controls Header */}
      <div className="min-h-10 px-3 py-1.5 panel-header flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold">แผนภาพระบบ</span>
          <div className="inline-flex border border-[var(--border)] rounded-[2px] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => onModeChange("project")}
              className={`px-2 py-0.5 cursor-pointer ${
                mode === "project"
                  ? "surface-paper font-semibold"
                  : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
              }`}
            >
              ตามโปรเจกต์
            </button>
            <button
              type="button"
              onClick={() => onModeChange("platform")}
              className={`px-2 py-0.5 border-l border-[var(--border)] cursor-pointer ${
                mode === "platform"
                  ? "surface-paper font-semibold"
                  : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
              }`}
            >
              ตามแพลตฟอร์ม
            </button>
          </div>

          <div className="inline-flex border border-[var(--border)] rounded-[2px] overflow-hidden text-xs">
            <button
              type="button"
              onClick={() => onSurfaceChange("dark")}
              className={`px-2 py-0.5 cursor-pointer ${
                !isLightBoard
                  ? "surface-active text-[var(--foreground)] font-medium"
                  : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
              }`}
            >
              กระดานมืด
            </button>
            <button
              type="button"
              onClick={() => onSurfaceChange("light")}
              className={`px-2 py-0.5 border-l border-[var(--border)] cursor-pointer ${
                isLightBoard
                  ? "surface-paper font-semibold"
                  : "bg-[var(--card)] text-[var(--muted-foreground)] surface-hover"
              }`}
            >
              กระดานสว่าง
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onExpandAll}
            className="hidden sm:inline-block px-2 py-0.5 rounded-[2px] text-xs bg-[var(--card)] border border-[var(--border)] surface-hover cursor-pointer"
          >
            ขยาย
          </button>
          <button
            type="button"
            onClick={() => {
              onCollapseAll();
              setPan({ x: compact ? 18 : 24, y: compact ? 18 : 20 });
            }}
            className="hidden sm:inline-block px-2 py-0.5 rounded-[2px] text-xs bg-[var(--card)] border border-[var(--border)] surface-hover cursor-pointer"
          >
            ยุบ
          </button>

          <div className="inline-flex items-center border border-[var(--border)] rounded-[2px] bg-[var(--card)] overflow-hidden text-xs font-mono">
            <button
              type="button"
              onClick={() => adjustZoom(-0.1)}
              className="px-1.5 py-0.5 surface-hover cursor-pointer"
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="px-1.5 py-0.5 border-x border-[var(--border)] tabular-nums">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => adjustZoom(0.1)}
              className="px-1.5 py-0.5 surface-hover cursor-pointer"
              aria-label="Zoom in"
            >
              +
            </button>
            <button
              type="button"
              onClick={resetView}
              className="px-1.5 py-0.5 border-l border-[var(--border)] surface-hover cursor-pointer"
              title="รีเซ็ตมุมมอง"
            >
              1:1
            </button>
          </div>

          {compact && onOpenFullscreen && (
            <button
              type="button"
              onClick={onOpenFullscreen}
              className="px-2 py-0.5 rounded-[2px] text-xs surface-paper font-medium hover:opacity-90 cursor-pointer"
            >
              เต็มจอ ↗
            </button>
          )}
        </div>
      </div>

      {/* Orthogonal Blueprint Canvas */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative w-full ${heightCls} overflow-hidden ${
          isLightBoard ? "blueprint-light" : "blueprint-dark"
        } cursor-grab active:cursor-grabbing touch-none`}
      >
        <div
          style={{
            width: `${layout.width}px`,
            height: `${layout.height}px`,
            transformOrigin: "0 0",
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
          className="relative"
        >
          {/* 90° Orthogonal Elbow Connectors + 4x4 Square Port Ticks */}
          <svg
            width={layout.width}
            height={layout.height}
            className="absolute inset-0 pointer-events-none"
          >
            {layout.edges.map((edge) => {
              const midX = Math.round(
                edge.from.x + (edge.to.x - edge.from.x) * 0.5
              );
              const d = `M ${edge.from.x} ${edge.from.y} H ${midX} V ${edge.to.y} H ${edge.to.x}`;
              let stroke: string;
              if (edge.status === "error") stroke = "var(--error)";
              else if (edge.status === "building" || edge.drift)
                stroke = "var(--warning)";
              else if (edge.kind === "web") stroke = "var(--link)";
              else if (edge.kind === "neon") stroke = "var(--success)";
              else if (edge.kind === "github") stroke = "var(--chart-4)";
              else
                stroke = isLightBoard
                  ? "color-mix(in srgb, var(--background) 38%, transparent)"
                  : "color-mix(in srgb, var(--foreground) 32%, transparent)";

              const sw = edge.status === "error" ? 1.8 : 1.35;
              const dashed =
                edge.status === "building" ||
                edge.drift ||
                edge.status === "idle";

              return (
                <g key={edge.id}>
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={sw}
                    strokeLinejoin="miter"
                    strokeDasharray={dashed ? "4 3" : undefined}
                  />
                  <rect
                    x={edge.from.x - 2}
                    y={edge.from.y - 2}
                    width="4"
                    height="4"
                    fill={stroke}
                  />
                  <rect
                    x={edge.to.x - 2}
                    y={edge.to.y - 2}
                    width="4"
                    height="4"
                    fill={stroke}
                  />
                </g>
              );
            })}
          </svg>

          {/* Nodes */}
          {layout.nodes.map((n) => {
            const isHighlighted =
              Boolean(hoveredProjectId) && n.projectId === hoveredProjectId;

            if (n.depth === 0) {
              const cls = isLightBoard
                ? "bg-[var(--background)] text-[var(--foreground)] border border-[var(--background)]"
                : "surface-paper";
              return (
                <div
                  key={n.id}
                  style={{
                    left: `${n.x}px`,
                    top: `${n.y}px`,
                    width: `${n.w}px`,
                    height: `${n.h}px`,
                    borderLeft: "3px solid var(--link)",
                  }}
                  className={`absolute rounded-[3px] ${cls} px-3 py-2 flex flex-col justify-center select-none`}
                >
                  <div className="font-mono text-xs font-bold truncate">
                    {n.title}
                  </div>
                  <div className="font-mono text-xs opacity-75 truncate mt-0.5">
                    {n.subtitle}
                  </div>
                </div>
              );
            }

            if (n.depth === 1) {
              const isOpen = expandedNodes.has(n.id);
              const leftColor = accentColorFor(n.kind, n.status, n.drift);

              if (!isLightBoard) {
                return (
                  <div
                    key={n.id}
                    data-node-action="1"
                    onMouseEnter={() =>
                      n.projectId && onHoverProject(n.projectId)
                    }
                    onMouseLeave={() => n.projectId && onHoverProject(null)}
                    onClick={() => onToggleNode(n.id)}
                    style={{
                      left: `${n.x}px`,
                      top: `${n.y}px`,
                      width: `${n.w}px`,
                      height: `${n.h}px`,
                      borderLeft: `3.5px solid ${leftColor}`,
                    }}
                    className={`absolute rounded-[3px] map-node-branch-dark px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors select-none ${
                      isHighlighted ? "ring-2 ring-[var(--link)]" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">
                          {n.title}
                        </span>
                        {n.status === "error" && (
                          <span className="text-xs font-mono font-bold text-[var(--error)] shrink-0">
                            ERR
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-xs font-mono truncate mt-0.5 ${
                          n.drift
                            ? "text-[var(--warning)] font-semibold"
                            : "surface-paper-muted"
                        }`}
                      >
                        {n.subtitle}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {n.projectId && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectProject(n.projectId!);
                          }}
                          title="รายละเอียดโปรเจกต์"
                          className="w-5 h-5 rounded-[2px] surface-paper-hover flex items-center justify-center cursor-pointer"
                        >
                          <svg
                            className="w-3 h-3"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.2"
                          >
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </button>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded-[2px] text-xs font-mono font-semibold ${
                          isOpen
                            ? "bg-[var(--background)] text-[var(--foreground)]"
                            : ""
                        }`}
                        style={
                          isOpen
                            ? undefined
                            : {
                                border:
                                  "1px solid color-mix(in srgb, var(--background) 28%, transparent)",
                              }
                        }
                      >
                        {isOpen ? "−" : `+${n.totalChildren ?? 0}`}
                      </span>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={n.id}
                  data-node-action="1"
                  onMouseEnter={() =>
                    n.projectId && onHoverProject(n.projectId)
                  }
                  onMouseLeave={() => n.projectId && onHoverProject(null)}
                  onClick={() => onToggleNode(n.id)}
                  style={{
                    left: `${n.x}px`,
                    top: `${n.y}px`,
                    width: `${n.w}px`,
                    height: `${n.h}px`,
                    borderLeft: `3.5px solid ${leftColor}`,
                  }}
                  className={`absolute rounded-[3px] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--link)] px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors select-none ${
                    isHighlighted ? "cross-highlight" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">
                        {n.title}
                      </span>
                      {n.status === "error" && (
                        <span className="text-xs font-mono text-[var(--error)] shrink-0">
                          ERR
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-xs font-mono truncate mt-0.5 ${
                        n.drift
                          ? "text-[var(--warning)]"
                          : "text-[var(--muted-foreground)]"
                      }`}
                    >
                      {n.subtitle}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {n.projectId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectProject(n.projectId!);
                        }}
                        title="รายละเอียดโปรเจกต์"
                        className="w-5 h-5 rounded-[2px] surface-hover flex items-center justify-center cursor-pointer"
                      >
                        <svg
                          className="w-3 h-3"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded-[2px] text-xs font-mono border border-[var(--border)] ${
                        isOpen
                          ? "surface-paper"
                          : "surface-subtle text-[var(--muted-foreground)]"
                      }`}
                    >
                      {isOpen ? "−" : `+${n.totalChildren ?? 0}`}
                    </span>
                  </div>
                </div>
              );
            }

            // Depth 2 Leaf Node — real <a target="_blank"> deep link
            const leftColor = accentColorFor(n.kind, n.status, false);
            const tagCls = leafTagClass(n.kind, n.status);
            const leafSurface = isLightBoard
              ? "map-node-light"
              : "map-node-leaf-dark";
            const subCls = isLightBoard
              ? "surface-paper-muted"
              : "text-[var(--muted-foreground)]";

            return (
              <a
                key={n.id}
                data-node-action="1"
                href={n.linkUrl || "#"}
                target="_blank"
                rel="noopener noreferrer"
                onMouseEnter={() => n.projectId && onHoverProject(n.projectId)}
                onMouseLeave={() => n.projectId && onHoverProject(null)}
                style={{
                  left: `${n.x}px`,
                  top: `${n.y}px`,
                  width: `${n.w}px`,
                  height: `${n.h}px`,
                  borderLeft: `3px solid ${leftColor}`,
                }}
                className={`absolute rounded-[3px] ${leafSurface} px-2.5 py-1 flex items-center justify-between gap-2 cursor-pointer transition-colors group select-none ${
                  isHighlighted ? "cross-highlight" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1 rounded-[2px] text-xs font-mono font-medium ${tagCls} shrink-0`}
                    >
                      {n.tag}
                    </span>
                    <span className="font-mono text-xs truncate group-hover:text-[var(--link)]">
                      {n.title}
                    </span>
                  </div>
                  <div className={`text-xs font-mono ${subCls} truncate mt-0.5`}>
                    {n.subtitle}
                  </div>
                </div>
                <span className="font-mono text-xs opacity-65 group-hover:opacity-100 shrink-0">
                  ↗
                </span>
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
