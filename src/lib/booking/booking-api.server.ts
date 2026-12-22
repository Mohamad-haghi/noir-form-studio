import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";

import { getDatabase } from "@/lib/db/client.server";

const BUSINESS_TIME_ZONE = "Asia/Tehran";
const SLOT_INTERVAL_MINUTES = 30;
const MAX_BOOKING_DAYS_AHEAD = 20;
const MAX_AVAILABILITY_SLOTS = 48;
const MAX_BARBER_ID_LENGTH = 64;
const MAX_SERVICE_ID_LENGTH = 64;

export class BookingApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "BookingApiError";
  }
}

export type BookingRequest = {
  barberId: string;
  serviceIds: string[];
  date: string;
  time: string;
  customerName: string;
  customerPhone: string;
  customerNote: string;
  idempotencyKey: string;
};

function parseCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new BookingApiError("INVALID_DATE", 400, "تاریخ معتبر نیست.");
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new BookingApiError("INVALID_DATE", 400, "تاریخ معتبر نیست.");
  }
  return { year, month, day, weekday: date.getUTCDay() };
}

function assertBookingDateWindow(value: string) {
  const target = parseCalendarDate(value);
  const todayParts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const todayValues = Object.fromEntries(todayParts.map((part) => [part.type, part.value]));
  const todayUtc = Date.UTC(
    Number(todayValues["year"]),
    Number(todayValues["month"]) - 1,
    Number(todayValues["day"]),
  );
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const daysAhead = (targetUtc - todayUtc) / 86_400_000;
  if (daysAhead < 0 || daysAhead > MAX_BOOKING_DAYS_AHEAD) {
    throw new BookingApiError(
      "DATE_OUT_OF_RANGE",
      400,
      "تاریخ رزرو باید از امروز تا ۲۰ روز آینده باشد.",
    );
  }
}

function parseClockTime(value: string) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new BookingApiError("INVALID_TIME", 400, "ساعت انتخاب‌شده معتبر نیست.");
  }
  const hour = Number(value.slice(0, 2));
  const minute = Number(value.slice(3, 5));
  return { hour, minute, totalMinutes: hour * 60 + minute };
}

/** Convert a wall-clock time in Asia/Tehran to a UTC instant. */
function localDateTimeToUtc(date: string, time: string) {
  const { year, month, day } = parseCalendarDate(date);
  const { hour, minute } = parseClockTime(time);
  const targetWallClock = Date.UTC(year, month - 1, day, hour, minute);
  let instant = targetWallClock;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: BUSINESS_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(instant));
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const representedWallClock = Date.UTC(
      Number(values["year"]),
      Number(values["month"]) - 1,
      Number(values["day"]),
      Number(values["hour"]),
      Number(values["minute"]),
    );
    const correction = targetWallClock - representedWallClock;
    instant += correction;
    if (correction === 0) break;
  }

  return new Date(instant);
}

