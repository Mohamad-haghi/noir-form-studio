-- Bind every barber-operator identity to exactly one active barber.
-- Existing unscoped operator accounts are deliberately not auto-mapped.
ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS barber_id TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM admin_users
    WHERE role = 'barber_operator' AND barber_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Cannot scope existing barber_operator accounts: assign each account to a barber before applying migration 004.';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_users_barber_id_fkey'
      AND conrelid = 'admin_users'::regclass
  ) THEN
    ALTER TABLE admin_users
      ADD CONSTRAINT admin_users_barber_id_fkey
      FOREIGN KEY (barber_id) REFERENCES barbers(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_users_role_barber_scope_check'
      AND conrelid = 'admin_users'::regclass
  ) THEN
    ALTER TABLE admin_users
      ADD CONSTRAINT admin_users_role_barber_scope_check
      CHECK (
        (role = 'owner_admin' AND barber_id IS NULL)
        OR
        (role = 'barber_operator' AND barber_id IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_admin_users_barber_active
  ON admin_users (barber_id)
  WHERE role = 'barber_operator';

INSERT INTO schema_migrations (version)
VALUES ('004_admin_user_barber_scope')
ON CONFLICT (version) DO NOTHING;
