/**
 * Public customer booking is intentionally disabled by default.
 * Production must opt in explicitly only after owner approval and acceptance testing.
 */
export function isPublicBookingEnabled(): boolean {
  return process.env["PUBLIC_BOOKING_ENABLED"] === "true";
}
