import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import type {
  AuditLogDTO,
  HealthPointDTO,
  ProjectHealthSummaryDTO,
  ProjectLink,
  UpsertLinkRequest,
  UserProfileDTO,
  UserRole,
} from "@/types/console";
import { getServerConfig } from "./config";
import { hashPassword } from "./password";

export interface ConsoleUserRecord {
  id: string;
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  active: boolean;
  password_hash: string;
  totp_enabled: boolean;
  totp_secret_enc: string;
  pending_secret_enc: string;
  last_used_step: number;
  recovery_code_hashes: string[];
  failed_attempts: number;
  locked_until: string | null;
  enrolled_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectRuntimeRecord {
  project_id: string;
  runtime_state: "running" | "stopped";
  last_action: string;
  updated_by: string;
  updated_at: string;
}

export function toUserDTO(u: ConsoleUserRecord): UserProfileDTO {
  return {
    id: u.id,
    username: u.username,
    display_name: u.display_name,
    email: u.email,
    role: u.role,
    active: u.active,
    totp_enabled: u.totp_enabled,
    remaining_recovery_codes: Array.isArray(u.recovery_code_hashes)
      ? u.recovery_code_hashes.length
      : 0,
    enrolled_at: u.enrolled_at,
    last_login_at: u.last_login_at,
    created_at: u.created_at,
    updated_at: u.updated_at,
  };
}

export interface CreateUserInput {
  username: string;
  display_name: string;
  email: string;
  role: UserRole;
  password: string;
  active?: boolean;
}

export interface AuditLogInput {
  actor_username: string;
  actor_role: string;
  action: string;
  target?: string;
  status?: "success" | "denied" | "error";
  detail?: string;
  ip_address?: string;
}

export interface HealthSampleInput {
  project_id: string;
  domain: string;
  http_code: number;
  latency_ms: number;
  ok: boolean;
  checked_at?: string;
}

export interface ConsoleStore {
  driver: string;

  // Project links & pins
  listLinks(): Promise<ProjectLink[]>;
  upsertLink(req: UpsertLinkRequest): Promise<ProjectLink>;
  deleteLink(id: string): Promise<void>;
  setPinned(
    projectId: string,
    pinned: boolean | undefined,
    defaultPinned: boolean
  ): Promise<boolean>;
  getPinOverride(projectId: string): Promise<boolean | undefined>;
  listPinOverrides(): Promise<Map<string, boolean>>;

  // Project runtime actions (stop / run / redeploy)
  listRuntimeStates(): Promise<Map<string, ProjectRuntimeRecord>>;
  setRuntimeState(
    projectId: string,
    state: "running" | "stopped",
    lastAction: string,
    updatedBy: string
  ): Promise<ProjectRuntimeRecord>;

  // Multi-user RBAC & TOTP MFA
  ensureBootstrapAdmin(): Promise<void>;
  listUsers(): Promise<ConsoleUserRecord[]>;
  getUserById(id: string): Promise<ConsoleUserRecord | null>;
  getUserByUsername(username: string): Promise<ConsoleUserRecord | null>;
  createUser(input: CreateUserInput): Promise<ConsoleUserRecord>;
  saveUser(record: ConsoleUserRecord): Promise<ConsoleUserRecord>;
  deleteUser(id: string): Promise<void>;

  // Security & Operations Audit Trail
  appendAuditLog(input: AuditLogInput): Promise<AuditLogDTO>;
  listAuditLogs(limit?: number): Promise<AuditLogDTO[]>;

