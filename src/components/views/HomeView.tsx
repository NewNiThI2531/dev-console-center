"use client";

import type {
  MindmapMode,
  MindmapSurface,
  Project,
  SortKey,
  UnlinkedDB,
  UnlinkedRepo,
  ViewTab,
} from "@/types/console";
import { MindMapCanvas } from "@/components/mindmap/MindMapCanvas";
import { ListView } from "@/components/views/ListView";

interface HomeViewProps {
  items: Project[];
  unlinkedRepos: UnlinkedRepo[];
  unlinkedDbs: UnlinkedDB[];
  includeUnlinked: boolean;
  rootTitle: string;
  mindmapMode: MindmapMode;
  onMindmapModeChange: (m: MindmapMode) => void;
  mindmapSurface: MindmapSurface;
  onMindmapSurfaceChange: (s: MindmapSurface) => void;
  expandedNodes: Set<string>;
  onToggleNode: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  hoveredProjectId: string | null;
  onHoverProject: (projectId: string | null) => void;
  onTogglePin: (projectId: string) => void;
  onInspectProject: (projectId: string) => void;
  onSelectTab: (tab: ViewTab) => void;
  canOperate: boolean;
  sortKey: SortKey;
  sortDir: 1 | -1;
  onSort: (k: SortKey) => void;
}

export function HomeView({
  items,
  unlinkedRepos,
  unlinkedDbs,
  includeUnlinked,
  rootTitle,
  mindmapMode,
  onMindmapModeChange,
  mindmapSurface,
  onMindmapSurfaceChange,
  expandedNodes,
  onToggleNode,
  onExpandAll,
  onCollapseAll,
  hoveredProjectId,
  onHoverProject,
  onTogglePin,
  onInspectProject,
  onSelectTab,
  canOperate,
  sortKey,
  sortDir,
  onSort,
}: HomeViewProps) {
  return (
    <div className="space-y-4">
      <MindMapCanvas
        items={items}
        unlinkedRepos={unlinkedRepos}
        unlinkedDbs={unlinkedDbs}
        compact
        includeUnlinked={includeUnlinked}
        rootTitle={rootTitle}
        mode={mindmapMode}
        onModeChange={onMindmapModeChange}
        surface={mindmapSurface}
        onSurfaceChange={onMindmapSurfaceChange}
        expandedNodes={expandedNodes}
        onToggleNode={onToggleNode}
        onExpandAll={onExpandAll}
        onCollapseAll={onCollapseAll}
        hoveredProjectId={hoveredProjectId}
        onHoverProject={onHoverProject}
        onInspectProject={onInspectProject}
        onOpenFullscreen={() => onSelectTab("mindmap")}
      />
      <ListView
        items={items}
        compactHeader
        sortable={false}
        canOperate={canOperate}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={onSort}
        hoveredProjectId={hoveredProjectId}
        onHoverProject={onHoverProject}
        onTogglePin={onTogglePin}
        onInspectProject={onInspectProject}
        onSelectTab={onSelectTab}
      />
    </div>
  );
}
