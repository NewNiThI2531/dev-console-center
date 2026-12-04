"use client";

import type {
  MindmapMode,
  MindmapSurface,
  Project,
  UnlinkedDB,
  UnlinkedRepo,
} from "@/types/console";
import { MindMapCanvas } from "@/components/mindmap/MindMapCanvas";

interface MindmapViewProps {
  items: Project[];
  unlinkedRepos: UnlinkedRepo[];
  unlinkedDbs: UnlinkedDB[];
  includeUnlinked: boolean;
  rootTitle: string;
  mode: MindmapMode;
  onModeChange: (m: MindmapMode) => void;
  surface: MindmapSurface;
  onSurfaceChange: (s: MindmapSurface) => void;
  expandedNodes: Set<string>;
  onToggleNode: (id: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  hoveredProjectId: string | null;
  onHoverProject: (projectId: string | null) => void;
  onInspectProject: (projectId: string) => void;
}

export function MindmapView(props: MindmapViewProps) {
  return <MindMapCanvas {...props} compact={false} />;
}
