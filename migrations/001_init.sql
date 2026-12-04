-- Console Center — Complete PostgreSQL Schema (Neon Postgres)
-- Idempotent migration: safe to run multiple times via `npm run db:migrate`

-- 1. Users, Roles (RBAC), and TOTP MFA state
CREATE TABLE IF NOT EXISTS console_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'viewer', -- admin | operator | viewer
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

CREATE INDEX IF NOT EXISTS idx_console_users_role ON console_users (role);

-- 2. Custom Project Links (Vercel <-> GitHub <-> Neon <-> Custom Domain) & Pinned items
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

CREATE INDEX IF NOT EXISTS idx_project_links_vercel ON project_links (vercel_project_id);
CREATE INDEX IF NOT EXISTS idx_project_links_github ON project_links (github_repo_full_name);
CREATE INDEX IF NOT EXISTS idx_project_links_neon ON project_links (neon_project_id);

-- 3. Service Runtime Control State (Stop / Run / Redeploy)
CREATE TABLE IF NOT EXISTS project_runtime_states (
  project_id TEXT PRIMARY KEY,
  runtime_state TEXT NOT NULL DEFAULT 'running', -- running | stopped
  last_action TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Security & Operations Audit Trail
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_username TEXT NOT NULL,
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'success', -- success | denied | error
  detail TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_username);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);

-- 5. Historical Live Website Ping & Uptime Telemetry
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
CREATE INDEX IF NOT EXISTS idx_health_history_checked_at
  ON health_history (checked_at DESC);
