import { createFileRoute } from "@tanstack/react-router";

import { BookingApiError, getAvailableSlots } from "@/lib/booking/booking-api.server";
import { isPublicBookingEnabled } from "@/lib/booking/feature-flags.server";

const MAX_BARBER_ID_LENGTH = 64;
const MAX_SERVICE_IDS_QUERY_LENGTH = 8 * 64 + 7;

export const Route = createFileRoute("/api/booking/availability")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!isPublicBookingEnabled()) {
          return Response.json(
            { error: { code: "PUBLIC_BOOKING_DISABLED", message: "نمایش زمان‌های آزاد برای رزرو آنلاین در حال حاضر فعال نیست." } },
            { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } },
          );
        }

        const url = new URL(request.url);
        const barberId = url.searchParams.get("barberId") ?? "";
        const date = url.searchParams.get("date") ?? "";
        const rawServiceIds = url.searchParams.get("serviceIds") ?? "";
        if (
          barberId.length > MAX_BARBER_ID_LENGTH ||
          date.length > 10 ||
          rawServiceIds.length > MAX_SERVICE_IDS_QUERY_LENGTH
        ) {
          return Response.json(
            { error: { code: "INVALID_QUERY", message: "آرایشگر و خدمات انتخاب‌شده معتبر نیستند." } },
            { status: 400, headers: { "Cache-Control": "no-store" } },
          );
        }
        const serviceIds = rawServiceIds
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);

        try {
          const slots = await getAvailableSlots(barberId, serviceIds, date);
          return Response.json({ slots }, { headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          if (error instanceof BookingApiError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers: { "Cache-Control": "no-store" } },
            );
          }
          return Response.json(
            { error: { code: "AVAILABILITY_UNAVAILABLE", message: "دریافت زمان‌های آزاد موقتاً امکان‌پذیر نیست." } },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
