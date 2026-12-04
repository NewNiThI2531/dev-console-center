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

CREATE TABLE IF NOT EXISTS project_runtime_states (
  project_id TEXT PRIMARY KEY,
  runtime_state TEXT NOT NULL DEFAULT 'running', -- running | stopped
  last_action TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
