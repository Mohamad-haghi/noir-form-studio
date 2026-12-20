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
const requestBody = {
  barberId: "vahid-haghi",
  serviceIds: [serviceId],
  date: "2026-12-21",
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


async function assertRequestGuards() {
  const endpoint = baseUrl + "/api/bookings";
  const payload = JSON.stringify(requestBody);
  const crossOrigin = await fetch(endpoint, {
    method: "POST",
    headers: { origin: "https://attacker.example", "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: payload,
  });
  assert.equal(crossOrigin.status, 403, "cross-origin booking requests must be rejected");

  const missingOrigin = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: payload,
  });
  assert.equal(missingOrigin.status, 403, "requests without an Origin header must be rejected");

  const wrongType = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/x-www-form-urlencoded", "Idempotency-Key": randomUUID() },
    body: "barberId=vahid-haghi",
  });
  assert.equal(wrongType.status, 415, "non-JSON booking requests must be rejected");

  const malformedJson = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: "{",
  });
  assert.equal(malformedJson.status, 400, "malformed JSON must be rejected");

  const oversized = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json", "Idempotency-Key": randomUUID() },
    body: JSON.stringify({ note: "x".repeat(20 * 1024) }),
  });
  assert.equal(oversized.status, 413, "oversized request bodies must be rejected");

  const invalidKey = await fetch(endpoint, {
    method: "POST",
    headers: { origin: baseUrl, "content-type": "application/json", "Idempotency-Key": "not-a-uuid" },
    body: payload,
  });
  assert.equal(invalidKey.status, 400, "invalid idempotency keys must be rejected");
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

  const availabilityUrl = `${baseUrl}/api/booking/availability?barberId=vahid-haghi&date=2026-12-21&serviceIds=${serviceId}`;
  const beforeResponse = await fetch(availabilityUrl);
  assert.equal(beforeResponse.status, 200, "availability endpoint should respond");
  const before = await beforeResponse.json();
  assert.ok(before.slots.some((slot) => slot.time === "09:00"), "09:00 should initially be available");

  const competingResponses = await Promise.all(
    idempotencyKeys.map((key) => postBooking(key)),
  );
  const statuses = competingResponses.map((response) => response.status).sort();
  assert.deepEqual(statuses, [201, 409], "exactly one concurrent booking must win");

  const winnerIndex = competingResponses.findIndex((response) => response.status === 201);
  const winnerKey = idempotencyKeys[winnerIndex];
  const winnerBody = await competingResponses[winnerIndex].json();
  assert.ok(winnerBody.booking.reference, "successful booking should return a reference");
  assert.equal(winnerBody.replayed, false);

  const replayResponse = await postBooking(winnerKey);
  assert.equal(replayResponse.status, 200, "same idempotency key and payload should replay safely");
  const replayBody = await replayResponse.json();
  assert.equal(replayBody.booking.reference, winnerBody.booking.reference);
  assert.equal(replayBody.replayed, true);

  const changedPayload = { ...requestBody, time: "09:30" };
  const reusedKeyResponse = await postBooking(winnerKey, changedPayload);
  assert.equal(reusedKeyResponse.status, 409, "same idempotency key with a different payload must be rejected");
  const reusedKeyBody = await reusedKeyResponse.json();
  assert.equal(reusedKeyBody.error.code, "IDEMPOTENCY_KEY_REUSED");

  const afterResponse = await fetch(availabilityUrl);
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

  process.stdout.write("Booking API concurrency, idempotency, availability and rate-limit tests passed.\n");
} finally {
  for (const key of [...idempotencyKeys, ...rateLimitKeys]) {
    await sql`DELETE FROM bookings WHERE idempotency_key = ${key}`;
  }
  await sql`DELETE FROM booking_rate_limits WHERE phone_hash = ${rateLimitPhoneHash}`;
  await sql`DELETE FROM barber_services WHERE service_id = ${serviceId}`;
  await sql`DELETE FROM services WHERE id = ${serviceId}`;
  await sql.end({ timeout: 5 });
}
