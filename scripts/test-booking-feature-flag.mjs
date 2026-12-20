import assert from "node:assert/strict";

const { isPublicBookingEnabled } = await import("../src/lib/booking/feature-flags.server.ts");

const original = process.env["PUBLIC_BOOKING_ENABLED"];
try {
  delete process.env["PUBLIC_BOOKING_ENABLED"];
  assert.equal(isPublicBookingEnabled(), false, "unset flag must keep public booking disabled");

  process.env["PUBLIC_BOOKING_ENABLED"] = "false";
  assert.equal(isPublicBookingEnabled(), false, "false must keep public booking disabled");

  process.env["PUBLIC_BOOKING_ENABLED"] = "TRUE";
  assert.equal(isPublicBookingEnabled(), false, "flag must require exact lowercase true");

  process.env["PUBLIC_BOOKING_ENABLED"] = "true";
  assert.equal(isPublicBookingEnabled(), true, "explicit true must enable the feature for controlled tests");
  console.log("Public booking feature-flag tests passed.");
} finally {
  if (original === undefined) delete process.env["PUBLIC_BOOKING_ENABLED"];
  else process.env["PUBLIC_BOOKING_ENABLED"] = original;
}
