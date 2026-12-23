import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import postgres from "postgres";

const connectionString = process.env["DATABASE_URL"];
const rateLimitSecret = process.env["BOOKING_RATE_LIMIT_SECRET"];
if (!connectionString) throw new Error("DATABASE_URL is required for booking API tests.");
if (!rateLimitSecret || rateLimitSecret.length < 32) throw new Error("BOOKING_RATE_LIMIT_SECRET must be set for booking API tests.");

const sql = postgres(connectionString, { max: 2, prepare: false });
const serviceId = "ci-api-test-service";
const idempotencyKeys = [randomUUID(), randomUUID()];
const rateLimitKeys = Array.from({ length: 11 }, () => randomUUID());
const rateLimitPhone = "0935 222 3333";
const normalizedRateLimitPhone = "+989352223333";
const rateLimitPhoneHash = createHmac("sha256", rateLimitSecret).update(normalizedRateLimitPhone).digest("hex");
const baseUrl = "http://127.0.0.1:3000";
const businessDateOffset = (offsetDays) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(Date.UTC(
    Number(values.year), Number(values.month) - 1, Number(values.day) + offsetDays,
  )).toISOString().slice(0, 10);
};
const bookingDate = [1, 2, 3]
  .map(businessDateOffset)
  .find((date) => new Date(`${date}T12:00:00Z`).getUTCDay() !== 5);
if (!bookingDate) throw new Error("Could not find a working test date in the next three days.");
const pastBookingDate = businessDateOffset(-1);
const tooFarBookingDate = businessDateOffset(21);
const requestBody = {
  barberId: "vahid-haghi",
  serviceIds: [serviceId],
  date: bookingDate,
  time: "09:00",
  customerName: "مشتری آزمایشی",
  customerPhone: "0935 111 2222",
  customerNote: "آزمون API رزرو",
};

async function postBooking(idempotencyKey, body = requestBody) {
  return fetch(`${baseUrl}/api/bookings`, {
    method: "POST",
    headers: {
      origin: baseUrl,
      "content-type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(body),
  });
}


async function postCancellation(bookingReference, customerPhone, headers = {}) {
  return fetch(`${baseUrl}/api/bookings/cancel`, {
    method: "POST",
    headers: {
      origin: baseUrl,
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ bookingReference, customerPhone }),
  });
}

async function createCancellationFixture(startOffsetHours, customerPhone) {
  const id = randomUUID();
  const startsAt = new Date(Date.now() + startOffsetHours * 60 * 60_000);
  const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
  const localDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(startsAt).replaceAll("-", "");
  const reference = `HS-${localDate}-${randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase()}`;
  const normalizedPhone = "+989353334444";
  const idempotencyKey = randomUUID();
  await sql`
    INSERT INTO bookings (
      id, reference, barber_id, customer_name, customer_phone, customer_note,
      starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
    )
    VALUES (
      ${id}, ${reference}, 'vahid-haghi', 'مشتری لغو آزمایشی', ${normalizedPhone}, '',
      ${startsAt}, ${endsAt}, 'Asia/Tehran', 'confirmed', ${idempotencyKey}, 'ci-cancellation'
    )
  `;
  await sql`
    INSERT INTO booking_services (
      booking_id, position, service_id, service_name_snapshot, duration_minutes_snapshot
    ) VALUES (${id}, 1, ${serviceId}, 'خدمت تست API', 30)
  `;
  await sql`
    INSERT INTO booking_slot_claims (barber_id, slot_start_utc, booking_id)
    SELECT 'vahid-haghi', ${startsAt}::timestamptz + (minute_offset * INTERVAL '1 minute'), ${id}
    FROM generate_series(0, 29) AS minute_offsets(minute_offset)
  `;
  return { id, reference, startsAt, customerPhone, normalizedPhone };
}

