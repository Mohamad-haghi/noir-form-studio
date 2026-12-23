import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { BookingApiError, createBooking } from "@/lib/booking/booking-api.server";
import { isPublicBookingEnabled } from "@/lib/booking/feature-flags.server";

const MAX_BODY_BYTES = 16 * 1024;

function noStoreJson(data: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  headers.set("Cache-Control", "no-store");
  return Response.json(data, { ...init, headers });
}

const bookingRequestSchema = z.object({
  barberId: z.string().trim().min(1).max(64),
  serviceIds: z.array(z.string().trim().min(1).max(64)).min(1).max(8)
    .refine((ids) => new Set(ids).size === ids.length, "خدمت تکراری انتخاب شده است."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(8).max(24),
  customerNote: z.string().trim().max(500).optional().default(""),
}).strict();

function getTrustedPublicOrigin(): string | null {
  const configured = process.env["APP_PUBLIC_ORIGIN"];
  if (!configured) return null;

  try {
    const url = new URL(configured);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }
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
  if (!reader) {
    throw new BookingApiError("INVALID_JSON", 400, "اطلاعات ارسالی قابل خواندن نیست.");
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BookingApiError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(body)) as unknown;
  } catch {
    throw new BookingApiError("INVALID_JSON", 400, "اطلاعات ارسالی قابل خواندن نیست.");
  }
}

export const Route = createFileRoute("/api/bookings")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isPublicBookingEnabled()) {
          return noStoreJson(
            { error: { code: "PUBLIC_BOOKING_DISABLED", message: "ثبت آنلاین نوبت در حال حاضر فعال نیست. برای هماهنگی با مجموعه تماس بگیرید." } },
            { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } },
          );
        }

        const publicOrigin = getTrustedPublicOrigin();
        const origin = request.headers.get("origin");
        if (!publicOrigin || !origin || origin !== publicOrigin) {
          return noStoreJson(
            { error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } },
            { status: 403 },
          );
        }

        const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (contentType !== "application/json") {
          return noStoreJson(
            { error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } },
            { status: 415 },
          );
        }

        const idempotencyKey = request.headers.get("Idempotency-Key") ?? "";
        if (!z.string().uuid().safeParse(idempotencyKey).success) {
          return noStoreJson(
            { error: { code: "INVALID_IDEMPOTENCY_KEY", message: "شناسه یکتای درخواست معتبر نیست." } },
            { status: 400 },
          );
        }

        let payload: unknown;
        try {
          payload = await readJsonBody(request);
        } catch (error) {
          const apiError = error instanceof BookingApiError
            ? error
            : new BookingApiError("INVALID_JSON", 400, "اطلاعات ارسالی قابل خواندن نیست.");
          return noStoreJson(
            { error: { code: apiError.code, message: apiError.message } },
            { status: apiError.status },
          );
        }

        const parsed = bookingRequestSchema.safeParse(payload);
        if (!parsed.success) {
          return noStoreJson(
            { error: { code: "INVALID_REQUEST", message: "اطلاعات رزرو کامل یا معتبر نیست." } },
            { status: 400 },
          );
        }

        try {
          const result = await createBooking({
            ...parsed.data,
            idempotencyKey,
          });
          return noStoreJson(result, { status: result.replayed ? 200 : 201 });
        } catch (error) {
          if (error instanceof BookingApiError) {
            return noStoreJson(
              { error: { code: error.code, message: error.message } },
              { status: error.status },
            );
          }
          return noStoreJson(
            { error: { code: "BOOKING_UNAVAILABLE", message: "ثبت نوبت موقتاً امکان‌پذیر نیست." } },
            { status: 503 },
          );
        }
      },
    },
  },
});
