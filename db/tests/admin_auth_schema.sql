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
  test_barber_id TEXT;
BEGIN
  SELECT id INTO test_barber_id FROM barbers WHERE is_active = TRUE ORDER BY id LIMIT 1;
  IF test_barber_id IS NULL THEN RAISE EXCEPTION 'An active barber is required for admin scope schema tests'; END IF;

  INSERT INTO admin_users (
    id, username, username_normalized, password_hash, password_salt, role, barber_id
  ) VALUES (
    test_user_id, 'CI Admin', 'ci-admin', repeat('a', 128), repeat('b', 32), 'barber_operator', test_barber_id
  );

  INSERT INTO admin_sessions (
    id, admin_user_id, token_hash, csrf_token_hash,
    idle_expires_at, absolute_expires_at
  ) VALUES (
    test_session_id, test_user_id, repeat('c', 64), repeat('d', 64),
    NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '8 hours'
  );

  INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
  VALUES (gen_random_uuid(), test_user_id, repeat('e', 64));

  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE id = test_session_id AND admin_user_id = test_user_id
  ) THEN RAISE EXCEPTION 'admin session foreign key test failed'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM admin_users
    WHERE id = test_user_id AND barber_id = test_barber_id
  ) THEN RAISE EXCEPTION 'admin barber scope association test failed'; END IF;

  BEGIN
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role
    ) VALUES (
      gen_random_uuid(), 'CI Missing Scope', 'ci-missing-scope', repeat('a', 128), repeat('b', 32), 'barber_operator'
    );
    RAISE EXCEPTION 'barber_operator without barber_id must be rejected';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role, barber_id
    ) VALUES (
      gen_random_uuid(), 'CI Owner Scope', 'ci-owner-scope', repeat('a', 128), repeat('b', 32), 'owner_admin', test_barber_id
    );
    RAISE EXCEPTION 'owner_admin with barber_id must be rejected';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role, barber_id
    ) VALUES (
      gen_random_uuid(), 'CI Unknown Barber', 'ci-unknown-barber', repeat('a', 128), repeat('b', 32), 'barber_operator', 'ci-unknown-barber'
    );
    RAISE EXCEPTION 'unknown barber foreign key must be rejected';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;

  DELETE FROM admin_users WHERE id = test_user_id;
END $$;
