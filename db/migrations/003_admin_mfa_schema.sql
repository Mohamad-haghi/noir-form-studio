-- MFA persistence foundation. Secrets are encrypted by application code; plaintext TOTP seeds
-- and recovery codes must never be stored in this database.
ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS mfa_secret_ciphertext BYTEA,
  ADD COLUMN IF NOT EXISTS mfa_secret_iv BYTEA,
  ADD COLUMN IF NOT EXISTS mfa_secret_tag BYTEA,
  ADD COLUMN IF NOT EXISTS mfa_enrolled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mfa_last_totp_step BIGINT;

ALTER TABLE admin_sessions
  ADD COLUMN IF NOT EXISTS mfa_verified_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_users_mfa_ciphertext_shape'
  ) THEN
    ALTER TABLE admin_users
      ADD CONSTRAINT admin_users_mfa_ciphertext_shape CHECK (
        (mfa_secret_ciphertext IS NULL AND mfa_secret_iv IS NULL AND mfa_secret_tag IS NULL AND mfa_enrolled_at IS NULL)
        OR
        (mfa_secret_ciphertext IS NOT NULL AND mfa_secret_iv IS NOT NULL AND mfa_secret_tag IS NOT NULL AND mfa_enrolled_at IS NOT NULL)
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS admin_mfa_recovery_codes (
  id UUID PRIMARY KEY,
  admin_user_id UUID NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  code_hash CHAR(64) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  consumed_at TIMESTAMPTZ,
  UNIQUE (admin_user_id, code_hash)
);

CREATE INDEX IF NOT EXISTS idx_admin_mfa_recovery_codes_available
  ON admin_mfa_recovery_codes (admin_user_id, created_at)
  WHERE consumed_at IS NULL;

INSERT INTO schema_migrations (version)
VALUES ('003_admin_mfa_schema')
ON CONFLICT (version) DO NOTHING;
