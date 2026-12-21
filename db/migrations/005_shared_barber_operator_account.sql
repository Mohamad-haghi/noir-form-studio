-- Replace per-barber operator identities with one salon-wide shared operator login.
-- The shared operator identity is intentionally not attached to either barber profile.
DO $$
BEGIN
  IF (
    SELECT COUNT(*) FROM admin_users WHERE role = 'barber_operator'
  ) > 1 THEN
    RAISE EXCEPTION 'Multiple barber_operator accounts exist; consolidate to one shared salon operator account before migration 005';
  END IF;
END $$;

ALTER TABLE admin_users
  DROP CONSTRAINT IF EXISTS admin_users_role_barber_scope_check;

-- The shared operator identity is salon-wide, never attached to an individual barber.
UPDATE admin_users
SET barber_id = NULL
WHERE role = 'barber_operator' AND barber_id IS NOT NULL;

ALTER TABLE admin_users
  ADD CONSTRAINT admin_users_role_barber_scope_check
  CHECK (
    (role = 'owner_admin' AND barber_id IS NULL)
    OR (role = 'barber_operator' AND barber_id IS NULL)
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_single_barber_operator
  ON admin_users (role)
  WHERE role = 'barber_operator';

INSERT INTO schema_migrations (version)
VALUES ('005_shared_barber_operator_account')
ON CONFLICT (version) DO NOTHING;