function nextCalendarDate(date: string) {
  const { year, month, day } = parseCalendarDate(date);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

function normalizePhone(value: string) {
  const compact = value.replace(/[ \t()-]/g, "");
  if (/^09\d{9}$/.test(compact)) return `+98${compact.slice(1)}`;
  if (/^9\d{9}$/.test(compact)) return `+98${compact}`;
  if (/^\+98\d{10}$/.test(compact)) return compact;
  if (/^\+?[1-9]\d{7,14}$/.test(compact)) {
    return compact.startsWith("+") ? compact : `+${compact}`;
  }
  throw new BookingApiError("INVALID_PHONE", 400, "شماره تماس معتبر نیست.");
}

async function enforceBookingPhoneRateLimit(db: ReturnType<typeof getDatabase>, normalizedPhone: string) {
  const rateLimitSecret = process.env["BOOKING_RATE_LIMIT_SECRET"];
  if (!rateLimitSecret || rateLimitSecret.length < 32) {
    throw new BookingApiError("BOOKING_SECURITY_NOT_CONFIGURED", 503, "سامانه رزرو موقتاً در دسترس نیست.");
  }
  const phoneHash = createHmac("sha256", rateLimitSecret).update(normalizedPhone).digest("hex");
  await db`DELETE FROM booking_rate_limits WHERE expires_at < NOW() - INTERVAL '24 hours'`;
  const windowMilliseconds = 15 * 60 * 1000;
  const windowStart = new Date(Math.floor(Date.now() / windowMilliseconds) * windowMilliseconds);
  const windowEnd = new Date(windowStart.getTime() + windowMilliseconds);
  const rateLimit = await db`
    INSERT INTO booking_rate_limits (phone_hash, window_start_utc, attempts, expires_at)
    VALUES (${phoneHash}, ${windowStart}, 1, ${windowEnd})
    ON CONFLICT (phone_hash, window_start_utc)
    DO UPDATE
      SET attempts = booking_rate_limits.attempts + 1,
          expires_at = EXCLUDED.expires_at
      WHERE booking_rate_limits.attempts < 10
    RETURNING attempts
  `;
  if (rateLimit.length === 0) {
    throw new BookingApiError("RATE_LIMITED", 429, "تعداد درخواست‌ها بیش از حد مجاز است. چند دقیقه دیگر دوباره تلاش کنید.");
  }
}

function toLocalTime(value: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(value);
}

async function getActiveServices(
  query: ReturnType<typeof getDatabase>,
  barberId: string,
  serviceIds: string[],
) {
  const services: { id: string; name: string; duration_minutes: number }[] = [];
  for (const serviceId of serviceIds) {
    const rows = await query`
      SELECT s.id, s.name, s.duration_minutes
      FROM services s
      INNER JOIN barber_services bs
        ON bs.service_id = s.id
       AND bs.barber_id = ${barberId}
      WHERE s.id = ${serviceId}
        AND s.is_active = TRUE
    `;
    if (rows.length !== 1) {
      throw new BookingApiError(
        "SERVICE_NOT_AVAILABLE",
        409,
        "یکی از خدمات انتخاب‌شده در حال حاضر برای این آرایشگر فعال نیست.",
      );
    }
    services.push(rows[0] as { id: string; name: string; duration_minutes: number });
  }
  return services;
}

async function getWorkingHours(
  query: ReturnType<typeof getDatabase>,
  barberId: string,
  date: string,
) {
  const { weekday } = parseCalendarDate(date);
  const rows = await query`
    SELECT is_open, opens_at, closes_at, timezone
    FROM barber_working_hours
    WHERE barber_id = ${barberId}
      AND weekday = ${weekday}
  `;
  return rows[0] as
    | { is_open: boolean; opens_at: string | null; closes_at: string | null; timezone: string }
    | undefined;
}

function mapExistingBooking(row: {
  reference: string;
  barber_id: string;
  starts_at_utc: Date | string;
  ends_at_utc: Date | string;
  status: string;
}) {
  const startsAt = row.starts_at_utc instanceof Date ? row.starts_at_utc : new Date(row.starts_at_utc);
  const endsAt = row.ends_at_utc instanceof Date ? row.ends_at_utc : new Date(row.ends_at_utc);
  return {
    reference: row.reference,
    barberId: row.barber_id,
    startsAtUtc: startsAt.toISOString(),
    endsAtUtc: endsAt.toISOString(),
    status: row.status,
  };
}

function hasOverlap(
  start: Date,
  end: Date,
  ranges: { starts_at_utc: Date; ends_at_utc: Date }[],
) {
  return ranges.some(
    (range) => range.starts_at_utc < end && range.ends_at_utc > start,
  );
}

export async function getAvailableSlots(
  barberId: string,
  serviceIds: string[],
  date: string,
) {
  assertBookingDateWindow(date);
  if (
    !barberId ||
    barberId.length > MAX_BARBER_ID_LENGTH ||
    serviceIds.length === 0 ||
    serviceIds.length > 8 ||
    serviceIds.some((serviceId) => !serviceId || serviceId.length > MAX_SERVICE_ID_LENGTH) ||
    new Set(serviceIds).size !== serviceIds.length
  ) {
    throw new BookingApiError("INVALID_QUERY", 400, "آرایشگر و خدمات انتخاب‌شده معتبر نیستند.");
  }

  const db = getDatabase();
  const [barber] = await db`
    SELECT id
    FROM barbers
    WHERE id = ${barberId}
      AND is_active = TRUE
  `;
  if (!barber) {
    throw new BookingApiError("BARBER_NOT_FOUND", 404, "آرایشگر موردنظر پیدا نشد.");
  }

  let services: { id: string; name: string; duration_minutes: number }[];
  try {
    services = await getActiveServices(db, barberId, serviceIds);
  } catch (error) {
    if (error instanceof BookingApiError && error.code === "SERVICE_NOT_AVAILABLE") {
      return [];
    }
    throw error;
  }

  const hours = await getWorkingHours(db, barberId, date);
  if (!hours?.is_open || !hours.opens_at || !hours.closes_at) return [];
  if (hours.timezone !== BUSINESS_TIME_ZONE) {
    throw new BookingApiError("INVALID_SCHEDULE_TIMEZONE", 500, "تنظیم منطقه زمانی برنامه کاری معتبر نیست.");
  }

  const durationMinutes = services.reduce((total, service) => total + service.duration_minutes, 0);
  const opening = localDateTimeToUtc(date, hours.opens_at.slice(0, 5));
  const closing = localDateTimeToUtc(date, hours.closes_at.slice(0, 5));
  const dayStart = localDateTimeToUtc(date, "00:00");
  const dayEnd = localDateTimeToUtc(nextCalendarDate(date), "00:00");

  const [exceptions, claims] = await Promise.all([
    db`
      SELECT starts_at_utc, ends_at_utc
      FROM schedule_exceptions
      WHERE (barber_id IS NULL OR barber_id = ${barberId})
        AND starts_at_utc < ${dayEnd}
        AND ends_at_utc > ${dayStart}
    `,
    db`
      SELECT slot_start_utc
      FROM booking_slot_claims
      WHERE barber_id = ${barberId}
        AND slot_start_utc >= ${dayStart}
        AND slot_start_utc < ${dayEnd}
    `,
  ]);

  const busyMinutes = new Set(
    claims.map((claim) => new Date(claim["slot_start_utc"]).getTime()),
  );
  const blockedRanges = exceptions as unknown as { starts_at_utc: Date; ends_at_utc: Date }[];
  const slots: { time: string; startsAtUtc: string; endsAtUtc: string; durationMinutes: number }[] = [];

  for (
    let startMs = opening.getTime();
    slots.length < MAX_AVAILABILITY_SLOTS &&
      startMs + durationMinutes * 60_000 <= closing.getTime();
    startMs += SLOT_INTERVAL_MINUTES * 60_000
  ) {
    const start = new Date(startMs);
    const end = new Date(startMs + durationMinutes * 60_000);
    if (start.getTime() <= Date.now() || hasOverlap(start, end, blockedRanges)) continue;

    let occupied = false;
    for (let minute = startMs; minute < end.getTime(); minute += 60_000) {
      if (busyMinutes.has(minute)) {
        occupied = true;
        break;
      }
    }
    if (!occupied) {
      slots.push({
        time: toLocalTime(start),
        startsAtUtc: start.toISOString(),
        endsAtUtc: end.toISOString(),
        durationMinutes,
      });
    }
  }

  return slots;
}

export async function createBooking(input: BookingRequest) {
  parseCalendarDate(input.date);
  parseClockTime(input.time);
  const normalizedPhone = normalizePhone(input.customerPhone);
  if (new Set(input.serviceIds).size !== input.serviceIds.length) {
    throw new BookingApiError("DUPLICATE_SERVICES", 400, "خدمت تکراری انتخاب شده است.");
  }

  const requestHash = createHash("sha256")
    .update(JSON.stringify([
      input.barberId,
      input.serviceIds,
      input.date,
      input.time,
      input.customerName,
      normalizedPhone,
      input.customerNote,
    ]))
    .digest("hex");
  const db = getDatabase();

  // A retry with the same key and same payload must not consume another rate-limit slot.
  const previousRequest = await db`
    SELECT reference, barber_id, starts_at_utc, ends_at_utc, status, request_hash
    FROM bookings
    WHERE idempotency_key = ${input.idempotencyKey}
  `;
  const previousBooking = previousRequest[0];
  if (previousBooking) {
    if (previousBooking["request_hash"] !== requestHash) {
      throw new BookingApiError(
        "IDEMPOTENCY_KEY_REUSED",
        409,
        "کلید درخواست قبلاً برای اطلاعات دیگری استفاده شده است.",
      );
    }
    return {
      booking: mapExistingBooking(previousBooking as Parameters<typeof mapExistingBooking>[0]),
      replayed: true,
    };
  }

  assertBookingDateWindow(input.date);
  await enforceBookingPhoneRateLimit(db, normalizedPhone);

  try {
    return await db.begin(async (tx) => {
      const existing = await tx`
        SELECT reference, barber_id, starts_at_utc, ends_at_utc, status, request_hash
        FROM bookings
        WHERE idempotency_key = ${input.idempotencyKey}
      `;
      const existingBooking = existing[0];
      if (existingBooking) {
        if (existingBooking["request_hash"] !== requestHash) {
          throw new BookingApiError(
            "IDEMPOTENCY_KEY_REUSED",
            409,
            "کلید درخواست قبلاً برای اطلاعات دیگری استفاده شده است.",
          );
        }
        return { booking: mapExistingBooking(existingBooking as Parameters<typeof mapExistingBooking>[0]), replayed: true };
      }

      // Serialize booking creation with working-hours and schedule-exception changes.
      const [barber] = await tx`
        SELECT id
        FROM barbers
        WHERE id = ${input.barberId}
          AND is_active = TRUE
        FOR UPDATE
      `;
      if (!barber) {
        throw new BookingApiError("BARBER_NOT_FOUND", 404, "آرایشگر موردنظر پیدا نشد.");
      }

      const services: { id: string; name: string; duration_minutes: number }[] = [];
      for (const serviceId of input.serviceIds) {
        const rows = await tx`
          SELECT s.id, s.name, s.duration_minutes
          FROM services s
          INNER JOIN barber_services bs
            ON bs.service_id = s.id
           AND bs.barber_id = ${input.barberId}
          WHERE s.id = ${serviceId}
            AND s.is_active = TRUE
        `;
        if (rows.length !== 1) {
          throw new BookingApiError(
            "SERVICE_CATALOG_UNAVAILABLE",
            409,
            "فهرست خدمات هنوز برای رزرو آنلاین تأیید و فعال نشده است.",
          );
        }
        services.push(rows[0] as { id: string; name: string; duration_minutes: number });
      }

      const { weekday } = parseCalendarDate(input.date);
      const hoursRows = await tx`
        SELECT is_open, opens_at, closes_at, timezone
        FROM barber_working_hours
        WHERE barber_id = ${input.barberId}
          AND weekday = ${weekday}
      `;
      const hours = hoursRows[0] as
        | { is_open: boolean; opens_at: string | null; closes_at: string | null; timezone: string }
        | undefined;

      if (!hours?.is_open || !hours.opens_at || !hours.closes_at) {
        throw new BookingApiError("OUTSIDE_WORKING_HOURS", 409, "این روز در برنامه عادی کاری مجموعه نیست.");
      }
      if (hours.timezone !== BUSINESS_TIME_ZONE) {
        throw new BookingApiError("INVALID_SCHEDULE_TIMEZONE", 500, "تنظیم منطقه زمانی برنامه کاری معتبر نیست.");
      }

      const durationMinutes = services.reduce((total, service) => total + service.duration_minutes, 0);
      const startsAt = localDateTimeToUtc(input.date, input.time);
      const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
      const opensAt = localDateTimeToUtc(input.date, hours.opens_at.slice(0, 5));
      const closesAt = localDateTimeToUtc(input.date, hours.closes_at.slice(0, 5));
      const offsetFromOpening = Math.round((startsAt.getTime() - opensAt.getTime()) / 60_000);

      if (
        startsAt.getTime() < opensAt.getTime() ||
        endsAt.getTime() > closesAt.getTime() ||
        offsetFromOpening < 0 ||
        offsetFromOpening % SLOT_INTERVAL_MINUTES !== 0 ||
        startsAt.getTime() <= Date.now()
      ) {
        throw new BookingApiError("INVALID_SLOT", 409, "زمان انتخاب‌شده در دسترس نیست.");
      }

      const [exception] = await tx`
        SELECT id
        FROM schedule_exceptions
        WHERE (barber_id IS NULL OR barber_id = ${input.barberId})
          AND starts_at_utc < ${endsAt}
          AND ends_at_utc > ${startsAt}
        LIMIT 1
      `;
      if (exception) {
        throw new BookingApiError("SCHEDULE_BLOCKED", 409, "این بازه زمانی قابل رزرو نیست.");
      }

      const bookingId = randomUUID();
      const reference = `HS-${input.date.replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;

      await tx`
        INSERT INTO bookings (
          id, reference, barber_id, customer_name, customer_phone, customer_note,
          starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
        )
        VALUES (
          ${bookingId}, ${reference}, ${input.barberId}, ${input.customerName},
          ${normalizedPhone}, ${input.customerNote}, ${startsAt}, ${endsAt},
          ${BUSINESS_TIME_ZONE}, 'confirmed', ${input.idempotencyKey}, ${requestHash}
        )
      `;

      for (const [index, service] of services.entries()) {
        await tx`
          INSERT INTO booking_services (
            booking_id, position, service_id, service_name_snapshot, duration_minutes_snapshot
          )
          VALUES (
            ${bookingId}, ${index + 1}, ${service.id}, ${service.name}, ${service.duration_minutes}
          )
        `;
      }

      await tx`
        INSERT INTO booking_slot_claims (barber_id, slot_start_utc, booking_id)
        SELECT ${input.barberId},
               ${startsAt}::timestamptz + (minute_offset * INTERVAL '1 minute'),
               ${bookingId}
        FROM generate_series(0, ${durationMinutes - 1}) AS minute_offsets(minute_offset)
      `;

      return {
        booking: {
          reference,
          barberId: input.barberId,
          startsAtUtc: startsAt.toISOString(),
          endsAtUtc: endsAt.toISOString(),
          status: "confirmed",
        },
        replayed: false,
      };
    });
  } catch (error) {
    if (error instanceof BookingApiError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      const existing = await db`
        SELECT reference, barber_id, starts_at_utc, ends_at_utc, status, request_hash
        FROM bookings
        WHERE idempotency_key = ${input.idempotencyKey}
      `;
      const existingBooking = existing[0];
      if (existingBooking) {
        if (existingBooking["request_hash"] !== requestHash) {
          throw new BookingApiError(
            "IDEMPOTENCY_KEY_REUSED",
            409,
            "کلید درخواست قبلاً برای اطلاعات دیگری استفاده شده است.",
          );
        }
        return { booking: mapExistingBooking(existingBooking as Parameters<typeof mapExistingBooking>[0]), replayed: true };
      }
      throw new BookingApiError("BOOKING_CONFLICT", 409, "این زمان هم‌زمان توسط درخواست دیگری رزرو شد.");
    }
    throw error;
  }
}


export async function cancelCustomerBooking(input: {
  bookingReference: string;
  customerPhone: string;
}) {
  const reference = input.bookingReference.trim().toUpperCase();
  if (!/^HS-\d{8}-[A-F0-9]{6}$/.test(reference)) {
    throw new BookingApiError("BOOKING_NOT_FOUND", 404, "نوبت پیدا نشد یا اطلاعات واردشده مطابقت ندارد.");
  }
  const normalizedPhone = normalizePhone(input.customerPhone);
  const db = getDatabase();
  await enforceBookingPhoneRateLimit(db, normalizedPhone);

  return db.begin(async (tx) => {
    const [booking] = await tx`
      SELECT id, reference, status, starts_at_utc AS "startsAt"
      FROM bookings
      WHERE reference = ${reference}
        AND customer_phone = ${normalizedPhone}
      FOR UPDATE
    `;
    if (!booking) {
      throw new BookingApiError("BOOKING_NOT_FOUND", 404, "نوبت پیدا نشد یا اطلاعات واردشده مطابقت ندارد.");
    }
    if (booking["status"] === "cancelled") {
      return { cancellation: { reference, status: "cancelled" }, changed: false };
    }
    if (booking["status"] !== "confirmed") {
      throw new BookingApiError("BOOKING_NOT_CANCELLABLE", 409, "این نوبت دیگر قابل لغو آنلاین نیست؛ با مجموعه تماس بگیرید.");
    }

    const cancelled = await tx`
      UPDATE bookings
      SET status = 'cancelled', updated_at = NOW()
      WHERE id = ${booking["id"]}
        AND status = 'confirmed'
        AND starts_at_utc >= NOW() + INTERVAL '12 hours'
      RETURNING id, reference
    `;
    if (cancelled.length !== 1) {
      throw new BookingApiError(
        "CANCELLATION_WINDOW_CLOSED",
        409,
        "لغو آنلاین فقط تا ۱۲ ساعت پیش از نوبت امکان‌پذیر است؛ برای هماهنگی با سالن تماس بگیرید.",
      );
    }

    await tx`DELETE FROM booking_slot_claims WHERE booking_id = ${booking["id"]}`;
    await tx`
      INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
      VALUES (${randomUUID()}, NULL, 'public.booking.cancel', 'booking', ${booking["id"]})
    `;
    return { cancellation: { reference, status: "cancelled" }, changed: true };
  });
}
