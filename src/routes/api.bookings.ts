import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { BookingApiError, createBooking } from "@/lib/booking/booking-api.server";

const bookingRequestSchema = z.object({
  barberId: z.string().trim().min(1).max(64),
  serviceIds: z.array(z.string().trim().min(1).max(64)).min(1).max(8)
    .refine((ids) => new Set(ids).size === ids.length, "خدمت تکراری انتخاب شده است."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(8).max(24),
  customerNote: z.string().trim().max(500).optional().default(""),
});

export const Route = createFileRoute("/api/bookings")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
        if (!z.string().uuid().safeParse(idempotencyKey).success) {
          return Response.json(
            { error: { code: "INVALID_IDEMPOTENCY_KEY", message: "شناسه یکتای درخواست معتبر نیست." } },
            { status: 400 },
          );
        }

        let payload: unknown;
        try {
          payload = await request.json();
        } catch {
          return Response.json(
            { error: { code: "INVALID_JSON", message: "اطلاعات ارسالی قابل خواندن نیست." } },
            { status: 400 },
          );
        }

        const parsed = bookingRequestSchema.safeParse(payload);
        if (!parsed.success) {
          return Response.json(
            { error: { code: "INVALID_REQUEST", message: "اطلاعات رزرو کامل یا معتبر نیست." } },
            { status: 400 },
          );
        }

        try {
          const result = await createBooking({
            ...parsed.data,
            idempotencyKey,
          });
          return Response.json(result, { status: result.replayed ? 200 : 201 });
        } catch (error) {
          if (error instanceof BookingApiError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status },
            );
          }
          return Response.json(
            { error: { code: "BOOKING_UNAVAILABLE", message: "ثبت نوبت موقتاً امکان‌پذیر نیست." } },
            { status: 503 },
          );
        }
      },
    },
  },
});
