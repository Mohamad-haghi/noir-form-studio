-- Run against an isolated CI database after applying migration and seed.
BEGIN;

INSERT INTO services (id, name, description, duration_minutes, is_active)
VALUES ('ci-test-service', 'خدمت آزمایشی', 'فقط برای تست قیود دیتابیس', 30, TRUE);

INSERT INTO barber_services (barber_id, service_id)
VALUES ('vahid-haghi', 'ci-test-service');

INSERT INTO bookings (
  id, reference, barber_id, customer_name, customer_phone,
  starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'CI-BOOKING-001',
  'vahid-haghi',
  'مشتری آزمایشی',
  '+989000000000',
  '2026-12-21 06:00:00+00',
  '2026-12-21 06:30:00+00',
  'Asia/Tehran',
  'confirmed',
  'ci-idempotency-001',
  'ci-hash-001'
);

INSERT INTO booking_services (
  booking_id, position, service_id, service_name_snapshot, duration_minutes_snapshot
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  1,
  'ci-test-service',
  'خدمت آزمایشی',
  30
);

INSERT INTO booking_slot_claims (barber_id, slot_start_utc, booking_id)
VALUES
  ('vahid-haghi', '2026-12-21 06:00:00+00', '00000000-0000-4000-8000-000000000001'),
  ('vahid-haghi', '2026-12-21 06:01:00+00', '00000000-0000-4000-8000-000000000001');

-- A competing booking must fail to claim an occupied minute, and its parent
-- booking insert must roll back with the failed claim in the same transaction.
DO $$
DECLARE
  competing_booking_id UUID := '00000000-0000-4000-8000-000000000002';
  remaining_rows INTEGER;
BEGIN
  BEGIN
    INSERT INTO bookings (
      id, reference, barber_id, customer_name, customer_phone,
      starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
    )
    VALUES (
      competing_booking_id,
      'CI-BOOKING-002',
      'vahid-haghi',
      'مشتری دوم',
      '+989000000001',
      '2026-12-21 06:01:00+00',
      '2026-12-21 06:20:00+00',
      'Asia/Tehran',
      'confirmed',
      'ci-idempotency-002',
      'ci-hash-002'
    );

    INSERT INTO booking_slot_claims (barber_id, slot_start_utc, booking_id)
    VALUES ('vahid-haghi', '2026-12-21 06:01:00+00', competing_booking_id);

    RAISE EXCEPTION 'Expected a unique slot conflict but insert succeeded';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  SELECT COUNT(*) INTO remaining_rows
  FROM bookings
  WHERE id = competing_booking_id;

  IF remaining_rows <> 0 THEN
    RAISE EXCEPTION 'Failed booking transaction was not rolled back';
  END IF;
END $$;

-- Idempotency keys must be unique.
DO $$
BEGIN
  BEGIN
    INSERT INTO bookings (
      id, reference, barber_id, customer_name, customer_phone,
      starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
    )
    VALUES (
      '00000000-0000-4000-8000-000000000003',
      'CI-BOOKING-003',
      'vahid-haghi',
      'مشتری تکراری',
      '+989000000002',
      '2026-12-21 07:00:00+00',
      '2026-12-21 07:30:00+00',
      'Asia/Tehran',
      'confirmed',
      'ci-idempotency-001',
      'ci-hash-003'
    );

    RAISE EXCEPTION 'Expected an idempotency conflict but insert succeeded';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END $$;

ROLLBACK;
