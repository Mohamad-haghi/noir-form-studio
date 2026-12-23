import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";

import { requireAdminMutation, requireOperationalAdmin, requireOwnerAdmin } from "../src/lib/admin/authorization.server.ts";

import {
  encryptTotpSecret,
  generateTotp,
  generateTotpSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  hashAdminPassword,
} from "../src/lib/admin/auth-crypto.server.ts";

const databaseUrl = process.env["DATABASE_URL"];
const origin = process.env["APP_PUBLIC_ORIGIN"];
assert.ok(databaseUrl, "DATABASE_URL is required");
assert.ok(origin, "APP_PUBLIC_ORIGIN is required");
assert.ok(process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"], "CI admin rate-limit secret is required");
assert.ok(process.env["ADMIN_MFA_ENCRYPTION_KEY"], "CI MFA encryption key is required");

const sql = postgres(databaseUrl, { max: 2, prepare: false });
const userId = randomUUID();
const barberUserId = randomUUID();

const barberAId = `ci-auth-a-${barberUserId.slice(0, 8)}`;
const barberBId = `ci-auth-b-${barberUserId.slice(0, 8)}`;
const lifecycleBookingIds = [];
const barberUsername = `ci-barber-a-${barberUserId.slice(0, 8)}`;
const barberPassword = "CI-only-barber-passphrase-2026!";
const barberTotpSecret = generateTotpSecret();
const barberPasswordRecord = await hashAdminPassword(barberPassword);
const barberEncrypted = encryptTotpSecret(barberTotpSecret);
const username = `ci-admin-${userId.slice(0, 8)}`;
const password = "CI-only-admin-passphrase-2026!";
const totpSecret = generateTotpSecret();
const passwordRecord = await hashAdminPassword(password);
const encrypted = encryptTotpSecret(totpSecret);
const recoveryCode = generateRecoveryCodes(1)[0];
const recoveryCodeHash = hashRecoveryCode(recoveryCode);

function cookiesFrom(response) {
  const values = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  return values.filter(Boolean);
}

function cookieHeader(values) {
  return values.map((value) => value.split(";")[0]).join("; ");
}

function cookieValue(values, name) {
  const value = values.find((item) => item.startsWith(`${name}=`));
  assert.ok(value, `Expected ${name} cookie`);
  return value.split(";")[0].slice(name.length + 1);
}

async function loginAs(loginUsername, loginPassword, totpCode, requestOrigin = origin) {
  return fetch(new URL("/api/admin/auth/login", origin), {
    method: "POST",
    headers: { "content-type": "application/json", origin: requestOrigin },
    body: JSON.stringify({ username: loginUsername, password: loginPassword, totpCode }),
  });
}
async function loginWithRecovery(loginUsername, loginPassword, code) {
  return fetch(new URL("/api/admin/auth/login", origin), {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username: loginUsername, password: loginPassword, recoveryCode: code }),
  });
}
async function login(totpCode, requestOrigin = origin) {
  return loginAs(username, password, totpCode, requestOrigin);
}

