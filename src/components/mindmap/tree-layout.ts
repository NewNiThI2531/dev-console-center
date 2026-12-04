import type {
  MindmapMode,
  Project,
  UnlinkedDB,
  UnlinkedRepo,
} from "@/types/console";

export type NodeKind =
  | "root"
  | "project"
  | "unlinked"
  | "web"
  | "github"
  | "vercel"
  | "neon";

export type NodeStatus = "ready" | "building" | "error" | "idle";

export interface MindmapTreeNode {
  id: string;
  kind: NodeKind;
  tag?: string;
  projectId?: string;
  title: string;
  subtitle: string;
  status: NodeStatus;
  drift?: boolean;
  totalChildren?: number;
  linkLabel?: string;
  linkUrl?: string;
  children?: MindmapTreeNode[];
}

export interface LayoutNode extends MindmapTreeNode {
  depth: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutEdge {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  kind: NodeKind;
  status: NodeStatus;
  drift: boolean;
}

export interface TreeLayoutResult {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  width: number;
  height: number;
}

export function buildMindmapTree({
  items,
  unlinkedRepos,
  unlinkedDbs,
  mode,
  expandedNodes,
  includeUnlinked,
  rootTitle,
}: {
  items: Project[];
  unlinkedRepos: UnlinkedRepo[];
  unlinkedDbs: UnlinkedDB[];
  mode: MindmapMode;
  expandedNodes: Set<string>;
  includeUnlinked: boolean;
  rootTitle: string;
}): MindmapTreeNode {
  const root: MindmapTreeNode = {
    id: "root",
    kind: "root",
    title: rootTitle,
    subtitle: `${items.length} projects · ${unlinkedRepos.length + unlinkedDbs.length} unlinked`,
    status: items.some((p) => p.status === "error") ? "error" : "ready",
    children: [],
  };

  if (mode === "project") {
    root.children = items.map((p) => {
      const leaves: MindmapTreeNode[] = [];
      if (p.domain) {
        leaves.push({
          id: `${p.id}-web`,
          kind: "web",
          tag: "LIVE",
          projectId: p.id,
          title: p.domain,
          subtitle: `${p.http_code || 200} · ${p.latency_ms}ms${
            p.has_drift && p.vercel?.deployed_sha
              ? ` · prev #${p.vercel.deployed_sha}`
              : ""
          }`,
          status: p.http_code >= 400 ? "error" : "ready",
          linkLabel: p.name,
          linkUrl: `https://${p.domain}`,
        });
      }

      if (p.github) {
        leaves.push({
          id: `${p.id}-gh`,
          kind: "github",
          tag: "REPO",
          projectId: p.id,
          title: p.github.full_name,
          subtitle: `${p.github.default_branch}@${p.github.head_sha}${
            p.github.open_prs ? ` · ${p.github.open_prs} PR` : ""
          }`,
          status:
            p.github.ci_status === "failing"
              ? "error"
              : p.github.ci_status === "running"
                ? "building"
                : "ready",
          linkLabel: "GitHub Repo",
          linkUrl: p.github.url,
        });
      }

      if (p.vercel) {
        const vcStatus: NodeStatus =
          p.vercel.ready_state === "ERROR"
            ? "error"
            : p.vercel.ready_state === "BUILDING"
              ? "building"
              : "ready";
        leaves.push({
          id: `${p.id}-vc`,
          kind: "vercel",
          tag: vcStatus === "error" ? "FAIL" : "DEPLOY",
          projectId: p.id,
          title: p.vercel.project,
          subtitle:
            vcStatus === "error"
              ? `Build failed · ${p.vercel.build_sec}s`
              : vcStatus === "building"
                ? `Building · ${p.vercel.build_sec}s`
                : `Ready · ${p.vercel.build_sec}s · ${p.vercel.region}`,
          status: vcStatus,
          linkLabel: vcStatus === "error" ? "Build Logs" : "Vercel",
          linkUrl: vcStatus === "error" ? p.vercel.logs_url : p.vercel.url,
        });
      }

      if (p.neon) {
        leaves.push({
          id: `${p.id}-db`,
          kind: "neon",
          tag: "DB",
          projectId: p.id,
          title: p.neon.project,
          subtitle: `${p.neon.state} · ${p.neon.storage_mb}MB · ${p.neon.branches.length} br`,
          status: p.neon.state === "active" ? "ready" : "idle",
          linkLabel: "Neon Console",
          linkUrl: p.neon.url,
        });
      }

      const isStopped = p.runtime_state === "stopped";
      return {
        id: p.id,
        kind: "project" as const,
        projectId: p.id,
        title: p.name,
        subtitle: isStopped
          ? `STOPPED · ${p.framework}`
          : p.has_drift && p.github && p.vercel
            ? `drift: ${p.github.head_sha} ≠ ${p.vercel.deployed_sha}`
            : `${p.framework} · ${p.updated_at}`,
        status: isStopped ? ("error" as const) : p.status,
        drift: p.has_drift,
        totalChildren: leaves.length,
        children: expandedNodes.has(p.id) ? leaves : [],
      };
    });

    if (includeUnlinked && (unlinkedRepos.length > 0 || unlinkedDbs.length > 0)) {
      const unlinkedLeaves: MindmapTreeNode[] = [
        ...unlinkedRepos.map((r) => ({
          id: r.id,
          kind: "github" as const,
          tag: "REPO",
          title: r.full_name,
          subtitle: `${r.default_branch}@${r.head_sha} · ${r.note}`,
          status: "idle" as const,
          linkLabel: "GitHub Repo",
          linkUrl: r.url,
        })),
        ...unlinkedDbs.map((d) => ({
          id: d.id,
          kind: "neon" as const,
          tag: "DB",
          title: d.project,
          subtitle: `${d.state} · ${d.storage_mb}MB · ${d.note}`,
          status: "idle" as const,
          linkLabel: "Neon Console",
          linkUrl: d.url,
        })),
      ];

      root.children.push({
        id: "unlinked-group",
        kind: "unlinked",
        title: "Unlinked Resources",
        subtitle: `${unlinkedRepos.length} repos · ${unlinkedDbs.length} db`,
        status: "idle",
        totalChildren: unlinkedLeaves.length,
        children: expandedNodes.has("unlinked-group") ? unlinkedLeaves : [],
      });
    }
  } else {
    const webLeaves: MindmapTreeNode[] = items
      .filter((p) => Boolean(p.domain))
      .map((p) => ({
        id: `pl-web-${p.id}`,
        kind: "web",
        tag: "LIVE",
        projectId: p.id,
        title: p.domain,
        subtitle: `${p.name} · ${p.latency_ms}ms`,
        status: p.http_code >= 400 ? "error" : "ready",
        linkLabel: p.name,
        linkUrl: `https://${p.domain}`,
      }));

    const vcItems = items.filter((p) => p.vercel);
    const vcLeaves: MindmapTreeNode[] = vcItems.map((p) => {
      const v = p.vercel!;
      const st: NodeStatus =
        v.ready_state === "ERROR"
          ? "error"
          : v.ready_state === "BUILDING"
            ? "building"
            : "ready";
      return {
        id: `pl-vc-${p.id}`,
        kind: "vercel",
        tag: st === "error" ? "ERR" : st === "building" ? "BLD" : "VC",
        projectId: p.id,
        title: v.project,
        subtitle: `${v.deployed_sha || v.latest_sha} · ${v.build_sec}s · ${v.region}`,
        status: st,
        linkLabel: st === "error" ? "Build Logs" : "Vercel",
        linkUrl: st === "error" ? v.logs_url : v.url,
      };
    });

    const ghLeaves: MindmapTreeNode[] = [
      ...items
        .filter((p) => p.github)
        .map((p) => {
          const g = p.github!;
          return {
            id: `pl-gh-${p.id}`,
            kind: "github" as const,
            tag: "REPO",
            projectId: p.id,
            title: g.full_name,
            subtitle: `${g.default_branch}@${g.head_sha}`,
            status: (g.ci_status === "failing"
              ? "error"
              : g.ci_status === "running"
                ? "building"
                : "ready") as NodeStatus,
            linkLabel: "GitHub",
            linkUrl: g.url,
          };
        }),
      ...unlinkedRepos.map((r) => ({
        id: `pl-gh-${r.id}`,
        kind: "github" as const,
        tag: "UNL",
        title: r.full_name,
        subtitle: `${r.default_branch}@${r.head_sha} · ${r.note}`,
        status: "idle" as const,
        linkLabel: "GitHub",
        linkUrl: r.url,
      })),
    ];

    const neonLeaves: MindmapTreeNode[] = [
      ...items
        .filter((p) => p.neon)
        .map((p) => {
          const d = p.neon!;
          return {
            id: `pl-db-${p.id}`,
            kind: "neon" as const,
            tag: "DB",
            projectId: p.id,
            title: d.project,
            subtitle: `${d.state} · ${d.storage_mb}MB · ${p.name}`,
            status: (d.state === "active" ? "ready" : "idle") as NodeStatus,
            linkLabel: "Neon",
            linkUrl: d.url,
          };
        }),
      ...unlinkedDbs.map((d) => ({
        id: `pl-db-${d.id}`,
        kind: "neon" as const,
        tag: "DB",
        title: d.project,
        subtitle: `${d.state} · ${d.storage_mb}MB · unlinked`,
        status: "idle" as const,
        linkLabel: "Neon",
        linkUrl: d.url,
      })),
    ];

    const categories: Array<{
      id: string;
      kind: NodeKind;
      title: string;
      subtitle: string;
      status: NodeStatus;
      allChildren: MindmapTreeNode[];
    }> = [
      {
        id: "cat-web",
        kind: "web",
        title: "Live Domains",
        subtitle: `${webLeaves.length} endpoints`,
        status: webLeaves.some((l) => l.status === "error") ? "error" : "ready",
        allChildren: webLeaves,
      },
      {
        id: "cat-vercel",
        kind: "vercel",
        title: "Vercel Deployments",
        subtitle: `${vcLeaves.length} projects`,
        status: vcLeaves.some((l) => l.status === "error")
          ? "error"
          : vcLeaves.some((l) => l.status === "building")
            ? "building"
            : "ready",
        allChildren: vcLeaves,
      },
      {
        id: "cat-github",
        kind: "github",
        title: "GitHub Repos",
        subtitle: `${ghLeaves.length} repositories`,
        status: ghLeaves.some((l) => l.status === "error") ? "error" : "ready",
        allChildren: ghLeaves,
      },
      {
        id: "cat-neon",
        kind: "neon",
        title: "Neon Databases",
        subtitle: `${neonLeaves.length} postgres clusters`,
        status: "ready",
        allChildren: neonLeaves,
      },
    ];

    root.children = categories.map((c) => ({
      id: c.id,
      kind: c.kind,
      title: c.title,
      subtitle: c.subtitle,
      status: c.status,
      totalChildren: c.allChildren.length,
      children: expandedNodes.has(c.id) ? c.allChildren : [],
    }));
  }