async function assertRequestGuards() {
  const endpoint = baseUrl + "/api/bookings";
  const assertNoStore = (response, label) => assert.equal(response.headers.get("cache-control"), "no-store", `${label} must not be cached`);
  const payload = JSON.stringify(requestBody);
  const crossOrigin = await fetch(endpoint, {
    method: "POST",
    headers: { origin: "https://attacker.example", "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: payload,
  });
  assert.equal(crossOrigin.status, 403, "cross-origin requests must be rejected");
  assertNoStore(crossOrigin, "cross-origin error responses");

  const missingOrigin = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: payload,
  });
  assert.equal(missingOrigin.status, 403, "requests without Origin must be rejected");
  assertNoStore(missingOrigin, "missing-Origin error responses");

  const wrongType = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/x-www-form-urlencoded", "Idempotency-Key": randomUUID() },
    body: "barberId=vahid-haghi",
  });
  assert.equal(wrongType.status, 415, "non-JSON requests must be rejected");
  assertNoStore(wrongType, "unsupported media type responses");

  const malformedJson = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: "{",
  });
  assert.equal(malformedJson.status, 400, "malformed JSON must be rejected");
  assertNoStore(malformedJson, "malformed JSON responses");

  const unknownBookingField = await postBooking(randomUUID(), { ...requestBody, unexpectedField: "ignored-value" });
  assert.equal(unknownBookingField.status, 400, "booking requests with unknown fields must be rejected");
  assertNoStore(unknownBookingField, "unknown booking field responses");
  assert.equal((await unknownBookingField.json()).error.code, "INVALID_REQUEST");

  const oversized = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: JSON.stringify({ note: "x".repeat(20 * 1024) }),
  });
  assert.equal(oversized.status, 413, "oversized requests must be rejected");
  assertNoStore(oversized, "oversized request responses");

  const cancellationEndpoint = endpoint + "/cancel";
  const cancellationPayload = JSON.stringify({ bookingReference: "HS-20261221-ABC123", customerPhone: "09351112222" });
  const cancellationCrossOrigin = await fetch(cancellationEndpoint, {
    method: "POST",
    headers: { origin: "https://attacker.example", "content-type": "application/json" },
    body: cancellationPayload,
  });
  assert.equal(cancellationCrossOrigin.status, 403, "cross-origin cancellation requests must be rejected");
  const cancellationMissingOrigin = await fetch(cancellationEndpoint, {
    method: "POST", headers: { "content-type": "application/json" }, body: cancellationPayload,
  });
  assert.equal(cancellationMissingOrigin.status, 403, "cancellation requests without Origin must be rejected");
  const cancellationWrongType = await fetch(cancellationEndpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "text/plain" },
    body: cancellationPayload,
  });
  assert.equal(cancellationWrongType.status, 415, "non-JSON cancellation requests must be rejected");
  const cancellationMalformed = await fetch(cancellationEndpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json" },
    body: "{",
  });
  assert.equal(cancellationMalformed.status, 400, "malformed cancellation JSON must be rejected");

  const cancellationUnknownField = await fetch(cancellationEndpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({
      bookingReference: "HS-20261221-ABC123",
      customerPhone: "09351112222",
      unexpectedField: "ignored-value",
    }),
  });
  assert.equal(cancellationUnknownField.status, 400, "cancellation requests with unknown fields must be rejected");
  assert.equal(cancellationUnknownField.headers.get("cache-control"), "no-store");
  assert.equal((await cancellationUnknownField.json()).error.code, "INVALID_REQUEST");
  const cancellationOversized = await fetch(cancellationEndpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json" },
    body: JSON.stringify({ bookingReference: "HS-20261221-ABC123", customerPhone: "0".repeat(5000) }),
  });
  assert.equal(cancellationOversized.status, 413, "oversized cancellation requests must be rejected");
}

