-- Associate each barber-operator identity with exactly one active barber.
-- Existing unassigned operator accounts must be explicitly mapped before this migration can validate.
ALTER TABLE admin_users
  ADD COLUMN IF NOT EXISTS barber_id TEXT REFERENCES barbers(id) ON DELETE RESTRICT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM admin_users
    WHERE (role = 'owner_admin' AND barber_id IS NOT NULL)
       OR (role = 'barber_operator' AND barber_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'admin_users contains role/barber_id mismatches; explicitly map barber_operator accounts and clear owner_admin barber_id values before applying migration 004';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_users_role_barber_scope_check'
      AND conrelid = 'admin_users'::regclass
  ) THEN
    ALTER TABLE admin_users
      ADD CONSTRAINT admin_users_role_barber_scope_check
      CHECK (
        (role = 'owner_admin' AND barber_id IS NULL)
        OR (role = 'barber_operator' AND barber_id IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_admin_users_barber_active
  ON admin_users (barber_id)
  WHERE role = 'barber_operator' AND is_active = TRUE;

INSERT INTO schema_migrations (version)
VALUES ('004_admin_barber_scope')
ON CONFLICT (version) DO NOTHING;
