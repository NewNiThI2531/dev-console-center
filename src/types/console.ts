export type ProviderState = "ok" | "degraded" | "unconfigured" | "demo";

export type UserRole = "admin" | "operator" | "viewer";

export interface UserProfileDTO {
  id: string;
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  active: boolean;
  totp_enabled: boolean;
  remaining_recovery_codes: number;
  enrolled_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProviderStatus {
  status: ProviderState;
  message?: string;
  latency_ms: number;
  checked_at: string;
  token_expires_at?: string | null;
}

export interface ProviderHealthMap {
  github: ProviderStatus;
  vercel: ProviderStatus;
  neon: ProviderStatus;
  cloudinary?: ProviderStatus;
  health: ProviderStatus;
}

export interface Telemetry {
  prod_online: number;
  prod_total: number;
  avg_latency_ms: number;
  build_errors: number;
  sha_drift_count: number;
  neon_active: number;
  neon_total: number;
  neon_storage_gb: number;
  unlinked_repos_count: number;
  unlinked_dbs_count: number;
}

export interface Incident {
  project_id: string;
  project_name: string;
  domain: string;
  ready_state: string;
  failing_sha: string;
  served_sha: string;
  http_code: number;
  message: string;
  logs_url: string;
  commit_url: string;
}

export interface GitHubInfo {
  id?: number;
  full_name: string;
  is_private: boolean;
  default_branch: string;
  head_sha: string;
  head_sha_full?: string;
  commit_msg: string;
  ci_status: "passing" | "failing" | "running" | "none";
  open_prs: number;
  url: string;
  commit_url: string;
  pushed_at: string;
}

export interface DeploymentSummary {
  dpl_id: string;
  ready_state: "READY" | "BUILDING" | "ERROR" | "CANCELED";
  commit_sha: string;
  build_sec: number;
  url?: string;
  logs_url: string;
  target?: string;
  created_at: string;
}

export interface VercelInfo {
  project_id: string;
  project: string;
  framework: string;
  git_repo?: string;
  dpl_id: string;
  ready_state: "READY" | "BUILDING" | "ERROR" | "CANCELED";
  deployed_sha: string;
  latest_sha: string;
  build_sec: number;
  region: string;
  domains: string[];
  previews: string[];
  url: string;
  logs_url: string;
  latest_deployment?: DeploymentSummary;
  prod_deployment?: DeploymentSummary;
}

export interface NeonBranchDetail {
  id: string;
  name: string;
  primary: boolean;
  updated_at: string;
}

export interface NeonInfo {
  project_id: string;
  project: string;
  pg_version: string;
  state: "active" | "idle";
  compute_cu: string;
  storage_mb: number;
  quota_mb: number;
  compute_hrs: number;
  compute_quota_hrs: number;
  branches: string[];
  branch_details?: NeonBranchDetail[];
  region: string;
  url: string;
}

export interface Project {
  id: string;
  link_id?: string;
  name: string;
  pinned: boolean;
  framework: string;
  status: "ready" | "building" | "error";
  runtime_state: "running" | "stopped";
  has_drift: boolean;
  updated_at: string;
  updated_mins: number;
  updated_iso: string;
  domain: string;
  http_code: number;
  latency_ms: number;
  github?: GitHubInfo | null;
  vercel?: VercelInfo | null;
  neon?: NeonInfo | null;
}

export interface UnlinkedRepo {
  id: string;
  full_name: string;
  is_private: boolean;
  default_branch: string;
  head_sha: string;
  commit_msg: string;
  ci_status: "passing" | "failing" | "running" | "none";
  open_prs: number;
  updated_at: string;
  pushed_at: string;
  note: string;
  url: string;
}

export interface UnlinkedDB {
  id: string;
  project_id: string;
  project: string;
  pg_version: string;
  state: "active" | "idle";
  compute_cu: string;
  storage_mb: number;
  quota_mb: number;
  compute_hrs: number;
  compute_quota_hrs: number;
  branches: string[];
  region: string;
  note: string;
  url: string;
}

export interface EventItem {
  time: string;
  timestamp: string;
  kind: "error" | "building" | "web" | "neon" | "github";
  actor: string;
  project: string;
  msg: string;
  url?: string;
}

export interface CatalogOption {
  id: string;
  label: string;
  meta?: string;
}

export interface DiscoveredCatalog {
  vercel_projects: CatalogOption[];
  github_repos: CatalogOption[];
  neon_projects: CatalogOption[];
}

export interface ProjectLink {
  id: string;
  display_name: string;
  vercel_project_id: string;
  github_repo_full_name: string;
  neon_project_id: string;
  custom_domain: string;
  pinned: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface UpsertLinkRequest {
  id?: string;
  display_name: string;
  vercel_project_id: string;
  github_repo_full_name: string;
  neon_project_id: string;
  custom_domain: string;
  pinned?: boolean;
  sort_order?: number;
}

export interface CloudinaryInfo {
  cloud_name: string;
  plan: string;
  last_updated: string;
  credits_used: number;
  credits_limit: number;
  credits_pct: number;
  storage_mb: number;
  bandwidth_mb: number;
  transformations: number;
  resources: number;
  derived_resources: number;
  requests: number;
  url: string;
}

export interface SnapshotMeta {
  demo_mode: boolean;
  cached: boolean;
  project_count: number;
  unlinked_count: number;
}

export interface SnapshotResponse {
  telemetry: Telemetry;
  incidents: Incident[];
  projects: Project[];
  unlinked_repos: UnlinkedRepo[];
  unlinked_dbs: UnlinkedDB[];
  events: EventItem[];
  links: ProjectLink[];
  catalog: DiscoveredCatalog;
  provider_health: ProviderHealthMap;
  cloudinary?: CloudinaryInfo | null;
  meta: SnapshotMeta;
  synced_at: string;
}

export interface ProjectDetailResponse {
  project: Project;
  recent_deployments: DeploymentSummary[];
  neon_branches: NeonBranchDetail[];
}

export interface AuditLogDTO {
  id: string;
  actor_username: string;
  actor_role: string;
  action: string;
  target: string;
  status: "success" | "denied" | "error";
  detail: string;
  ip_address: string;
  created_at: string;
}

export interface HealthPointDTO {
  http_code: number;
  latency_ms: number;
  ok: boolean;
  checked_at: string;
}

export interface ProjectHealthSummaryDTO {
  project_id: string;
  domain: string;
  total_checks: number;
  ok_checks: number;
  uptime_pct: number;
  avg_latency_ms: number;
  recent: HealthPointDTO[];
}

export type ViewTab =
  | "home"
  | "mindmap"
  | "dashboard"
  | "list"
  | "vercel"
  | "github"
  | "neon"
  | "cloudinary"
  | "profile"
  | "admin";

export type MindmapMode = "project" | "platform";
export type MindmapSurface = "dark" | "light";
export type SortKey = "pinned" | "status" | "latency" | "updated";