try {
  await assertRequestGuards();
  await sql`
    INSERT INTO services (id, name, description, duration_minutes, is_active)
    VALUES (${serviceId}, 'خدمت تست API', 'فقط برای تست CI', 30, TRUE)
    ON CONFLICT (id) DO UPDATE
      SET duration_minutes = EXCLUDED.duration_minutes,
          is_active = TRUE
  `;
  await sql`
    INSERT INTO barber_services (barber_id, service_id)
    VALUES ('vahid-haghi', ${serviceId})
    ON CONFLICT (barber_id, service_id) DO NOTHING
  `;

  const availabilityUrl = baseUrl + "/api/booking/availability?barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + serviceId;
  const invalidAvailabilityQueries = [
    "barberId=" + "x".repeat(65) + "&date=" + bookingDate + "&serviceIds=" + serviceId,
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + Array(9).fill(serviceId).join(","),
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + "x".repeat(65),
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + "x".repeat(520),
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + serviceId + "," + serviceId,
    "barberId=vahid-haghi&barberId=omid-haghi&date=" + bookingDate + "&serviceIds=" + serviceId,
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + serviceId + "&serviceIds=" + serviceId,
    "barberId=vahid-haghi&date=" + bookingDate + "&serviceIds=" + serviceId + "&unexpected=1",
  ];
  for (const query of invalidAvailabilityQueries) {
    const invalidResponse = await fetch(baseUrl + "/api/booking/availability?" + query);
    assert.equal(invalidResponse.status, 400, "invalid or oversized availability queries must be rejected");
    assert.equal(invalidResponse.headers.get("cache-control"), "no-store");
  }

  const beforeResponse = await fetch(availabilityUrl);
  assert.equal(beforeResponse.status, 200, "availability endpoint should respond");
  assert.equal(beforeResponse.headers.get("cache-control"), "no-store", "availability responses must not be cached");
  for (const date of [pastBookingDate, tooFarBookingDate]) {
    const outOfWindowResponse = await fetch(`${baseUrl}/api/booking/availability?barberId=vahid-haghi&date=${date}&serviceIds=${serviceId}`);
    assert.equal(outOfWindowResponse.status, 400, "availability must reject dates outside the public booking horizon");
    assert.equal((await outOfWindowResponse.json()).error.code, "DATE_OUT_OF_RANGE");
  }
  const farFutureBooking = await postBooking(randomUUID(), { ...requestBody, date: tooFarBookingDate });
  assert.equal(farFutureBooking.status, 400, "booking creation must enforce the same date horizon");
  assert.equal((await farFutureBooking.json()).error.code, "DATE_OUT_OF_RANGE");
  const before = await beforeResponse.json();
  assert.ok(before.slots.length <= 48, "availability responses must remain bounded to at most 48 slots");
  assert.ok(before.slots.some((slot) => slot.time === "09:00"), "09:00 should initially be available");

  const competingResponses = await Promise.all(
    idempotencyKeys.map((key) => postBooking(key)),
  );
  for (const response of competingResponses) assert.equal(response.headers.get("cache-control"), "no-store");
  const statuses = competingResponses.map((response) => response.status).sort();
  assert.deepEqual(statuses, [201, 409], "exactly one concurrent booking must win");

  const winnerIndex = competingResponses.findIndex((response) => response.status === 201);
  const winnerKey = idempotencyKeys[winnerIndex];
  const winnerBody = await competingResponses[winnerIndex].json();
  assert.ok(winnerBody.booking.reference, "successful booking should return a reference");
  assert.equal(winnerBody.replayed, false);

  const replayResponse = await postBooking(winnerKey);
  assert.equal(replayResponse.status, 200, "same idempotency key and payload should replay safely");
  assert.equal(replayResponse.headers.get("cache-control"), "no-store");
  const replayBody = await replayResponse.json();
  assert.equal(replayBody.booking.reference, winnerBody.booking.reference);
  assert.equal(replayBody.replayed, true);

  const changedPayload = { ...requestBody, time: "09:30" };
  const reusedKeyResponse = await postBooking(winnerKey, changedPayload);
  assert.equal(reusedKeyResponse.status, 409, "same idempotency key with a different payload must be rejected");
  const reusedKeyBody = await reusedKeyResponse.json();
  assert.equal(reusedKeyBody.error.code, "IDEMPOTENCY_KEY_REUSED");

  const afterResponse = await fetch(availabilityUrl);
  assert.equal(afterResponse.headers.get("cache-control"), "no-store", "updated availability responses must not be cached");
  const after = await afterResponse.json();
  assert.ok(!after.slots.some((slot) => slot.time === "09:00"), "confirmed booking must remove its occupied slot");

  const rateLimitBody = { ...requestBody, time: "09:30", customerPhone: rateLimitPhone };
  const rateResponses = [];
  for (let index = 0; index < 10; index += 1) {
    rateResponses.push(await postBooking(rateLimitKeys[index], rateLimitBody));
  }
  assert.equal(rateResponses[0].status, 201, "first request in a fresh rate window should be accepted");
  assert.ok(
    rateResponses.slice(1).every((response) => response.status === 409),
    "remaining attempts should be rejected by the occupied slot, not the rate limiter",
  );
  const limitedResponse = await postBooking(rateLimitKeys[10], rateLimitBody);
  assert.equal(limitedResponse.status, 429, "the eleventh attempt in a 15-minute window should be rate limited");

  const cancellationPhone = "0935 333 4444";
  const futureCancellation = await createCancellationFixture(13, cancellationPhone);
  const wrongPhoneCancellation = await postCancellation(futureCancellation.reference, "0935 000 0000");
  assert.equal(wrongPhoneCancellation.status, 404, "A booking must not be cancelled with a mismatched phone number");

  const cancelledResponse = await postCancellation(futureCancellation.reference, cancellationPhone);
  assert.equal(cancelledResponse.status, 200, "A booking more than 12 hours away should be cancellable");
  const cancelledPayload = await cancelledResponse.json();
  assert.equal(cancelledPayload.changed, true);
  assert.equal(cancelledPayload.cancellation.status, "cancelled");
  const [cancelledRow] = await sql`SELECT status FROM bookings WHERE id = ${futureCancellation.id}`;
  assert.equal(cancelledRow.status, "cancelled");
  const cancelledClaims = await sql`SELECT COUNT(*)::int AS count FROM booking_slot_claims WHERE booking_id = ${futureCancellation.id}`;
  assert.equal(cancelledClaims[0].count, 0, "Cancellation must release all occupied slots");
  const cancellationReplay = await postCancellation(futureCancellation.reference, cancellationPhone);
  assert.equal(cancellationReplay.status, 200, "Repeating a valid cancellation should be idempotent");
  assert.equal((await cancellationReplay.json()).changed, false);

  const lateCancellation = await createCancellationFixture(11, cancellationPhone);
  const lateCancellationResponse = await postCancellation(lateCancellation.reference, cancellationPhone);
  assert.equal(lateCancellationResponse.status, 409, "Online cancellation less than 12 hours before a booking must be rejected");
  assert.equal((await lateCancellationResponse.json()).error.code, "CANCELLATION_WINDOW_CLOSED");
  const [lateRow] = await sql`SELECT status FROM bookings WHERE id = ${lateCancellation.id}`;
  assert.equal(lateRow.status, "confirmed", "Late cancellation must not change booking status");
  const lateClaims = await sql`SELECT COUNT(*)::int AS count FROM booking_slot_claims WHERE booking_id = ${lateCancellation.id}`;
  assert.equal(lateClaims[0].count, 30, "Late cancellation must preserve occupied slots");

  const cancellationRatePhone = "0935 555 6666";
  const cancellationRatePhoneHash = createHmac("sha256", rateLimitSecret).update("+989355556666").digest("hex");
  for (let index = 0; index < 10; index += 1) {
    const response = await postCancellation(
      `HS-20261221-${String(index).padStart(6, "0")}`,
      cancellationRatePhone,
    );
    assert.equal(response.status, 404, "Unknown references should not reveal booking data");
  }
  const cancellationRateLimited = await postCancellation("HS-20261221-ABCDEF", cancellationRatePhone);
  assert.equal(cancellationRateLimited.status, 429, "Cancellation requests must share the phone rate limit");

  const cancellationAudit = await sql`
    SELECT COUNT(*)::int AS count
    FROM admin_audit_events
    WHERE action = 'public.booking.cancel'
      AND entity_type = 'booking'
      AND entity_id = ${futureCancellation.id}
  `;
  assert.equal(cancellationAudit[0].count, 1, "A successful cancellation must create one audit event");

  process.stdout.write("Booking API concurrency, idempotency, cancellation, availability and rate-limit tests passed.\n");
} finally {
  for (const key of [...idempotencyKeys, ...rateLimitKeys]) {
    await sql`DELETE FROM bookings WHERE idempotency_key = ${key}`;
  }
  await sql`
    DELETE FROM admin_audit_events
    WHERE action = 'public.booking.cancel'
      AND entity_type = 'booking'
      AND entity_id IN (
        SELECT id::text FROM bookings WHERE request_hash = 'ci-cancellation'
      )
  `;
  await sql`DELETE FROM bookings WHERE request_hash = 'ci-cancellation'`;
  await sql`DELETE FROM booking_rate_limits WHERE phone_hash IN (${rateLimitPhoneHash}, ${createHmac("sha256", rateLimitSecret).update("+989353334444").digest("hex")}, ${createHmac("sha256", rateLimitSecret).update("+989350000000").digest("hex")}, ${createHmac("sha256", rateLimitSecret).update("+989355556666").digest("hex")})`;
  await sql`DELETE FROM barber_services WHERE service_id = ${serviceId}`;
  await sql`DELETE FROM services WHERE id = ${serviceId}`;
  await sql.end({ timeout: 5 });
}
