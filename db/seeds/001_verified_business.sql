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


-- General baseline service catalog selected by the owner on 2026-12-20.
-- Each service starts with a configurable 60-minute default; no prices are stored.
INSERT INTO services (id, name, description, duration_minutes, is_active, sort_order)
VALUES
  ('haircut', 'کوتاهی کلاسیک و مدرن', 'کوتاهی مو متناسب با فرم سر و سلیقه مشتری', 60, TRUE, 1),
  ('fade', 'انواع فید', 'اجرای Low، Mid، High و Skin Fade', 60, TRUE, 2),
  ('clipper-cut', 'اصلاح یکدست با ماشین', 'کوتاهی و یکدست‌کردن مو با ماشین اصلاح', 60, TRUE, 3),
  ('beard-trim', 'مرتب‌سازی و فرم‌دهی ریش', 'اصلاح خطوط و مرتب‌کردن فرم ریش', 60, TRUE, 4),
  ('clean-shave', 'اصلاح کامل صورت با تیغ', 'اصلاح کامل صورت یا ریش با تیغ', 60, TRUE, 5),
  ('hair-and-beard', 'کوتاهی مو و اصلاح ریش', 'ترکیب کوتاهی مو با مرتب‌سازی و فرم‌دهی ریش', 60, TRUE, 6),
  ('wash-style', 'شست‌وشو و حالت‌دهی مو', 'شست‌وشو، سشوار و حالت‌دهی ساده مو', 60, TRUE, 7)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    duration_minutes = EXCLUDED.duration_minutes,
    is_active = EXCLUDED.is_active,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();

INSERT INTO barber_services (barber_id, service_id)
SELECT b.id, s.id
FROM barbers b
CROSS JOIN services s
WHERE b.id IN ('vahid-haghi', 'omid-haghi')
  AND s.id IN (
    'haircut', 'fade', 'clipper-cut', 'beard-trim',
    'clean-shave', 'hair-and-beard', 'wash-style'
  )
ON CONFLICT (barber_id, service_id) DO NOTHING;
