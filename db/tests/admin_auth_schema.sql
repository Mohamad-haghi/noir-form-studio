-- CI assertions for administrative identity, session and MFA schema.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_users'
  ) THEN RAISE EXCEPTION 'admin_users table is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_sessions'
  ) THEN RAISE EXCEPTION 'admin_sessions table is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_audit_events'
  ) THEN RAISE EXCEPTION 'admin_audit_events table is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_mfa_recovery_codes'
  ) THEN RAISE EXCEPTION 'admin_mfa_recovery_codes table is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'mfa_secret_ciphertext'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_sessions' AND column_name = 'mfa_verified_at'
  ) THEN RAISE EXCEPTION 'MFA columns are missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_users' AND column_name = 'barber_id'
  ) THEN RAISE EXCEPTION 'admin_users.barber_id is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admin_users_role_barber_scope_check'
  ) THEN RAISE EXCEPTION 'admin user barber scope constraint is missing'; END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_admin_users_single_barber_operator') THEN RAISE EXCEPTION 'single shared barber operator index is missing'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'admin_users'::regclass AND contype = 'f'
      AND pg_get_constraintdef(oid) LIKE '%barber_id%barbers%'
  ) THEN RAISE EXCEPTION 'admin_users.barber_id foreign key is missing'; END IF;

  IF EXISTS (SELECT 1 FROM admin_users) THEN
    RAISE EXCEPTION 'CI database must not contain bootstrapped admin accounts';
  END IF;
  IF EXISTS (SELECT 1 FROM admin_sessions) THEN
    RAISE EXCEPTION 'CI database must not contain live admin sessions';
  END IF;
  IF EXISTS (SELECT 1 FROM admin_mfa_recovery_codes) THEN
    RAISE EXCEPTION 'CI database must not contain MFA recovery codes';
  END IF;
END $$;

DO $$
DECLARE
  test_user_id UUID := gen_random_uuid();
  test_session_id UUID := gen_random_uuid();
  test_barber_id TEXT := 'ci-admin-scope-barber';
BEGIN
  INSERT INTO barbers (id, display_name) VALUES (test_barber_id, 'CI Scope Barber');

  INSERT INTO admin_users (
    id, username, username_normalized, password_hash, password_salt, role, barber_id
  ) VALUES (
    test_user_id, 'CI Admin', 'ci-admin', repeat('a', 128), repeat('b', 32), 'barber_operator', NULL
  );

  INSERT INTO admin_sessions (
    id, admin_user_id, token_hash, csrf_token_hash,
    idle_expires_at, absolute_expires_at
  ) VALUES (
    test_session_id, test_user_id, repeat('c', 64), repeat('d', 64),
    NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '8 hours'
  );

  BEGIN
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role, barber_id
    ) VALUES (
      gen_random_uuid(), 'CI Second Operator', 'ci-second-operator',
      repeat('f', 128), repeat('a', 32), 'barber_operator', NULL
    );
    RAISE EXCEPTION 'a second shared barber operator account must be rejected';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
  VALUES (gen_random_uuid(), test_user_id, repeat('e', 64));

  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE id = test_session_id AND admin_user_id = test_user_id
  ) THEN RAISE EXCEPTION 'admin session foreign key test failed'; END IF;

  DELETE FROM admin_users WHERE id = test_user_id;
  DELETE FROM barbers WHERE id = test_barber_id;
END $$;