try {
  await sql`
    INSERT INTO barbers (id, display_name) VALUES
      (${barberAId}, 'CI Barber A'),
      (${barberBId}, 'CI Barber B')
  `;

  await sql`
    INSERT INTO barber_working_hours (barber_id, weekday, is_open, opens_at, closes_at, timezone)
    VALUES
      (${barberAId}, 1, TRUE, '09:00', '23:00', 'Asia/Tehran'),
      (${barberBId}, 1, TRUE, '09:00', '23:00', 'Asia/Tehran')
  `;

  await sql`
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role,
      mfa_secret_ciphertext, mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at
    ) VALUES (
      ${userId}, ${username}, ${username}, ${passwordRecord.hash}, ${passwordRecord.salt}, 'owner_admin',
      ${encrypted.ciphertext}, ${encrypted.iv}, ${encrypted.tag}, NOW()
    )
  `;

  await sql`
    INSERT INTO admin_users (
      id, username, username_normalized, password_hash, password_salt, role, barber_id,
      mfa_secret_ciphertext, mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at
    ) VALUES (
      ${barberUserId}, ${barberUsername}, ${barberUsername},
      ${barberPasswordRecord.hash}, ${barberPasswordRecord.salt}, 'barber_operator', NULL,
      ${barberEncrypted.ciphertext}, ${barberEncrypted.iv}, ${barberEncrypted.tag}, NOW()
    )
  `;

  await sql`
    INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
    VALUES (${randomUUID()}, ${userId}, ${recoveryCodeHash})
  `;

  const currentCode = generateTotp(totpSecret);
  const invalidOrigin = await login(currentCode, "https://attacker.example");
  assert.equal(invalidOrigin.status, 403, "Login must reject an untrusted Origin");

  const responses = await Promise.all([login(currentCode), login(currentCode)]);
  const successful = responses.filter((response) => response.status === 200);
  const rejected = responses.filter((response) => response.status === 401);
  assert.equal(successful.length, 1, "Only one concurrent login may consume a TOTP step");
  assert.equal(rejected.length, 1, "A replayed TOTP step must be rejected");

  const response = successful[0];
  assert.equal(response.headers.get("cache-control"), "no-store");
  const payload = await response.json();
  assert.equal(payload.user.username, username);
  assert.equal(payload.user.role, "owner_admin");

  const setCookies = cookiesFrom(response);
  const sessionCookie = setCookies.find((value) => value.startsWith("haghi_admin_session="));
  const csrfCookie = setCookies.find((value) => value.startsWith("haghi_admin_csrf="));
  assert.ok(sessionCookie?.includes("HttpOnly"));
  assert.ok(sessionCookie?.includes("SameSite=Strict"));
  assert.ok(csrfCookie?.includes("SameSite=Strict"));
  assert.ok(!csrfCookie?.includes("HttpOnly"), "CSRF cookie must be readable by the browser client");

  const cookies = cookieHeader(setCookies);
  const me = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookies },
  });
  assert.equal(me.status, 200);
  const mePayload = await me.json();
  assert.equal(mePayload.user.id, userId);
  assert.equal(mePayload.user.barberId, null, "Owner identity must not be linked to a barber");

  const csrfToken = cookieValue(setCookies, "haghi_admin_csrf");
  const invalidCsrf = await fetch(new URL("/api/admin/auth/logout", origin), {
    method: "POST",
    headers: { origin, cookie: cookies, "x-csrf-token": "invalid" },
  });
  assert.equal(invalidCsrf.status, 403);

  const logout = await fetch(new URL("/api/admin/auth/logout", origin), {
    method: "POST",
    headers: { origin, cookie: cookies, "x-csrf-token": csrfToken },
  });
  assert.equal(logout.status, 200);
  assert.ok(cookiesFrom(logout).some((value) => value.startsWith("haghi_admin_session=;")));

  const afterLogout = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookies },
  });
  assert.equal(afterLogout.status, 401, "Revoked session must no longer authenticate");

  const recoveryLogin = await loginWithRecovery(username, password, recoveryCode);
  assert.equal(recoveryLogin.status, 200, "A valid recovery code must permit one MFA fallback login");
  const recoveryPayload = await recoveryLogin.json();
  assert.equal(recoveryPayload.user.id, userId);
  const replayedRecoveryLogin = await loginWithRecovery(username, password, recoveryCode);
  assert.equal(replayedRecoveryLogin.status, 401, "A consumed recovery code must never be reusable");

  const barberLogin = await loginAs(barberUsername, barberPassword, generateTotp(barberTotpSecret));
  assert.equal(barberLogin.status, 200);
  const barberLoginPayload = await barberLogin.clone().json();
  assert.equal(barberLoginPayload.user.barberId, null, "The shared operator identity must be salon-wide and not linked to one barber profile");
  const barberCookies = cookiesFrom(barberLogin);

  const ownBookingId = randomUUID();
  const foreignBookingId = randomUUID();
  const scopeDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(Date.now() + 2 * 24 * 60 * 60_000));
  const scopeBookingStart = new Date(`${scopeDate}T12:00:00+03:30`);
  const scopeBookingEnd = new Date(scopeBookingStart.getTime() + 60 * 60_000);
  lifecycleBookingIds.push(ownBookingId, foreignBookingId);
  for (const [id, barberId, customerName] of [
    [ownBookingId, barberAId, "CI Own Barber Customer"],
    [foreignBookingId, barberBId, "CI Other Barber Customer"],
  ]) {
    await sql`
      INSERT INTO bookings (
        id, reference, barber_id, customer_name, customer_phone, customer_note,
        starts_at_utc, ends_at_utc, business_timezone, status, idempotency_key, request_hash
      ) VALUES (
        ${id}, ${"CI-SCOPE-" + id.slice(0, 12)}, ${barberId}, ${customerName},
        '+989351112233', 'scope isolation test', ${scopeBookingStart}, ${scopeBookingEnd},
        'Asia/Tehran', 'confirmed', ${randomUUID()}, 'ci-scope-isolation'
      )
    `;
  }

  const unauthorizedBookings = await fetch(new URL("/api/admin/bookings", origin));
  assert.equal(unauthorizedBookings.status, 401, "Admin bookings must reject unauthenticated requests");
  const operationalBookings = await fetch(new URL("/api/admin/bookings", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(operationalBookings.status, 200, "Barber operators must read the shared bookings list");
  assert.equal(operationalBookings.headers.get("cache-control"), "no-store");
  const bookingsPayload = await operationalBookings.json();
  assert.ok(Array.isArray(bookingsPayload.bookings));
  assert.ok(bookingsPayload.bookings.some((booking) => booking.id === ownBookingId), "A barber operator must see their own booking");
  assert.ok(bookingsPayload.bookings.some((booking) => booking.id === foreignBookingId), "A barber operator must see the other barber booking in the shared salon list");
  const invalidBookingsFilter = await fetch(new URL("/api/admin/bookings?from=2026-12-22&to=2026-12-01", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(invalidBookingsFilter.status, 400, "Invalid date ranges must be rejected");
  const unknownBookingsFilter = await fetch(new URL("/api/admin/bookings?unexpected=1", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(unknownBookingsFilter.status, 400, "Unknown booking-list query parameters must be rejected");
  assert.equal((await unknownBookingsFilter.json()).error.code, "INVALID_FILTER");
  const duplicateBookingsFilter = await fetch(new URL("/api/admin/bookings?status=all&status=confirmed", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(duplicateBookingsFilter.status, 400, "Duplicate booking-list query parameters must be rejected");
  assert.equal((await duplicateBookingsFilter.json()).error.code, "INVALID_FILTER");
  const barberRequest = new Request(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  const operationalSession = await requireOperationalAdmin(barberRequest);
  assert.equal(operationalSession.identity.role, "barber_operator");
  const barberCsrf = cookieValue(barberCookies, "haghi_admin_csrf");
  const foreignBookingMutation = await fetch(new URL("/api/admin/bookings", origin), {
    method: "PATCH",
    headers: { origin, cookie: cookieHeader(barberCookies), "content-type": "application/json", "x-csrf-token": barberCsrf },
    body: JSON.stringify({ bookingId: foreignBookingId, action: "cancel" }),
  });
  assert.equal(foreignBookingMutation.status, 200, "A barber operator must be able to manage another barber booking");
  assert.equal((await foreignBookingMutation.json()).booking.status, "cancelled");

  const unauthorizedServices = await fetch(new URL("/api/admin/services", origin));
  assert.equal(unauthorizedServices.status, 401, "Admin services must reject unauthenticated requests");
  const operationalServices = await fetch(new URL("/api/admin/services", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(operationalServices.status, 200, "Barber operators must read the shared services catalog");
  const unknownServicesQuery = await fetch(new URL("/api/admin/services?unexpected=1", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(unknownServicesQuery.status, 400, "The services API must reject unsupported query parameters");
  assert.equal((await unknownServicesQuery.json()).error.code, "INVALID_SERVICES_QUERY");
  assert.equal(operationalServices.headers.get("cache-control"), "no-store");
  const servicesPayload = await operationalServices.json();
  assert.ok(Array.isArray(servicesPayload.services));
  assert.ok(servicesPayload.services.some((service) => service.id === "haircut"));

  const invalidServicesCsrf = await fetch(new URL("/api/admin/services", origin), {
    method: "PATCH",
    headers: {
      origin,
      cookie: cookieHeader(barberCookies),
      "content-type": "application/json",
      "x-csrf-token": "invalid",
    },
    body: JSON.stringify({ serviceId: "haircut", durationMinutes: 75 }),
  });
  assert.equal(invalidServicesCsrf.status, 403, "Service updates must reject invalid CSRF tokens");

  const updateService = async (durationMinutes, isActive) => fetch(new URL("/api/admin/services", origin), {
    method: "PATCH",
    headers: {
      origin,
      cookie: cookieHeader(barberCookies),
      "content-type": "application/json",
      "x-csrf-token": barberCsrf,
    },
    body: JSON.stringify({ serviceId: "haircut", durationMinutes, isActive }),
  });
  const changedServiceResponse = await updateService(75, false);
  assert.equal(changedServiceResponse.status, 403, "Barber operators must not change the shared service catalog");

  const unauthorizedCalendar = await fetch(new URL(`/api/admin/calendar?from=${scopeDate}&to=${scopeDate}`, origin));
  assert.equal(unauthorizedCalendar.status, 401, "The shared calendar must reject unauthenticated requests");
  const operationalCalendar = await fetch(new URL(`/api/admin/calendar?from=${scopeDate}&to=${scopeDate}`, origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(operationalCalendar.status, 200, "Barber operators must read the shared calendar");
  const unknownCalendarQuery = await fetch(new URL(`/api/admin/calendar?from=${scopeDate}&to=${scopeDate}&unexpected=1`, origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(unknownCalendarQuery.status, 400, "The calendar API must reject unsupported query parameters");
  const duplicateCalendarQuery = await fetch(new URL(`/api/admin/calendar?from=${scopeDate}&from=${scopeDate}&to=${scopeDate}`, origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(duplicateCalendarQuery.status, 400, "The calendar API must reject duplicate date parameters");
  assert.equal(operationalCalendar.headers.get("cache-control"), "no-store");
  const calendarPayload = await operationalCalendar.json();
  assert.equal(calendarPayload.range.timezone, "Asia/Tehran");
  assert.ok(Array.isArray(calendarPayload.bookings));
  assert.ok(calendarPayload.bookings.some((booking) => booking.id === ownBookingId), "A barber calendar must include its own booking");
  assert.ok(calendarPayload.bookings.some((booking) => booking.id === foreignBookingId), "A barber calendar must include other barbers bookings");
  assert.ok(Array.isArray(calendarPayload.workingHours));
  assert.ok(Array.isArray(calendarPayload.exceptions));
  assert.ok(calendarPayload.workingHours.some((hours) => hours.barberId === barberAId) && calendarPayload.workingHours.some((hours) => hours.barberId === barberBId), "Operators must read working hours for every active barber");
  assert.ok(calendarPayload.exceptions.every((exception) => exception.barberId === null || [barberAId, barberBId].includes(exception.barberId)), "Operators must read salon-wide and all barber-specific exceptions");
  const invalidCalendarRange = await fetch(new URL("/api/admin/calendar?from=2026-12-23&to=2026-12-01", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(invalidCalendarRange.status, 400, "The shared calendar must reject reversed date ranges");
  const oversizedCalendarRange = await fetch(new URL("/api/admin/calendar?from=2026-12-01&to=2027-01-15", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(oversizedCalendarRange.status, 400, "The shared calendar must cap date ranges");

  const testBarber = { id: barberAId };

  const scheduleTestBookingId = randomUUID();
  const tehranDateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const tehranDate = Object.fromEntries(tehranDateParts.map((part) => [part.type, part.value]));
  const scheduleTestDay = new Date(Date.UTC(
    Number(tehranDate.year), Number(tehranDate.month) - 1, Number(tehranDate.day) + 2,
  )).toISOString().slice(0, 10);
  const scheduleTestStart = new Date(`${scheduleTestDay}T15:00:00+03:30`);
  const scheduleTestEnd = new Date(scheduleTestStart.getTime() + 60 * 60_000);
  await sql`
    INSERT INTO bookings (
      id, reference, barber_id, customer_name, customer_phone, starts_at_utc, ends_at_utc,
      business_timezone, status, idempotency_key, request_hash
    ) VALUES (
      ${scheduleTestBookingId}, ${"CI-SCHEDULE-" + scheduleTestBookingId.slice(0, 12)}, ${testBarber.id},
      'CI Schedule Test', '+989351112233', ${scheduleTestStart}, ${scheduleTestEnd},
      'Asia/Tehran', 'confirmed', ${randomUUID()}, 'ci-schedule'
    )
  `;
  lifecycleBookingIds.push(scheduleTestBookingId);
  const scheduleLocal = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(scheduleTestStart);
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const scheduleWeekday = weekdayMap[scheduleLocal.find((part) => part.type === "weekday")?.value];
  const unauthorizedSchedule = await fetch(new URL("/api/admin/schedule", origin));
  assert.equal(unauthorizedSchedule.status, 401, "The schedule API must reject unauthenticated requests");
  const scheduleOpen = await fetch(new URL("/api/admin/schedule", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(scheduleOpen.status, 200, "Barber operators must read the schedule management API");
  const unknownScheduleQuery = await fetch(new URL("/api/admin/schedule?unexpected=1", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(unknownScheduleQuery.status, 400, "The schedule API must reject unsupported query parameters");
  assert.equal((await unknownScheduleQuery.json()).error.code, "INVALID_SCHEDULE_QUERY");
  assert.equal(scheduleOpen.headers.get("cache-control"), "no-store");
  const schedulePayload = await scheduleOpen.json();
  assert.equal(schedulePayload.timezone, "Asia/Tehran");
  assert.ok(Array.isArray(schedulePayload.workingHours));
  assert.ok(Array.isArray(schedulePayload.exceptions));
  const scheduleMutation = (payload) => fetch(new URL("/api/admin/schedule", origin), {
    method: "PATCH",
    headers: {
      origin, cookie: cookieHeader(barberCookies), "content-type": "application/json",
      "x-csrf-token": barberCsrf,
    },
    body: JSON.stringify(payload),
  });
  const invalidScheduleCsrf = await fetch(new URL("/api/admin/schedule", origin), {
    method: "PATCH",
    headers: { origin, cookie: cookieHeader(barberCookies), "content-type": "application/json", "x-csrf-token": "invalid" },
    body: JSON.stringify({ action: "set_working_hours", barberId: testBarber.id, weekday: scheduleWeekday, isOpen: false, opensAt: null, closesAt: null }),
  });
  assert.equal(invalidScheduleCsrf.status, 403, "Schedule changes must reject invalid CSRF tokens");
  const crossBarberHoursUpdate = await scheduleMutation({
    action: "set_working_hours", barberId: barberBId, weekday: scheduleWeekday,
    isOpen: true, opensAt: "09:00", closesAt: "23:00",
  });
  assert.equal(crossBarberHoursUpdate.status, 200, "A barber operator must be able to manage another barber schedule");
  const scheduleConflict = await scheduleMutation({
    action: "set_working_hours", barberId: testBarber.id, weekday: scheduleWeekday,
    isOpen: false, opensAt: null, closesAt: null,
  });
  assert.equal(scheduleConflict.status, 409, "Closing a day with a confirmed booking must be rejected");
  assert.equal((await scheduleConflict.json()).error.code, "SCHEDULE_CONFLICT");
  const validHoursUpdate = await scheduleMutation({
    action: "set_working_hours", barberId: testBarber.id, weekday: scheduleWeekday,
    isOpen: true, opensAt: "09:00", closesAt: "23:00",
  });
  assert.equal(validHoursUpdate.status, 200, "A non-conflicting working-hours update must succeed");
  const invalidHours = await scheduleMutation({
    action: "set_working_hours", barberId: testBarber.id, weekday: scheduleWeekday,
    isOpen: true, opensAt: "23:00", closesAt: "09:00",
  });
  assert.equal(invalidHours.status, 400, "Invalid working-hour ranges must be rejected");
  const overlapException = await scheduleMutation({
    action: "create_exception", barberId: testBarber.id,
    startsAt: new Date(scheduleTestStart.getTime() - 10 * 60_000).toISOString(),
    endsAt: new Date(scheduleTestEnd.getTime() + 10 * 60_000).toISOString(),
    reason: "CI conflict check",
  });
  assert.equal(overlapException.status, 409, "A schedule exception must not overlap a confirmed booking");
  const globalOverlapException = await scheduleMutation({
    action: "create_exception", barberId: null,
    startsAt: new Date(scheduleTestStart.getTime() - 10 * 60_000).toISOString(),
    endsAt: new Date(scheduleTestEnd.getTime() + 10 * 60_000).toISOString(),
    reason: "CI global conflict check",
  });
  assert.equal(globalOverlapException.status, 403, "An operator must not create salon-wide exceptions");
  const exceptionStart = new Date(Date.now() + 5 * 24 * 60 * 60_000);
  const exceptionEnd = new Date(exceptionStart.getTime() + 60 * 60_000);
  const createdExceptionResponse = await scheduleMutation({
    action: "create_exception", barberId: barberBId,
    startsAt: exceptionStart.toISOString(), endsAt: exceptionEnd.toISOString(), reason: "CI test",
  });
  assert.equal(createdExceptionResponse.status, 200, "A non-conflicting schedule exception must be created");
  const createdException = (await createdExceptionResponse.json()).exception;
  const updatedExceptionResponse = await scheduleMutation({
    action: "update_exception", exceptionId: createdException.id, barberId: barberAId,
    startsAt: exceptionStart.toISOString(), endsAt: exceptionEnd.toISOString(), reason: "CI updated",
  });
  assert.equal(updatedExceptionResponse.status, 200, "A schedule exception must be editable");
  const updatedException = (await updatedExceptionResponse.json()).exception;
  assert.equal(updatedException.reason, "CI updated");
  assert.equal(updatedException.barberId, barberAId, "Operators may transfer a barber-specific exception between barber profiles");
  const deletedExceptionResponse = await scheduleMutation({
    action: "delete_exception", exceptionId: createdException.id,
  });
  assert.equal(deletedExceptionResponse.status, 200, "A schedule exception must be deletable");

  const globalExceptionId = randomUUID();
  const globalExceptionStart = new Date(exceptionStart.getTime() + 24 * 60 * 60_000);
  const globalExceptionEnd = new Date(globalExceptionStart.getTime() + 60 * 60_000);
  await sql`
    INSERT INTO schedule_exceptions (id, barber_id, starts_at_utc, ends_at_utc, reason)
    VALUES (${globalExceptionId}, NULL, ${globalExceptionStart}, ${globalExceptionEnd}, 'CI owner-only exception')
  `;
  const updateGlobalException = await scheduleMutation({
    action: "update_exception", exceptionId: globalExceptionId, barberId: barberAId,
    startsAt: globalExceptionStart.toISOString(), endsAt: globalExceptionEnd.toISOString(), reason: "CI unauthorized update",
  });
  assert.equal(updateGlobalException.status, 404, "Operators must not modify an existing salon-wide exception");
  const removeGlobalException = await scheduleMutation({
    action: "delete_exception", exceptionId: globalExceptionId,
  });
  assert.equal(removeGlobalException.status, 404, "Operators must not remove a salon-wide exception");

  const scheduleAudit = await sql`
    SELECT COUNT(*)::int AS count FROM admin_audit_events
    WHERE action IN (
      'admin.schedule.working_hours.update',
      'admin.schedule.exception.create',
      'admin.schedule.exception.update',
      'admin.schedule.exception.delete'
    )
  `;
  assert.ok(scheduleAudit[0].count >= 4, "Schedule mutations must be audited");
  async function createLifecycleBooking(startOffsetMinutes, durationMinutes = 60, claimSlots = false) {
    const id = randomUUID();
    const startsAt = new Date(Date.now() + startOffsetMinutes * 60_000);
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
    lifecycleBookingIds.push(id);
    await sql`
      INSERT INTO bookings (
        id, reference, barber_id, customer_name, customer_phone, starts_at_utc, ends_at_utc,
        business_timezone, status, idempotency_key, request_hash
      ) VALUES (
        ${id}, ${"CI-LIFECYCLE-" + id.slice(0, 12)}, ${testBarber.id}, 'CI Lifecycle Test',
        '+989351112233', ${startsAt}, ${endsAt}, 'Asia/Tehran', 'confirmed', ${randomUUID()}, 'ci-lifecycle'
      )
    `;
    if (claimSlots && durationMinutes > 0) {
      await sql`
        INSERT INTO booking_slot_claims (barber_id, slot_start_utc, booking_id)
        SELECT ${testBarber.id}, ${startsAt}::timestamptz + (n * INTERVAL '1 minute'), ${id}
        FROM generate_series(0, ${durationMinutes - 1}) AS offsets(n)
      `;
    }
    return id;
  }
  const cancelId = await createLifecycleBooking(13 * 60, 60, true);
  const lateCancelId = await createLifecycleBooking(11 * 60);
  const noShowId = await createLifecycleBooking(-15);
  const completeId = await createLifecycleBooking(-61);
  const earlyNoShowId = await createLifecycleBooking(-5);
  const incompleteId = await createLifecycleBooking(-30);

  const unauthorizedLifecycle = await fetch(new URL("/api/admin/bookings", origin), {
    method: "PATCH", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ bookingId: cancelId, action: "cancel" }),
  });
  assert.equal(unauthorizedLifecycle.status, 401, "Booking mutations must reject unauthenticated requests");
  const invalidLifecycleCsrf = await fetch(new URL("/api/admin/bookings", origin), {
    method: "PATCH",
    headers: { origin, cookie: cookieHeader(barberCookies), "content-type": "application/json", "x-csrf-token": "invalid" },
    body: JSON.stringify({ bookingId: cancelId, action: "cancel" }),
  });
  assert.equal(invalidLifecycleCsrf.status, 403, "Booking mutations must reject invalid CSRF tokens");

  async function mutateBooking(bookingId, action) {
    return fetch(new URL("/api/admin/bookings", origin), {
      method: "PATCH",
      headers: { origin, cookie: cookieHeader(barberCookies), "content-type": "application/json", "x-csrf-token": barberCsrf },
      body: JSON.stringify({ bookingId, action }),
    });
  }
  const cancelled = await mutateBooking(cancelId, "cancel");
  assert.equal(cancelled.status, 200, "A booking more than 12 hours away may be cancelled online");
  assert.equal((await cancelled.json()).booking.status, "cancelled");
  const remainingClaims = await sql`SELECT COUNT(*)::int AS count FROM booking_slot_claims WHERE booking_id = ${cancelId}`;
  assert.equal(remainingClaims[0].count, 0, "Cancellation must release all slot claims");
  const repeatedCancel = await mutateBooking(cancelId, "cancel");
  assert.equal(repeatedCancel.status, 200, "Repeating the same cancellation is idempotent");
  assert.equal((await repeatedCancel.json()).booking.changed, false);

  const rejectedLateCancel = await mutateBooking(lateCancelId, "cancel");
  assert.equal(rejectedLateCancel.status, 409, "Online cancellation inside the 12-hour window must be rejected");
  assert.equal((await rejectedLateCancel.json()).error.code, "CANCELLATION_WINDOW_CLOSED");

  const noShow = await mutateBooking(noShowId, "no_show");
  assert.equal(noShow.status, 200, "A barber may mark no-show after the 10-minute grace period");
  assert.equal((await noShow.json()).booking.status, "no_show");

  const earlyNoShow = await mutateBooking(earlyNoShowId, "no_show");
  assert.equal(earlyNoShow.status, 409, "No-show must not be marked during the 10-minute grace period");
  const earlyComplete = await mutateBooking(incompleteId, "complete");
  assert.equal(earlyComplete.status, 409, "A booking cannot be completed before its end time");

  const completed = await mutateBooking(completeId, "complete");
  assert.equal(completed.status, 200, "A finished booking may be marked completed");
  assert.equal((await completed.json()).booking.status, "completed");

  const anonymizedBooking = await sql`
    SELECT customer_name AS "customerName", customer_phone AS "customerPhone",
      customer_note AS "customerNote", request_hash AS "requestHash",
      starts_at_utc AS "startsAt", ends_at_utc AS "endsAt"
    FROM bookings WHERE id = ${completeId}
  `;
  assert.equal(anonymizedBooking[0].customerName, "اطلاعات حذف شده", "Completed booking must not retain customer name");
  assert.equal(anonymizedBooking[0].customerPhone, "", "Completed booking must not retain customer phone");
  assert.equal(anonymizedBooking[0].customerNote, "", "Completed booking must not retain customer note");
  assert.equal(anonymizedBooking[0].requestHash, "anonymized", "Completed booking must not retain a payload-derived hash of personal data");
  assert.ok(anonymizedBooking[0].startsAt && anonymizedBooking[0].endsAt, "Non-personal schedule data must remain available");

  const completedListResponse = await fetch(new URL("/api/admin/bookings?status=completed", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(completedListResponse.status, 200, "Operators must still be able to view completed bookings");
  const completedList = (await completedListResponse.json()).bookings;
  const completedListItem = completedList.find((booking) => booking.id === completeId);
  assert.ok(completedListItem, "Completed booking must remain in the operational list");
  assert.equal(completedListItem.customerName, "اطلاعات حذف شده");
  assert.equal(completedListItem.customerPhone, "");
  assert.equal(completedListItem.customerNote, "");

  const repeatedComplete = await mutateBooking(completeId, "complete");
  assert.equal(repeatedComplete.status, 200, "Repeating completion must remain idempotent");
  assert.equal((await repeatedComplete.json()).booking.changed, false);

  const lifecycleAudit = await sql`
    SELECT COUNT(*)::int AS count FROM admin_audit_events
    WHERE entity_type = 'booking' AND entity_id IN (${cancelId}, ${noShowId}, ${completeId})
  `;
  assert.equal(lifecycleAudit[0].count, 3, "Each successful booking transition must be audited");

  const validMutationRequest = new Request(new URL("/api/admin/example", origin), {
    method: "POST",
    headers: {
      origin,
      cookie: cookieHeader(barberCookies),
      "x-csrf-token": barberCsrf,
    },
  });
  assert.equal(
    (await requireAdminMutation(validMutationRequest, operationalSession)).identity.role,
    "barber_operator",
  );
  const invalidMutationRequest = new Request(new URL("/api/admin/example", origin), {
    method: "POST",
    headers: {
      origin,
      cookie: cookieHeader(barberCookies),
      "x-csrf-token": "invalid",
    },
  });
  await assert.rejects(
    () => requireAdminMutation(invalidMutationRequest, operationalSession),
    (error) => error?.code === "INVALID_CSRF" && error.status === 403,
  );
  await assert.rejects(
    () => requireOwnerAdmin(barberRequest),
    (error) => error?.code === "FORBIDDEN" && error.status === 403,
    "Barber operator must never pass the owner-only guard",
  );

  const ownerCookies = cookiesFrom(recoveryLogin);
  const ownerCsrf = cookieValue(ownerCookies, "haghi_admin_csrf");

  const sessionCookieName = new URL(origin).protocol === "https:"
    ? "__Host-haghi_admin_session"
    : "haghi_admin_session";
  const csrfCookieName = new URL(origin).protocol === "https:"
    ? "__Host-haghi_admin_csrf"
    : "haghi_admin_csrf";
  async function insertTestSession(options = {}) {
    const id = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const csrf = randomBytes(32).toString("base64url");
    const now = Date.now();
    const createdAt = options.createdAt ?? new Date(now);
    const idleExpiresAt = options.idleExpiresAt ?? new Date(now + 30 * 60_000);
    const absoluteExpiresAt = options.absoluteExpiresAt ?? new Date(now + 8 * 60 * 60_000);
    await sql`
      INSERT INTO admin_sessions (
        id, admin_user_id, token_hash, csrf_token_hash, created_at, last_seen_at,
        idle_expires_at, absolute_expires_at, mfa_verified_at
      ) VALUES (
        ${id}, ${userId},
        ${createHash("sha256").update(token).digest("hex")},
        ${createHash("sha256").update(csrf).digest("hex")},
        ${createdAt}, ${createdAt}, ${idleExpiresAt}, ${absoluteExpiresAt}, ${createdAt}
      )
    `;
    return {
      id,
      csrf,
      cookies: `${sessionCookieName}=${token}; ${csrfCookieName}=${csrf}`,
    };
  }

  const concurrentSession = await insertTestSession();
  const originalOwnerSession = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  const concurrentOwnerSession = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: concurrentSession.cookies },
  });
  assert.equal(originalOwnerSession.status, 200, "The original owner session must remain active");
  assert.equal(concurrentOwnerSession.status, 200, "A second concurrent session for the same owner must be accepted");
  const logoutConcurrent = await fetch(new URL("/api/admin/auth/logout", origin), {
    method: "POST",
    headers: { origin, cookie: concurrentSession.cookies, "x-csrf-token": concurrentSession.csrf },
  });
  assert.equal(logoutConcurrent.status, 200, "A concurrent session must be independently revocable");
  const revokedConcurrentSession = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: concurrentSession.cookies },
  });
  assert.equal(revokedConcurrentSession.status, 401, "Logging out one session must revoke that session");
  const originalAfterConcurrentLogout = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(originalAfterConcurrentLogout.status, 200, "Logging out one session must not revoke other active sessions");

  const idleExpiredSession = await insertTestSession({
    idleExpiresAt: new Date(Date.now() - 60_000),
    absoluteExpiresAt: new Date(Date.now() + 60 * 60_000),
  });
  const expiredIdleResponse = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: idleExpiredSession.cookies },
  });
  assert.equal(expiredIdleResponse.status, 401, "An idle-expired session must not authenticate");

  const absoluteExpiry = new Date(Date.now() + 60_000);
  const nearAbsoluteExpirySession = await insertTestSession({
    createdAt: new Date(Date.now() - 7 * 60 * 60_000 - 59 * 60_000),
    idleExpiresAt: absoluteExpiry,
    absoluteExpiresAt: absoluteExpiry,
  });
  const nearAbsoluteResponse = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: nearAbsoluteExpirySession.cookies },
  });
  assert.equal(nearAbsoluteResponse.status, 200, "A session may remain active immediately before its absolute expiry");
  const refreshedExpiry = await sql`
    SELECT idle_expires_at AS "idleExpiresAt", absolute_expires_at AS "absoluteExpiresAt"
    FROM admin_sessions WHERE id = ${nearAbsoluteExpirySession.id}
  `;
  assert.equal(
    new Date(refreshedExpiry[0].idleExpiresAt).getTime(),
    new Date(refreshedExpiry[0].absoluteExpiresAt).getTime(),
    "Refreshing activity must never extend idle expiry beyond the absolute session expiry",
  );
  const unauthorizedAdminUsers = await fetch(new URL("/api/admin/users", origin));
  assert.equal(unauthorizedAdminUsers.status, 401, "Administrative account listing must require authentication");
  const ownerUsersResponse = await fetch(new URL("/api/admin/users", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(ownerUsersResponse.status, 200, "Owners must be able to list administrative accounts");
  const unknownUsersQuery = await fetch(new URL("/api/admin/users?unexpected=1", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(unknownUsersQuery.status, 400, "The users API must reject unsupported query parameters");
  assert.equal((await unknownUsersQuery.json()).error.code, "INVALID_USERS_QUERY");
  assert.equal(ownerUsersResponse.headers.get("cache-control"), "no-store");
  const ownerUsersPayload = await ownerUsersResponse.json();
  assert.ok(ownerUsersPayload.users.some((item) => item.id === userId));
  assert.ok(ownerUsersPayload.users.some((item) => item.id === barberUserId));
  const operatorAccounts = ownerUsersPayload.users.filter((item) => item.role === "barber_operator");
  assert.equal(operatorAccounts.length, 1, "The salon must have exactly one shared operational login");
  assert.equal(operatorAccounts[0].id, barberUserId);
  assert.equal(operatorAccounts[0].barberId, null, "The shared operational login must not be tied to a single barber profile");
  assert.ok(!JSON.stringify(ownerUsersPayload).includes("password_hash"), "Account listing must never expose password hashes");

  const ownerBookingsResponse = await fetch(new URL("/api/admin/bookings", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(ownerBookingsResponse.status, 200);
  const ownerBookings = (await ownerBookingsResponse.json()).bookings;
  assert.ok(ownerBookings.some((booking) => booking.id === ownBookingId));
  assert.ok(ownerBookings.some((booking) => booking.id === foreignBookingId), "Owner must retain visibility across all barbers");
  const ownerCalendarResponse = await fetch(new URL(`/api/admin/calendar?from=${scopeDate}&to=${scopeDate}`, origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(ownerCalendarResponse.status, 200);
  const ownerCalendar = await ownerCalendarResponse.json();
  assert.ok(ownerCalendar.bookings.some((booking) => booking.id === ownBookingId));
  assert.ok(ownerCalendar.bookings.some((booking) => booking.id === foreignBookingId), "Owner calendar must include all barbers");
  const ownerServiceUpdate = await fetch(new URL("/api/admin/services", origin), {
    method: "PATCH",
    headers: { origin, cookie: cookieHeader(ownerCookies), "content-type": "application/json", "x-csrf-token": ownerCsrf },
    body: JSON.stringify({ serviceId: "haircut", durationMinutes: 65 }),
  });
  assert.equal(ownerServiceUpdate.status, 200, "Owner must retain shared service catalog control");
  const ownerServiceRestore = await fetch(new URL("/api/admin/services", origin), {
    method: "PATCH",
    headers: { origin, cookie: cookieHeader(ownerCookies), "content-type": "application/json", "x-csrf-token": ownerCsrf },
    body: JSON.stringify({ serviceId: "haircut", durationMinutes: 60 }),
  });
  assert.equal(ownerServiceRestore.status, 200);

  const barberUsersResponse = await fetch(new URL("/api/admin/users", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(barberUsersResponse.status, 403, "Barber operators must not list administrative accounts");

  const unauthorizedAudit = await fetch(new URL("/api/admin/audit", origin));
  assert.equal(unauthorizedAudit.status, 401, "Audit history must reject unauthenticated requests");
  const operatorAudit = await fetch(new URL("/api/admin/audit", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(operatorAudit.status, 403, "Barber operators must not read administrative audit history");
  const invalidAuditLimit = await fetch(new URL("/api/admin/audit?limit=101", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(invalidAuditLimit.status, 400, "Audit page size must be bounded");
  const duplicateAuditLimit = await fetch(new URL("/api/admin/audit?limit=1&limit=2", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(duplicateAuditLimit.status, 400, "Duplicate audit query parameters must be rejected");
  const invalidAuditCursor = await fetch(new URL("/api/admin/audit?before=not-a-date&beforeId=not-a-uuid", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(invalidAuditCursor.status, 400, "Audit pagination cursor must be validated");
  const auditPage = await fetch(new URL("/api/admin/audit?limit=1", origin), {
    headers: { cookie: cookieHeader(ownerCookies) },
  });
  assert.equal(auditPage.status, 200, "Owners must be able to read audit history");
  assert.equal(auditPage.headers.get("cache-control"), "no-store");
  const auditPayload = await auditPage.json();
  assert.equal(auditPayload.events.length, 1);
  assert.equal(auditPayload.pagination.limit, 1);
  assert.equal(auditPayload.pagination.hasMore, true, "Audit history must expose a next page when older events exist");
  assert.ok(auditPayload.pagination.nextCursor);
  assert.ok(!JSON.stringify(auditPayload).match(/password|token_hash|csrf|mfa_secret|recovery_code_hash/i), "Audit API must not expose credentials or secret material");
  const nextAuditPage = await fetch(new URL(
    "/api/admin/audit?limit=1&before=" +
      encodeURIComponent(auditPayload.pagination.nextCursor.before) +
      "&beforeId=" + encodeURIComponent(auditPayload.pagination.nextCursor.beforeId),
    origin,
  ), { headers: { cookie: cookieHeader(ownerCookies) } });
  assert.equal(nextAuditPage.status, 200, "A valid audit cursor must load the next page");
  const nextAuditPayload = await nextAuditPage.json();
  assert.equal(nextAuditPayload.events.length, 1);
  assert.notEqual(nextAuditPayload.events[0].id, auditPayload.events[0].id, "Audit pagination must not repeat the previous event");

  async function updateAdminUser(targetId, isActive) {
    return fetch(new URL("/api/admin/users", origin), {
      method: "PATCH",
      headers: {
        origin, cookie: cookieHeader(ownerCookies), "content-type": "application/json",
        "x-csrf-token": ownerCsrf,
      },
      body: JSON.stringify({ userId: targetId, isActive }),
    });
  }
  const selfDisable = await updateAdminUser(userId, false);
  assert.equal(selfDisable.status, 409, "An owner cannot deactivate their own active account");
  const lastOwnerDisable = await updateAdminUser(userId, false);
  assert.equal(lastOwnerDisable.status, 409, "The final active owner account cannot be deactivated");
  const disableBarber = await updateAdminUser(barberUserId, false);
  assert.equal(disableBarber.status, 200, "An owner may deactivate an operational account");
  assert.equal((await disableBarber.json()).user.isActive, false);
  const revokedBarberSession = await fetch(new URL("/api/admin/auth/me", origin), {
    headers: { cookie: cookieHeader(barberCookies) },
  });
  assert.equal(revokedBarberSession.status, 401, "Deactivation must revoke all active sessions");
  const reactivateBarber = await updateAdminUser(barberUserId, true);
  assert.equal(reactivateBarber.status, 200, "An owner may reactivate an operational account");
  assert.equal((await reactivateBarber.json()).user.isActive, true);
  const userAudit = await sql`
    SELECT COUNT(*)::int AS count FROM admin_audit_events
    WHERE admin_user_id = ${userId} AND entity_type = 'admin_user'
      AND entity_id = ${barberUserId}
      AND action IN ('admin.user.deactivate', 'admin.user.activate')
  `;
  assert.equal(userAudit[0].count, 2, "Account status changes must be audited");

  // Earlier recovery-code replay checks intentionally count as failed login attempts.
  // Reset this test user's keyed throttle row to isolate the exact boundary below.
  const usernameHash = createHmac("sha256", process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"])
    .update(username)
    .digest("hex");
  await sql`DELETE FROM admin_login_attempts WHERE username_hash = ${usernameHash}`;

  const badPassword = await fetch(new URL("/api/admin/auth/login", origin), {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username, password: "incorrect-password", totpCode: generateTotp(totpSecret) }),
  });
  assert.equal(badPassword.status, 401);
  assert.match((await badPassword.json()).error.message, /نام کاربری، رمز عبور یا کد تأیید معتبر نیست/);

  // The per-username throttle must allow ten failed attempts in one window,
  // then reject the next attempt without disclosing whether the username exists.
  for (let attempt = 1; attempt < 10; attempt += 1) {
    const failedLogin = await loginAs(username, "incorrect-password", generateTotp(totpSecret));
    assert.equal(failedLogin.status, 401, `Failed login attempt ${attempt + 1} must retain the generic response`);
  }
  const throttledLogin = await loginAs(username, "incorrect-password", generateTotp(totpSecret));
  assert.equal(throttledLogin.status, 429, "The eleventh failed login attempt in one window must be throttled");
  assert.match((await throttledLogin.json()).error.message, /تعداد تلاش‌های ورود بیش از حد مجاز است/);

  const throttledRows = await sql`
    SELECT username_hash, attempts
    FROM admin_login_attempts
    WHERE username_hash = ${usernameHash}
  `;
  assert.equal(throttledRows.length, 1, "Failed attempts must be aggregated by keyed username hash");
  assert.equal(Number(throttledRows[0].attempts), 10, "The throttle counter must stop at ten attempts");
  assert.ok(!JSON.stringify(throttledRows).includes(username), "Throttle state must not store the raw username");

  console.log("Admin authentication API integration tests passed.");
} finally {
  for (const bookingId of lifecycleBookingIds) await sql`DELETE FROM bookings WHERE id = ${bookingId}`;
  await sql`DELETE FROM admin_users WHERE id IN (${userId}, ${barberUserId})`;
  await sql`DELETE FROM barbers WHERE id IN (${barberAId}, ${barberBId})`;
  const secret = process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"];
  const usernameHash = createHmac("sha256", secret).update(username).digest("hex");
  const barberUsernameHash = createHmac("sha256", secret).update(barberUsername).digest("hex");
  await sql`DELETE FROM admin_login_attempts WHERE username_hash IN (${usernameHash}, ${barberUsernameHash})`;
  await sql.end();
}
