import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { BookingApiError, cancelCustomerBooking } from "@/lib/booking/booking-api.server";
import { isPublicBookingEnabled } from "@/lib/booking/feature-flags.server";

const MAX_BODY_BYTES = 4096;
const cancellationSchema = z.object({
  bookingReference: z.string().trim().toUpperCase().regex(/^HS-\d{8}-[A-F0-9]{6}$/),
  customerPhone: z.string().trim().min(8).max(24),
}).strict();

function trustedPublicOrigin() {
  const configured = process.env["APP_PUBLIC_ORIGIN"];
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    throw new BookingApiError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new BookingApiError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BookingApiError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new BookingApiError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  }
}

export const Route = createFileRoute("/api/bookings/cancel")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isPublicBookingEnabled()) {
          return Response.json(
            { error: { code: "PUBLIC_BOOKING_DISABLED", message: "مدیریت آنلاین نوبت در حال حاضر فعال نیست. برای هماهنگی با مجموعه تماس بگیرید." } },
            { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } },
          );
        }

        const origin = request.headers.get("origin");
        const expectedOrigin = trustedPublicOrigin();
        if (!expectedOrigin || !origin || origin !== expectedOrigin) {
          return Response.json(
            { error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } },
            { status: 403, headers: { "Cache-Control": "no-store" } },
          );
        }
        const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (contentType !== "application/json") {
          return Response.json(
            { error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } },
            { status: 415, headers: { "Cache-Control": "no-store" } },
          );
        }

        try {
          const payload = await readJsonBody(request);
          const parsed = cancellationSchema.safeParse(payload);
          if (!parsed.success) {
            return Response.json(
              { error: { code: "INVALID_REQUEST", message: "کد پیگیری یا شماره تماس معتبر نیست." } },
              { status: 400, headers: { "Cache-Control": "no-store" } },
            );
          }
          const result = await cancelCustomerBooking(parsed.data);
          return Response.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
        } catch (error) {
          if (error instanceof BookingApiError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers: { "Cache-Control": "no-store" } },
            );
          }
          return Response.json(
            { error: { code: "CANCELLATION_UNAVAILABLE", message: "لغو نوبت موقتاً امکان‌پذیر نیست." } },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
