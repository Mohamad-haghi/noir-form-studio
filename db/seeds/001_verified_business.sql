-- Verified staff and regular working hours only.
-- PostgreSQL DOW convention: Sunday=0 ... Saturday=6.
-- Friday is closed for regular online scheduling; holidays require prior arrangement.

INSERT INTO barbers (id, display_name, is_active)
VALUES
  ('vahid-haghi', 'وحید حقی', TRUE),
  ('omid-haghi', 'امید حقی', TRUE)
ON CONFLICT (id) DO UPDATE
SET display_name = EXCLUDED.display_name,
    is_active = EXCLUDED.is_active,
    updated_at = NOW();

INSERT INTO barber_contacts (id, barber_id, phone_display, phone_e164, is_primary, is_public, sort_order)
VALUES
  ('vahid-haghi-phone-1', 'vahid-haghi', '0933 896 0910', '+989338960910', TRUE, TRUE, 1),
  ('omid-haghi-phone-1', 'omid-haghi', '0935 359 7016', '+989353597016', TRUE, TRUE, 1),
  ('omid-haghi-phone-2', 'omid-haghi', '0905 985 5837', '+989059855837', FALSE, TRUE, 2)
ON CONFLICT (id) DO UPDATE
SET barber_id = EXCLUDED.barber_id,
    phone_display = EXCLUDED.phone_display,
    phone_e164 = EXCLUDED.phone_e164,
    is_primary = EXCLUDED.is_primary,
    is_public = EXCLUDED.is_public,
    sort_order = EXCLUDED.sort_order;

INSERT INTO barber_working_hours (barber_id, weekday, is_open, opens_at, closes_at, timezone)
SELECT b.id, d.weekday, d.is_open,
       CASE WHEN d.is_open THEN TIME '09:00' ELSE NULL END,
       CASE WHEN d.is_open THEN TIME '23:00' ELSE NULL END,
       'Asia/Tehran'
FROM barbers b
CROSS JOIN (VALUES
  (0, TRUE),  -- Sunday
  (1, TRUE),  -- Monday
  (2, TRUE),  -- Tuesday
  (3, TRUE),  -- Wednesday
  (4, TRUE),  -- Thursday
  (5, FALSE), -- Friday
  (6, TRUE)   -- Saturday
) AS d(weekday, is_open)
WHERE b.id IN ('vahid-haghi', 'omid-haghi')
ON CONFLICT (barber_id, weekday) DO UPDATE
SET is_open = EXCLUDED.is_open,
    opens_at = EXCLUDED.opens_at,
    closes_at = EXCLUDED.closes_at,
    timezone = EXCLUDED.timezone;

-- No services are inserted or activated until the owner confirms the catalog and durations.
