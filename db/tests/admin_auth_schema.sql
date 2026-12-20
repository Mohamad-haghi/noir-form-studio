-- CI assertions for administrative identity schema.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_users'
  ) THEN
    RAISE EXCEPTION 'admin_users table is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_sessions'
  ) THEN
    RAISE EXCEPTION 'admin_sessions table is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'admin_audit_events'
  ) THEN
    RAISE EXCEPTION 'admin_audit_events table is missing';
  END IF;

  IF EXISTS (SELECT 1 FROM admin_users) THEN
    RAISE EXCEPTION 'CI database must not contain bootstrapped admin accounts';
  END IF;

  IF EXISTS (SELECT 1 FROM admin_sessions) THEN
    RAISE EXCEPTION 'CI database must not contain live admin sessions';
  END IF;
END $$;

DO $$
DECLARE
  test_user_id UUID := gen_random_uuid();
  test_session_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO admin_users (
    id, username, username_normalized, password_hash, password_salt, role
  ) VALUES (
    test_user_id, 'CI Admin', 'ci-admin', repeat('a', 128), repeat('b', 32), 'barber_operator'
  );

  INSERT INTO admin_sessions (
    id, admin_user_id, token_hash, csrf_token_hash,
    idle_expires_at, absolute_expires_at
  ) VALUES (
    test_session_id, test_user_id, repeat('c', 64), repeat('d', 64),
    NOW() + INTERVAL '30 minutes', NOW() + INTERVAL '8 hours'
  );

  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE id = test_session_id AND admin_user_id = test_user_id
  ) THEN
    RAISE EXCEPTION 'admin session foreign key test failed';
  END IF;

  DELETE FROM admin_users WHERE id = test_user_id;
END $$;
