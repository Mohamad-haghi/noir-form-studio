import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { AdminAuthError, isTrustedAdminOrigin } from "@/lib/admin/auth-session.server";
import { requireAdminMutation, requireOperationalAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const mutationSchema = z.object({ bookingId: z.string().uuid(), action: z.enum(["cancel", "complete", "no_show"]) }).strict();
const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
class BookingMutationError extends Error { constructor(readonly code: string, readonly status: number, message: string) { super(message); } }
async function readJsonBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > 4096) throw new BookingMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  const reader = request.body?.getReader();
  if (!reader) throw new BookingMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = []; let total = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > 4096) { await reader.cancel(); throw new BookingMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است."); } chunks.push(value); } } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown; } catch { throw new BookingMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست."); }
}

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T12:00:00+03:30`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "تاریخ معتبر نیست.");

const querySchema = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  status: z.enum(["confirmed", "cancelled", "completed", "no_show", "all"]).optional().default("all"),
}).strict();

export const Route = createFileRoute("/api/admin/bookings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
        try {
          const session = await requireOperationalAdmin(request);
          const params = new URL(request.url).searchParams;
          for (const key of params.keys()) {
            if (!["from", "to", "status"].includes(key) || params.getAll(key).length !== 1) {
              return Response.json(
                { error: { code: "INVALID_FILTER", message: "فیلترهای تاریخ یا وضعیت معتبر نیستند." } },
                { status: 400, headers },
              );
            }
          }
          const parsed = querySchema.safeParse({
            from: params.get("from") ?? undefined,
            to: params.get("to") ?? undefined,
            status: params.get("status") ?? "all",
          });
          if (!parsed.success) {
            return Response.json(
              { error: { code: "INVALID_FILTER", message: "فیلترهای تاریخ یا وضعیت معتبر نیستند." } },
              { status: 400, headers },
            );
          }

          const { from, to, status } = parsed.data;
          if (from && to && from > to) {
            return Response.json(
              { error: { code: "INVALID_DATE_RANGE", message: "بازه تاریخ معتبر نیست." } },
              { status: 400, headers },
            );
          }
          if (from && to) {
            const start = Date.parse(`${from}T00:00:00Z`);
            const end = Date.parse(`${to}T00:00:00Z`);
            if (end - start > 31 * 24 * 60 * 60 * 1000) {
              return Response.json(
                { error: { code: "DATE_RANGE_TOO_LARGE", message: "بازه گزارش نمی‌تواند بیش از ۳۱ روز باشد." } },
                { status: 400, headers },
              );
            }
          }

          const sql = getDatabase();
          const rows = await sql`
            SELECT
              b.id,
              b.reference,
              b.barber_id AS "barberId",
              barber.display_name AS "barberName",
              b.customer_name AS "customerName",
              b.customer_phone AS "customerPhone",
              b.customer_note AS "customerNote",
              b.starts_at_utc AS "startsAt",
              b.ends_at_utc AS "endsAt",
              b.business_timezone AS timezone,
              b.status,
              b.created_at AS "createdAt",
              COALESCE(
                json_agg(
                  json_build_object(
                    'serviceId', bs.service_id,
                    'name', bs.service_name_snapshot,
                    'durationMinutes', bs.duration_minutes_snapshot,
                    'position', bs.position
                  ) ORDER BY bs.position
                ) FILTER (WHERE bs.booking_id IS NOT NULL),
                '[]'::json
              ) AS services
            FROM bookings b
            INNER JOIN barbers barber ON barber.id = b.barber_id
            LEFT JOIN booking_services bs ON bs.booking_id = b.id
            WHERE
              (${from ?? null}::text IS NULL OR b.starts_at_utc >= (${from ?? null}::date::timestamp AT TIME ZONE 'Asia/Tehran'))
              AND (${to ?? null}::text IS NULL OR b.starts_at_utc < ((${to ?? null}::date + 1)::timestamp AT TIME ZONE 'Asia/Tehran'))
              AND (${status} = 'all' OR b.status = ${status})
            GROUP BY b.id, barber.display_name
            ORDER BY b.starts_at_utc ASC
            LIMIT 200
          `;
          return Response.json({ bookings: rows, limit: 200 }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers },
            );
          }
          return Response.json(
            { error: { code: "ADMIN_BOOKINGS_UNAVAILABLE", message: "دریافت فهرست نوبت‌ها موقتاً ممکن نیست." } },
            { status: 503, headers },
          );
        }
      },

      PATCH: async ({ request }) => {
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (contentType !== "application/json") {
          return Response.json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } }, { status: 415, headers });
        }
        try {
          const session = await requireOperationalAdmin(request);
          await requireAdminMutation(request, session);
          const parsed = mutationSchema.safeParse(await readJsonBody(request));
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "درخواست تغییر وضعیت رزرو معتبر نیست." } }, { status: 400, headers });
          }
          const { bookingId, action } = parsed.data;
          const nextStatus = action === "cancel" ? "cancelled" : action === "complete" ? "completed" : "no_show";
          const sql = getDatabase();
          const result = await sql.begin(async (tx) => {
            const rows = await tx`
              SELECT id, status,
                (starts_at_utc >= NOW() + INTERVAL '12 hours') AS "canCancel",
                (ends_at_utc <= NOW()) AS "canComplete",
                (starts_at_utc <= NOW() - INTERVAL '10 minutes') AS "canMarkNoShow"
              FROM bookings
              WHERE id = ${bookingId}
              FOR UPDATE
            `;
            const booking = rows[0];
            if (!booking) throw new BookingMutationError("BOOKING_NOT_FOUND", 404, "رزرو موردنظر پیدا نشد.");
            if (booking["status"] === nextStatus) return { id: bookingId, status: nextStatus, changed: false };
            if (booking["status"] !== "confirmed") throw new BookingMutationError("INVALID_STATUS_TRANSITION", 409, "وضعیت فعلی رزرو اجازه این تغییر را نمی‌دهد.");
            if (action === "cancel" && !booking["canCancel"]) throw new BookingMutationError("CANCELLATION_WINDOW_CLOSED", 409, "لغو آنلاین فقط تا ۱۲ ساعت پیش از شروع نوبت امکان‌پذیر است؛ لطفاً با سالن تماس بگیرید.");
            if (action === "complete" && !booking["canComplete"]) throw new BookingMutationError("BOOKING_NOT_FINISHED", 409, "ثبت پایان خدمت پیش از زمان پایان نوبت مجاز نیست.");
            if (action === "no_show" && !booking["canMarkNoShow"]) throw new BookingMutationError("NO_SHOW_TOO_EARLY", 409, "ثبت عدم حضور فقط پس از گذشت ۱۰ دقیقه از زمان شروع نوبت مجاز است.");
            if (action === "cancel") await tx`DELETE FROM booking_slot_claims WHERE booking_id = ${bookingId}`;
            if (action === "complete") {
              // Customer identity is needed only until the appointment is finished.
              // Clear direct identifiers and the payload-derived hash in the same transaction
              // that marks the booking complete; keep schedule/service/status records.
              await tx`
                UPDATE bookings
                SET status = 'completed',
                    customer_name = 'اطلاعات حذف شده',
                    customer_phone = '',
                    customer_note = '',
                    request_hash = 'anonymized',
                    updated_at = NOW()
                WHERE id = ${bookingId} AND status = 'confirmed'
              `;
            } else {
              await tx`UPDATE bookings SET status = ${nextStatus}, updated_at = NOW() WHERE id = ${bookingId} AND status = 'confirmed'`;
            }
            await tx`
              INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
              VALUES (${randomUUID()}, ${session.identity.id}, ${"admin.booking." + action}, 'booking', ${bookingId})
            `;
            return { id: bookingId, status: nextStatus, changed: true };
          });
          return Response.json({ booking: result }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          if (error instanceof BookingMutationError) return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          return Response.json({ error: { code: "ADMIN_BOOKING_UPDATE_UNAVAILABLE", message: "ذخیره وضعیت رزرو موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
