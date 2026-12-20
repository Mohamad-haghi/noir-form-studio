-- Administrative identity, session, login throttling and audit schema.
-- No account, password, session, IP address or customer data is seeded here.

CREATE TABLE IF NOT EXISTS admin_users (
  id UUID PRIMARY KEY,
  username TEXT NOT NULL,
  username_normalized TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_algorithm TEXT NOT NULL DEFAULT 'scrypt',
  password_params JSONB NOT NULL DEFAULT '{"N":16384,"r":8,"p":1,"keyLength":64}'::jsonb,
  role TEXT NOT NULL CHECK (role IN ('owner_admin', 'barber_operator')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ,
  CHECK (length(username_normalized) BETWEEN 3 AND 64),
  CHECK (password_algorithm = 'scrypt')
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id UUID PRIMARY KEY,
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  csrf_token_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  idle_expires_at TIMESTAMPTZ NOT NULL,
  absolute_expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  CHECK (idle_expires_at <= absolute_expires_at),
  CHECK (absolute_expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_active
  ON admin_sessions (admin_user_id, absolute_expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  username_hash CHAR(64) NOT NULL,
  window_start_utc TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 1 CHECK (attempts BETWEEN 1 AND 10),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (username_hash, window_start_utc),
  CHECK (expires_at > window_start_utc)
);

CREATE INDEX IF NOT EXISTS idx_admin_login_attempts_expiry
  ON admin_login_attempts (expires_at);

CREATE TABLE IF NOT EXISTS admin_audit_events (
  id UUID PRIMARY KEY,
  admin_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (length(action) BETWEEN 1 AND 80),
  CHECK (length(entity_type) <= 80),
  CHECK (length(entity_id) <= 128)
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_events_created
  ON admin_audit_events (created_at DESC);

INSERT INTO schema_migrations (version)
VALUES ('002_admin_auth_schema')
ON CONFLICT (version) DO NOTHING;