  // Health & Uptime History
  recordHealthSamples(samples: HealthSampleInput[]): Promise<void>;
  getHealthSummaries(hours?: number): Promise<ProjectHealthSummaryDTO[]>;
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeRole(raw?: string): UserRole {
  if (raw === "admin" || raw === "operator" || raw === "viewer") return raw;
  return "viewer";
}

// ---------- Neon PostgreSQL Store ----------

function normalizePgConnectionString(raw: string): string {
  if (!raw || raw.includes("uselibpqcompat=")) return raw;
  return raw.replace(
    /([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/i,
    "$1verify-full"
  );
}

class PostgresStore implements ConsoleStore {
  driver = "postgres";
  private pool: Pool;
  private initPromise: Promise<void> | null = null;
  private bootstrapDone = false;

  constructor(databaseUrl: string) {
    const normalizedUrl = normalizePgConnectionString(databaseUrl);
    this.pool = new Pool({
      connectionString: normalizedUrl,
      max: 5,
      connectionTimeoutMillis: 5000,
      ssl: normalizedUrl.includes("localhost")
        ? undefined
        : { rejectUnauthorized: false },
    });
  }

  private get initialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initSchema().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async initSchema(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS project_links (
        id TEXT PRIMARY KEY,
        display_name TEXT NOT NULL DEFAULT '',
        vercel_project_id TEXT NOT NULL DEFAULT '',
        github_repo_full_name TEXT NOT NULL DEFAULT '',
        neon_project_id TEXT NOT NULL DEFAULT '',
        custom_domain TEXT NOT NULL DEFAULT '',
        pinned BOOLEAN NOT NULL DEFAULT FALSE,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS console_users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'viewer',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        password_hash TEXT NOT NULL,
        totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        totp_secret_enc TEXT NOT NULL DEFAULT '',
        pending_secret_enc TEXT NOT NULL DEFAULT '',
        last_used_step BIGINT NOT NULL DEFAULT 0,
        recovery_code_hashes JSONB NOT NULL DEFAULT '[]'::jsonb,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ NULL,
        enrolled_at TIMESTAMPTZ NULL,
        last_login_at TIMESTAMPTZ NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS project_runtime_states (
        project_id TEXT PRIMARY KEY,
        runtime_state TEXT NOT NULL DEFAULT 'running',
        last_action TEXT NOT NULL DEFAULT '',
        updated_by TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_username TEXT NOT NULL,
        actor_role TEXT NOT NULL DEFAULT 'system',
        action TEXT NOT NULL,
        target TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'success',
        detail TEXT NOT NULL DEFAULT '',
        ip_address TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
      CREATE TABLE IF NOT EXISTS health_history (
        id BIGSERIAL PRIMARY KEY,
        project_id TEXT NOT NULL,
        domain TEXT NOT NULL,
        http_code INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL,
        ok BOOLEAN NOT NULL,
        checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_health_history_project_time
        ON health_history (project_id, checked_at DESC);
    `);
  }

  private mapUserRow(r: Record<string, unknown>): ConsoleUserRecord {
    return {
      id: String(r.id),
      username: String(r.username),
      display_name: String(r.display_name || ""),
      email: String(r.email || ""),
      role: normalizeRole(String(r.role || "viewer")),
      active: Boolean(r.active),
      password_hash: String(r.password_hash || ""),
      totp_enabled: Boolean(r.totp_enabled),
      totp_secret_enc: String(r.totp_secret_enc || ""),
      pending_secret_enc: String(r.pending_secret_enc || ""),
      last_used_step: Number(r.last_used_step) || 0,
      recovery_code_hashes: Array.isArray(r.recovery_code_hashes)
        ? (r.recovery_code_hashes as string[])
        : [],
      failed_attempts: Number(r.failed_attempts) || 0,
      locked_until: r.locked_until
        ? new Date(String(r.locked_until)).toISOString()
        : null,
      enrolled_at: r.enrolled_at
        ? new Date(String(r.enrolled_at)).toISOString()
        : null,
      last_login_at: r.last_login_at
        ? new Date(String(r.last_login_at)).toISOString()
        : null,
      created_at: new Date(String(r.created_at)).toISOString(),
      updated_at: new Date(String(r.updated_at)).toISOString(),
    };
  }

  async ensureBootstrapAdmin(): Promise<void> {
    if (this.bootstrapDone) return;
    await this.initialized;
    const { rows } = await this.pool.query(
      `SELECT COUNT(*)::int AS cnt FROM console_users WHERE role = 'admin'`
    );
    if ((rows[0]?.cnt || 0) > 0) {
      this.bootstrapDone = true;
      return;
    }

    const cfg = getServerConfig();
    if (!cfg.consoleUsername || !cfg.consolePassword) return;

    const username = normalizeUsername(cfg.consoleUsername);
    const now = new Date().toISOString();
    await this.pool.query(
      `
      INSERT INTO console_users (
        id, username, display_name, email, role, active, password_hash,
        totp_enabled, totp_secret_enc, pending_secret_enc, last_used_step,
        recovery_code_hashes, failed_attempts, created_at, updated_at
      )
      VALUES ($1,$2,$3,$4,'admin',TRUE,$5,FALSE,'','',0,'[]'::jsonb,0,$6,$6)
      ON CONFLICT (username) DO NOTHING
      `,
      [
        newId("usr"),
        username,
        cfg.consoleUsername,
        "",
        hashPassword(cfg.consolePassword),
        now,
      ]
    );
    this.bootstrapDone = true;
  }

  async listUsers(): Promise<ConsoleUserRecord[]> {
    await this.ensureBootstrapAdmin();
    const { rows } = await this.pool.query(
      `SELECT * FROM console_users ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'operator' THEN 1 ELSE 2 END, created_at ASC`
    );
    return rows.map((r) => this.mapUserRow(r));
  }

  async getUserById(id: string): Promise<ConsoleUserRecord | null> {
    await this.ensureBootstrapAdmin();
    const { rows } = await this.pool.query(
      `SELECT * FROM console_users WHERE id = $1 LIMIT 1`,
      [id]
    );
    return rows.length ? this.mapUserRow(rows[0]) : null;
  }

  async getUserByUsername(username: string): Promise<ConsoleUserRecord | null> {
    await this.ensureBootstrapAdmin();
    const { rows } = await this.pool.query(
      `SELECT * FROM console_users WHERE username = $1 LIMIT 1`,
      [normalizeUsername(username)]
    );
    return rows.length ? this.mapUserRow(rows[0]) : null;
  }

  async createUser(input: CreateUserInput): Promise<ConsoleUserRecord> {
    await this.ensureBootstrapAdmin();
    const username = normalizeUsername(input.username);
    const now = new Date().toISOString();
    const id = newId("usr");
    const { rows } = await this.pool.query(
      `
      INSERT INTO console_users (
        id, username, display_name, email, role, active, password_hash,
        totp_enabled, totp_secret_enc, pending_secret_enc, last_used_step,
        recovery_code_hashes, failed_attempts, created_at, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,FALSE,'','',0,'[]'::jsonb,0,$8,$8)
      RETURNING *
      `,
      [
        id,
        username,
        input.display_name.trim() || username,
        input.email.trim(),
        normalizeRole(input.role),
        input.active !== false,
        hashPassword(input.password),
        now,
      ]
    );
    return this.mapUserRow(rows[0]);
  }

  async saveUser(record: ConsoleUserRecord): Promise<ConsoleUserRecord> {
    await this.ensureBootstrapAdmin();
    const now = new Date().toISOString();
    const { rows } = await this.pool.query(
      `
      UPDATE console_users SET
        username = $2,
        display_name = $3,
        email = $4,
        role = $5,
        active = $6,
        password_hash = $7,
        totp_enabled = $8,
        totp_secret_enc = $9,
        pending_secret_enc = $10,
        last_used_step = $11,
        recovery_code_hashes = $12::jsonb,
        failed_attempts = $13,
        locked_until = $14,
        enrolled_at = $15,
        last_login_at = $16,
        updated_at = $17
      WHERE id = $1
      RETURNING *
      `,
      [
        record.id,
        normalizeUsername(record.username),
        record.display_name.trim(),
        record.email.trim(),
        normalizeRole(record.role),
        record.active,
        record.password_hash,
        record.totp_enabled,
        record.totp_secret_enc,
        record.pending_secret_enc,
        record.last_used_step,
        JSON.stringify(record.recovery_code_hashes || []),
        record.failed_attempts,
        record.locked_until,
        record.enrolled_at,
        record.last_login_at,
        now,
      ]
    );
    if (!rows.length) throw new Error("user not found");
    return this.mapUserRow(rows[0]);
  }

  async deleteUser(id: string): Promise<void> {
    await this.ensureBootstrapAdmin();
    const res = await this.pool.query(`DELETE FROM console_users WHERE id = $1`, [
      id,
    ]);
    if (!res.rowCount) throw new Error("user not found");
  }

  async listLinks(): Promise<ProjectLink[]> {
    await this.initialized;
    const { rows } = await this.pool.query(`
      SELECT id, display_name, vercel_project_id, github_repo_full_name, neon_project_id,
             custom_domain, pinned, sort_order, created_at, updated_at
      FROM project_links
      ORDER BY sort_order ASC, created_at ASC
    `);
    return rows.map((r) => ({
      id: r.id,
      display_name: r.display_name,
      vercel_project_id: r.vercel_project_id,
      github_repo_full_name: r.github_repo_full_name,
      neon_project_id: r.neon_project_id,
      custom_domain: r.custom_domain,
      pinned: Boolean(r.pinned),
      sort_order: Number(r.sort_order) || 0,
      created_at: new Date(r.created_at).toISOString(),
      updated_at: new Date(r.updated_at).toISOString(),
    }));
  }

  async upsertLink(req: UpsertLinkRequest): Promise<ProjectLink> {
    await this.initialized;
    const id = req.id?.trim() || newId("lnk");
    const hasPinned = req.pinned !== undefined;
    const now = new Date().toISOString();

    const { rows } = await this.pool.query(
      `
      INSERT INTO project_links (
        id, display_name, vercel_project_id, github_repo_full_name, neon_project_id,
        custom_domain, pinned, sort_order, created_at, updated_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        vercel_project_id = EXCLUDED.vercel_project_id,
        github_repo_full_name = EXCLUDED.github_repo_full_name,
        neon_project_id = EXCLUDED.neon_project_id,
        custom_domain = EXCLUDED.custom_domain,
        pinned = CASE WHEN $10 THEN EXCLUDED.pinned ELSE project_links.pinned END,
        sort_order = EXCLUDED.sort_order,
        updated_at = EXCLUDED.updated_at
      RETURNING id, display_name, vercel_project_id, github_repo_full_name, neon_project_id,
                custom_domain, pinned, sort_order, created_at, updated_at
      `,
      [
        id,
        (req.display_name || "").trim(),
        (req.vercel_project_id || "").trim(),
        (req.github_repo_full_name || "").trim(),
        (req.neon_project_id || "").trim(),
        (req.custom_domain || "").trim(),
        Boolean(req.pinned),
        req.sort_order || 0,
        now,
        hasPinned,
      ]
    );
    const r = rows[0];
    return {
      id: r.id,
      display_name: r.display_name,
      vercel_project_id: r.vercel_project_id,
      github_repo_full_name: r.github_repo_full_name,
      neon_project_id: r.neon_project_id,
      custom_domain: r.custom_domain,
      pinned: Boolean(r.pinned),
      sort_order: Number(r.sort_order) || 0,
      created_at: new Date(r.created_at).toISOString(),
      updated_at: new Date(r.updated_at).toISOString(),
    };
  }

  async deleteLink(id: string): Promise<void> {
    await this.initialized;
    const res = await this.pool.query(
      `DELETE FROM project_links WHERE id = $1`,
      [id]
    );
    if (!res.rowCount) throw new Error("link not found");
  }

  async setPinned(
    projectId: string,
    pinned: boolean | undefined,
    defaultPinned: boolean
  ): Promise<boolean> {
    await this.initialized;
    const links = await this.listLinks();
    const existing = links.find(
      (l) =>
        l.id === projectId ||
        l.vercel_project_id === projectId ||
        l.github_repo_full_name.toLowerCase() === projectId.toLowerCase()
    );

    if (existing) {
      const next = pinned !== undefined ? pinned : !existing.pinned;
      await this.pool.query(
        `UPDATE project_links SET pinned = $1, updated_at = NOW() WHERE id = $2`,
        [next, existing.id]
      );
      return next;
    }

    const next = pinned !== undefined ? pinned : !defaultPinned;
    await this.upsertLink({
      id: projectId,
      display_name: "",
      vercel_project_id: projectId,
      github_repo_full_name: "",
      neon_project_id: "",
      custom_domain: "",
      pinned: next,
    });
    return next;
  }

  async getPinOverride(projectId: string): Promise<boolean | undefined> {
    await this.initialized;
    const { rows } = await this.pool.query(
      `SELECT pinned FROM project_links WHERE id = $1 OR vercel_project_id = $1 LIMIT 1`,
      [projectId]
    );
    if (!rows.length) return undefined;
    return Boolean(rows[0].pinned);
  }

  async listPinOverrides(): Promise<Map<string, boolean>> {
    // Postgres stores all pin overrides directly in project_links, which listLinks() already loads.
    return new Map();
  }

  async listRuntimeStates(): Promise<Map<string, ProjectRuntimeRecord>> {
    await this.initialized;
    const { rows } = await this.pool.query(
      `SELECT project_id, runtime_state, last_action, updated_by, updated_at FROM project_runtime_states`
    );
    const map = new Map<string, ProjectRuntimeRecord>();
    for (const r of rows) {
      map.set(r.project_id, {
        project_id: r.project_id,
        runtime_state: r.runtime_state === "stopped" ? "stopped" : "running",
        last_action: r.last_action || "",
        updated_by: r.updated_by || "",
        updated_at: new Date(r.updated_at).toISOString(),
      });
    }
    return map;
  }

  async setRuntimeState(
    projectId: string,
    state: "running" | "stopped",
    lastAction: string,
    updatedBy: string
  ): Promise<ProjectRuntimeRecord> {
    await this.initialized;
    const now = new Date().toISOString();
    await this.pool.query(
      `
      INSERT INTO project_runtime_states (project_id, runtime_state, last_action, updated_by, updated_at)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (project_id) DO UPDATE SET
        runtime_state = EXCLUDED.runtime_state,
        last_action = EXCLUDED.last_action,
        updated_by = EXCLUDED.updated_by,
        updated_at = EXCLUDED.updated_at
      `,
      [projectId, state, lastAction, updatedBy, now]
    );
    return {
      project_id: projectId,
      runtime_state: state,
      last_action: lastAction,
      updated_by: updatedBy,
      updated_at: now,
    };
  }

  async appendAuditLog(input: AuditLogInput): Promise<AuditLogDTO> {
    await this.initialized;
    const id = newId("aud");
    const now = new Date().toISOString();
    const status = input.status || "success";
    await this.pool.query(
      `
      INSERT INTO audit_logs (id, actor_username, actor_role, action, target, status, detail, ip_address, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      `,
      [
        id,
        input.actor_username || "system",
        input.actor_role || "system",
        input.action,
        input.target || "",
        status,
        input.detail || "",
        input.ip_address || "",
        now,
      ]
    );
    return {
      id,
      actor_username: input.actor_username || "system",
      actor_role: input.actor_role || "system",
      action: input.action,
      target: input.target || "",
      status,
      detail: input.detail || "",
      ip_address: input.ip_address || "",
      created_at: now,
    };
  }

  async listAuditLogs(limit = 200): Promise<AuditLogDTO[]> {
    await this.initialized;
    const capped = Math.min(Math.max(limit, 1), 500);
    const { rows } = await this.pool.query(
      `SELECT id, actor_username, actor_role, action, target, status, detail, ip_address, created_at
       FROM audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [capped]
    );
    return rows.map((r) => ({
      id: r.id,
      actor_username: r.actor_username,
      actor_role: r.actor_role,
      action: r.action,
      target: r.target,
      status:
        r.status === "denied" || r.status === "error" ? r.status : "success",
      detail: r.detail,
      ip_address: r.ip_address,
      created_at: new Date(r.created_at).toISOString(),
    }));
  }

  async recordHealthSamples(samples: HealthSampleInput[]): Promise<void> {
    if (!samples.length) return;
    await this.initialized;
    const now = new Date().toISOString();
    for (const s of samples) {
      await this.pool.query(
        `INSERT INTO health_history (project_id, domain, http_code, latency_ms, ok, checked_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          s.project_id,
          s.domain,
          s.http_code,
          s.latency_ms,
          s.ok,
          s.checked_at || now,
        ]
      );
    }
    // Keep last 7 days only to keep free-tier storage lean
    await this.pool.query(
      `DELETE FROM health_history WHERE checked_at < NOW() - INTERVAL '7 days'`
    );
  }

  async getHealthSummaries(hours = 24): Promise<ProjectHealthSummaryDTO[]> {
    await this.initialized;
    const h = Math.min(Math.max(hours, 1), 168);
    const { rows } = await this.pool.query(
      `SELECT project_id, domain, http_code, latency_ms, ok, checked_at
       FROM health_history
       WHERE checked_at >= NOW() - ($1::text || ' hours')::interval
       ORDER BY checked_at ASC`,
      [String(h)]
    );
    return summarizeHealthRows(
      rows.map((r) => ({
        project_id: String(r.project_id),
        domain: String(r.domain),
        http_code: Number(r.http_code) || 0,
        latency_ms: Number(r.latency_ms) || 0,
        ok: Boolean(r.ok),
        checked_at: new Date(r.checked_at).toISOString(),
      }))
    );
  }
}

// ---------- Local JSON / In-Memory Fallback Store ----------

interface LegacyAuthState {
  username: string;
  totp_enabled: boolean;
  totp_secret_enc: string;
  pending_secret_enc: string;
  last_used_step: number;
  recovery_code_hashes: string[];
  failed_attempts: number;
  locked_until: string | null;
  enrolled_at: string | null;
}

interface LocalHealthRow {
  project_id: string;
  domain: string;
  http_code: number;
  latency_ms: number;
  ok: boolean;
  checked_at: string;
}

function summarizeHealthRows(rows: LocalHealthRow[]): ProjectHealthSummaryDTO[] {
  const byProject = new Map<string, LocalHealthRow[]>();
  for (const r of rows) {
    const arr = byProject.get(r.project_id) || [];
    arr.push(r);
    byProject.set(r.project_id, arr);
  }

  const out: ProjectHealthSummaryDTO[] = [];
  for (const [projectId, list] of byProject.entries()) {
    const total = list.length;
    const okChecks = list.filter((x) => x.ok).length;
    const avgLatency =
      total > 0
        ? Math.round(list.reduce((s, x) => s + x.latency_ms, 0) / total)
        : 0;
    const recent: HealthPointDTO[] = list.slice(-48).map((x) => ({
      http_code: x.http_code,
      latency_ms: x.latency_ms,
      ok: x.ok,
      checked_at: x.checked_at,
    }));
    out.push({
      project_id: projectId,
      domain: list[list.length - 1]?.domain || "",
      total_checks: total,
      ok_checks: okChecks,
      uptime_pct: total > 0 ? Math.round((okChecks / total) * 1000) / 10 : 100,
      avg_latency_ms: avgLatency,
      recent,
    });
  }
  return out;
}

interface LocalStateFile {
  links: Record<string, ProjectLink>;
  pins: Record<string, boolean>;
  users: Record<string, ConsoleUserRecord>;
  runtimeStates: Record<string, ProjectRuntimeRecord>;
  auditLogs: AuditLogDTO[];
  healthHistory: LocalHealthRow[];
  auth?: Record<string, LegacyAuthState>;
}

class LocalFileStore implements ConsoleStore {
  driver = "file-memory";
  private filePath: string;
  private state: LocalStateFile = {
    links: {},
    pins: {},
    users: {},
    runtimeStates: {},
    auditLogs: [],
    healthHistory: [],
  };

  constructor(filePath: string) {
    this.filePath = path.isAbsolute(filePath)
      ? filePath
      : path.join(process.cwd(), filePath);
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) {
        this.state = {
          links: {},
          pins: {},
          users: {},
          runtimeStates: {},
          auditLogs: [],
          healthHistory: [],
        };
        return;
      }
      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Partial<LocalStateFile>;
      this.state = {
        links: parsed.links || {},
        pins: parsed.pins || {},
        users: parsed.users || {},
        runtimeStates: parsed.runtimeStates || {},
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        healthHistory: Array.isArray(parsed.healthHistory)
          ? parsed.healthHistory
          : [],
        auth: parsed.auth,
      };
    } catch {
      this.state = {
        links: {},
        pins: {},
        users: {},
        runtimeStates: {},
        auditLogs: [],
        healthHistory: [],
      };
    }
  }

  private persist(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), {
        mode: 0o600,
      });
    } catch {
      // Serverless read-only filesystem: keep in-memory state
    }
  }

  async ensureBootstrapAdmin(): Promise<void> {
    this.load();
    const existingAdmins = Object.values(this.state.users).filter(
      (u) => u.role === "admin"
    );
    if (existingAdmins.length > 0) return;

    const cfg = getServerConfig();
    if (!cfg.consoleUsername || !cfg.consolePassword) return;

    const username = normalizeUsername(cfg.consoleUsername);
    const legacy = this.state.auth?.[username];
    const now = new Date().toISOString();
    const id = newId("usr");

    this.state.users[id] = {
      id,
      username,
      display_name: cfg.consoleUsername,
      email: "",
      role: "admin",
      active: true,
      password_hash: hashPassword(cfg.consolePassword),
      totp_enabled: Boolean(legacy?.totp_enabled),
      totp_secret_enc: legacy?.totp_secret_enc || "",
      pending_secret_enc: legacy?.pending_secret_enc || "",
      last_used_step: legacy?.last_used_step || 0,
      recovery_code_hashes: legacy?.recovery_code_hashes || [],
      failed_attempts: 0,
      locked_until: null,
      enrolled_at: legacy?.enrolled_at || null,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    };
    delete this.state.auth;
    this.persist();
  }

  async listUsers(): Promise<ConsoleUserRecord[]> {
    await this.ensureBootstrapAdmin();
    const rank = (r: UserRole) => (r === "admin" ? 0 : r === "operator" ? 1 : 2);
    return Object.values(this.state.users).sort((a, b) => {
      if (rank(a.role) !== rank(b.role)) return rank(a.role) - rank(b.role);
      return a.created_at.localeCompare(b.created_at);
    });
  }

  async getUserById(id: string): Promise<ConsoleUserRecord | null> {
    await this.ensureBootstrapAdmin();
    return this.state.users[id] || null;
  }

  async getUserByUsername(username: string): Promise<ConsoleUserRecord | null> {
    await this.ensureBootstrapAdmin();
    const key = normalizeUsername(username);
    return (
      Object.values(this.state.users).find((u) => u.username === key) || null
    );
  }

  async createUser(input: CreateUserInput): Promise<ConsoleUserRecord> {
    await this.ensureBootstrapAdmin();
    const username = normalizeUsername(input.username);
    if (Object.values(this.state.users).some((u) => u.username === username)) {
      throw new Error("Username นี้ถูกใช้งานแล้ว");
    }
    const now = new Date().toISOString();
    const id = newId("usr");
    const rec: ConsoleUserRecord = {
      id,
      username,
      display_name: input.display_name.trim() || username,
      email: input.email.trim(),
      role: normalizeRole(input.role),
      active: input.active !== false,
      password_hash: hashPassword(input.password),
      totp_enabled: false,
      totp_secret_enc: "",
      pending_secret_enc: "",
      last_used_step: 0,
      recovery_code_hashes: [],
      failed_attempts: 0,
      locked_until: null,
      enrolled_at: null,
      last_login_at: null,
      created_at: now,
      updated_at: now,
    };
    this.state.users[id] = rec;
    this.persist();
    return rec;
  }

  async saveUser(record: ConsoleUserRecord): Promise<ConsoleUserRecord> {
    await this.ensureBootstrapAdmin();
    if (!this.state.users[record.id]) throw new Error("user not found");
    const normalized = normalizeUsername(record.username);
    const conflict = Object.values(this.state.users).find(
      (u) => u.username === normalized && u.id !== record.id
    );
    if (conflict) throw new Error("Username นี้ถูกใช้งานแล้ว");

    const updated: ConsoleUserRecord = {
      ...record,
      username: normalized,
      display_name: record.display_name.trim() || normalized,
      email: record.email.trim(),
      role: normalizeRole(record.role),
      updated_at: new Date().toISOString(),
    };
    this.state.users[record.id] = updated;
    this.persist();
    return updated;
  }

  async deleteUser(id: string): Promise<void> {
    await this.ensureBootstrapAdmin();
    if (!this.state.users[id]) throw new Error("user not found");
    delete this.state.users[id];
    this.persist();
  }

  async listLinks(): Promise<ProjectLink[]> {
    this.load();
    return Object.values(this.state.links).sort((a, b) => {
      if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
      return a.created_at.localeCompare(b.created_at);
    });
  }

  async upsertLink(req: UpsertLinkRequest): Promise<ProjectLink> {
    this.load();
    const now = new Date().toISOString();
    const id = req.id?.trim() || newId("lnk");
    const prev = this.state.links[id];

    const link: ProjectLink = {
      id,
      display_name: (req.display_name || "").trim(),
      vercel_project_id: (req.vercel_project_id || "").trim(),
      github_repo_full_name: (req.github_repo_full_name || "").trim(),
      neon_project_id: (req.neon_project_id || "").trim(),
      custom_domain: (req.custom_domain || "").trim(),
      pinned: req.pinned !== undefined ? req.pinned : prev?.pinned || false,
      sort_order: req.sort_order || 0,
      created_at: prev?.created_at || now,
      updated_at: now,
    };

    this.state.links[id] = link;
    this.persist();
    return link;
  }

  async deleteLink(id: string): Promise<void> {
    this.load();
    if (!this.state.links[id]) throw new Error("link not found");
    delete this.state.links[id];
    this.persist();
  }

  async setPinned(
    projectId: string,
    pinned: boolean | undefined,
    defaultPinned: boolean
  ): Promise<boolean> {
    this.load();
    for (const [id, l] of Object.entries(this.state.links)) {
      if (
        l.id === projectId ||
        l.vercel_project_id === projectId ||
        l.github_repo_full_name.toLowerCase() === projectId.toLowerCase()
      ) {
        const next = pinned !== undefined ? pinned : !l.pinned;
        this.state.links[id] = {
          ...l,
          pinned: next,
          updated_at: new Date().toISOString(),
        };
        this.state.pins[projectId] = next;
        this.persist();
        return next;
      }
    }

    const cur =
      projectId in this.state.pins ? this.state.pins[projectId] : defaultPinned;
    const next = pinned !== undefined ? pinned : !cur;
    this.state.pins[projectId] = next;
    this.persist();
    return next;
  }

  async getPinOverride(projectId: string): Promise<boolean | undefined> {
    this.load();
    return projectId in this.state.pins ? this.state.pins[projectId] : undefined;
  }

  async listPinOverrides(): Promise<Map<string, boolean>> {
    this.load();
    return new Map(Object.entries(this.state.pins || {}));
  }

  async listRuntimeStates(): Promise<Map<string, ProjectRuntimeRecord>> {
    this.load();
    return new Map(Object.entries(this.state.runtimeStates || {}));
  }

  async setRuntimeState(
    projectId: string,
    state: "running" | "stopped",
    lastAction: string,
    updatedBy: string
  ): Promise<ProjectRuntimeRecord> {
    this.load();
    const rec: ProjectRuntimeRecord = {
      project_id: projectId,
      runtime_state: state,
      last_action: lastAction,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    };
    this.state.runtimeStates[projectId] = rec;
    this.persist();
    return rec;
  }

  async appendAuditLog(input: AuditLogInput): Promise<AuditLogDTO> {
    this.load();
    const rec: AuditLogDTO = {
      id: newId("aud"),
      actor_username: input.actor_username || "system",
      actor_role: input.actor_role || "system",
      action: input.action,
      target: input.target || "",
      status: input.status || "success",
      detail: input.detail || "",
      ip_address: input.ip_address || "",
      created_at: new Date().toISOString(),
    };
    this.state.auditLogs.unshift(rec);
    if (this.state.auditLogs.length > 500) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    }
    this.persist();
    return rec;
  }

  async listAuditLogs(limit = 200): Promise<AuditLogDTO[]> {
    this.load();
    const capped = Math.min(Math.max(limit, 1), 500);
    return this.state.auditLogs.slice(0, capped);
  }

  async recordHealthSamples(samples: HealthSampleInput[]): Promise<void> {
    if (!samples.length) return;
    this.load();
    const now = new Date().toISOString();
    for (const s of samples) {
      this.state.healthHistory.push({
        project_id: s.project_id,
        domain: s.domain,
        http_code: s.http_code,
        latency_ms: s.latency_ms,
        ok: s.ok,
        checked_at: s.checked_at || now,
      });
    }
    if (this.state.healthHistory.length > 1500) {
      this.state.healthHistory = this.state.healthHistory.slice(-1500);
    }
    this.persist();
  }

  async getHealthSummaries(hours = 24): Promise<ProjectHealthSummaryDTO[]> {
    this.load();
    const cutoff = Date.now() - Math.min(Math.max(hours, 1), 168) * 3600_000;
    const filtered = this.state.healthHistory.filter(
      (r) => new Date(r.checked_at).getTime() >= cutoff
    );
    return summarizeHealthRows(filtered);
  }
}

const globalForStore = globalThis as unknown as {
  __devconsoleStoreV3?: ConsoleStore;
};

export function getStore(): ConsoleStore {
  const cached = globalForStore.__devconsoleStoreV3;
  if (
    cached &&
    typeof cached.getUserByUsername === "function" &&
    typeof cached.appendAuditLog === "function" &&
    typeof cached.getHealthSummaries === "function"
  ) {
    return cached;
  }
  const cfg = getServerConfig();
  const instance: ConsoleStore = cfg.databaseUrl
    ? new PostgresStore(cfg.databaseUrl)
    : new LocalFileStore(cfg.stateStoreFile);
  globalForStore.__devconsoleStoreV3 = instance;
  return instance;
}