  return root;
}

export function layoutTree(root: MindmapTreeNode): TreeLayoutResult {
  const colX = [16, 236, 512];
  const colW = [174, 224, 260];
  const nodeH: Record<number, number> = { 0: 54, 1: 52, 2: 46 };
  const leafGapY = 8;
  const groupGapY = 14;

  const nodes: LayoutNode[] = [];
  const edges: LayoutEdge[] = [];
  const layoutById = new Map<string, LayoutNode>();
  let cursorY = 16;

  function traverse(node: MindmapTreeNode, depth: number): LayoutNode {
    const w = colW[depth] ?? 260;
    const h = nodeH[depth] ?? 46;
    const x = colX[depth] ?? 512;
    let y: number;

    const children = node.children || [];
    if (children.length === 0) {
      y = cursorY;
      cursorY += h + leafGapY;
    } else {
      const childCenters: number[] = [];
      children.forEach((child, idx) => {
        const cLayout = traverse(child, depth + 1);
        childCenters.push(cLayout.y + cLayout.h / 2);
        if (depth === 0 && idx < children.length - 1) {
          cursorY += groupGapY - leafGapY;
        }
      });
      const midY = (childCenters[0] + childCenters[childCenters.length - 1]) / 2;
      y = Math.max(16, midY - h / 2);

      children.forEach((child) => {
        const cLayout = layoutById.get(child.id);
        if (!cLayout) return;
        edges.push({
          id: `${node.id}->${child.id}`,
          from: { x: x + w, y: y + h / 2 },
          to: { x: cLayout.x, y: cLayout.y + cLayout.h / 2 },
          kind: child.kind,
          status: child.status,
          drift: Boolean(child.drift),
        });
      });
    }

    const item: LayoutNode = { ...node, depth, x, y, w, h };
    nodes.push(item);
    layoutById.set(node.id, item);
    return item;
  }

  traverse(root, 0);

  const maxX = Math.max(...nodes.map((n) => n.x + n.w), 320) + 48;
  const maxY = Math.max(cursorY + 24, ...nodes.map((n) => n.y + n.h + 24));
  return { nodes, edges, width: maxX, height: maxY };
}

export function accentColorFor(
  kind: NodeKind,
  status: NodeStatus,
  drift?: boolean
): string {
  if (status === "error") return "var(--error)";
  if (status === "building" || drift) return "var(--warning)";
  if (kind === "web") return "var(--link)";
  if (kind === "neon") return "var(--success)";
  if (kind === "github") return "var(--chart-4)";
  if (kind === "vercel") return "var(--foreground)";
  return "var(--link)";
}

export function leafTagClass(kind: NodeKind, status: NodeStatus): string {
  if (status === "error") return "tag-error";
  if (status === "building") return "tag-warning";
  if (kind === "web") return "tag-web";
  if (kind === "neon") return "tag-neon";
  if (kind === "github") return "tag-github";
  if (kind === "vercel") return "tag-vercel";
  return "tag-muted";
}
