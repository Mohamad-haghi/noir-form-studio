-- PostgreSQL schema for NOIR & FORM booking.
-- All timestamps are stored as timestamptz; application calculations use Asia/Tehran.
-- Prices are intentionally not represented in this schema.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS barbers (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS barber_contacts (
  id TEXT PRIMARY KEY,
  barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  phone_display TEXT NOT NULL,
  phone_e164 TEXT NOT NULL UNIQUE,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS barber_services (
  barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (barber_id, service_id)
);

CREATE TABLE IF NOT EXISTS barber_working_hours (
  barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE CASCADE,
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  opens_at TIME,
  closes_at TIME,
  timezone TEXT NOT NULL DEFAULT 'Asia/Tehran',
  PRIMARY KEY (barber_id, weekday),
  CHECK (
    (is_open = FALSE AND opens_at IS NULL AND closes_at IS NULL)
    OR
    (is_open = TRUE AND opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at < closes_at)
  )
);

CREATE TABLE IF NOT EXISTS schedule_exceptions (
  id UUID PRIMARY KEY,
  barber_id TEXT REFERENCES barbers(id) ON DELETE CASCADE,
  starts_at_utc TIMESTAMPTZ NOT NULL,
  ends_at_utc TIMESTAMPTZ NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (starts_at_utc < ends_at_utc)
);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_note TEXT NOT NULL DEFAULT '',
  starts_at_utc TIMESTAMPTZ NOT NULL,
  ends_at_utc TIMESTAMPTZ NOT NULL,
  business_timezone TEXT NOT NULL DEFAULT 'Asia/Tehran',
  status TEXT NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('confirmed', 'cancelled', 'completed', 'no_show')),
  idempotency_key TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (starts_at_utc < ends_at_utc)
);

CREATE TABLE IF NOT EXISTS booking_services (
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position > 0),
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
  service_name_snapshot TEXT NOT NULL,
  duration_minutes_snapshot INTEGER NOT NULL CHECK (duration_minutes_snapshot > 0),
  PRIMARY KEY (booking_id, position)
);

-- One row per occupied minute. The composite primary key is the final
-- concurrency guard: two bookings for the same barber cannot claim one minute.
CREATE TABLE IF NOT EXISTS booking_slot_claims (
  barber_id TEXT NOT NULL REFERENCES barbers(id) ON DELETE RESTRICT,
  slot_start_utc TIMESTAMPTZ NOT NULL,
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  PRIMARY KEY (barber_id, slot_start_utc)
);

CREATE TABLE IF NOT EXISTS booking_rate_limits (
  phone_hash TEXT NOT NULL,
  window_start_utc TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 1 CHECK (attempts BETWEEN 1 AND 10),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (phone_hash, window_start_utc),
  CHECK (expires_at > window_start_utc)
);

CREATE INDEX IF NOT EXISTS idx_bookings_barber_start
  ON bookings (barber_id, starts_at_utc)
  WHERE status = 'confirmed';

CREATE INDEX IF NOT EXISTS idx_bookings_customer_phone
  ON bookings (customer_phone);

CREATE INDEX IF NOT EXISTS idx_slot_claims_booking
  ON booking_slot_claims (booking_id);

CREATE INDEX IF NOT EXISTS idx_booking_rate_limits_expiry
  ON booking_rate_limits (expires_at);

CREATE INDEX IF NOT EXISTS idx_schedule_exceptions_range
  ON schedule_exceptions (barber_id, starts_at_utc, ends_at_utc);

INSERT INTO schema_migrations (version)
VALUES ('001_initial_booking_schema')
ON CONFLICT (version) DO NOTHING;
