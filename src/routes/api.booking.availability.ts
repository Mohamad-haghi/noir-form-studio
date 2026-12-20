import { createFileRoute } from "@tanstack/react-router";

import { BookingApiError, getAvailableSlots } from "@/lib/booking/booking-api.server";

export const Route = createFileRoute("/api/booking/availability")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const barberId = url.searchParams.get("barberId") ?? "";
        const date = url.searchParams.get("date") ?? "";
        const serviceIds = (url.searchParams.get("serviceIds") ?? "")
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean);

        try {
          const slots = await getAvailableSlots(barberId, serviceIds, date);
          return Response.json({ slots });
        } catch (error) {
          if (error instanceof BookingApiError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status },
            );
          }
          return Response.json(
            { error: { code: "AVAILABILITY_UNAVAILABLE", message: "دریافت زمان‌های آزاد موقتاً امکان‌پذیر نیست." } },
            { status: 503 },
          );
        }
      },
    },
  },
});
