import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError, isTrustedAdminOrigin } from "@/lib/admin/auth-session.server";
import { requireAdminMutation, requireOperationalAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "ساعت معتبر نیست.");
const instantSchema = z.string().datetime({ offset: true }).refine((value) => Number.isFinite(Date.parse(value)), "زمان معتبر نیست.");

const workingHoursSchema = z.object({
  action: z.literal("set_working_hours"),
  barberId: z.string().trim().min(1).max(64),
  weekday: z.number().int().min(0).max(6),
  isOpen: z.boolean(),
  opensAt: timeSchema.nullable(),
  closesAt: timeSchema.nullable(),
}).strict();

const exceptionFields = {
  barberId: z.string().trim().min(1).max(64).nullable(),
  startsAt: instantSchema,
  endsAt: instantSchema,
  reason: z.string().trim().max(240).default(""),
};
const exceptionCreateSchema = z.object({
  action: z.literal("create_exception"),
  ...exceptionFields,
}).strict();
const exceptionUpdateSchema = z.object({
  action: z.literal("update_exception"),
  exceptionId: z.string().uuid(),
  ...exceptionFields,
}).strict();
const exceptionDeleteSchema = z.object({
  action: z.literal("delete_exception"),
  exceptionId: z.string().uuid(),
}).strict();

const mutationSchema = z.discriminatedUnion("action", [
  workingHoursSchema,
  exceptionCreateSchema,
  exceptionUpdateSchema,
  exceptionDeleteSchema,
]).superRefine((value, context) => {
  if (value.action === "set_working_hours") {
    if (value.isOpen && (!value.opensAt || !value.closesAt || value.opensAt >= value.closesAt)) {
      context.addIssue({ code: "custom", message: "برای روز کاری، ساعت شروع و پایان معتبر لازم است.", path: ["opensAt"] });
    }
    if (!value.isOpen && (value.opensAt !== null || value.closesAt !== null)) {
      context.addIssue({ code: "custom", message: "برای روز تعطیل، ساعت شروع و پایان باید خالی باشد.", path: ["opensAt"] });
    }
  }
});

class ScheduleMutationError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    throw new ScheduleMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ScheduleMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 4096) {
        await reader.cancel();
        throw new ScheduleMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new ScheduleMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  }
}

function assertValidInterval(startsAt: string, endsAt: string) {
  if (Date.parse(startsAt) >= Date.parse(endsAt)) {
    throw new ScheduleMutationError("INVALID_INTERVAL", 400, "زمان پایان باید بعد از زمان شروع باشد.");
  }
}

export const Route = createFileRoute("/api/admin/schedule")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const session = await requireOperationalAdmin(request);
          const sql = getDatabase();
          const [workingHours, exceptions] = await Promise.all([
            sql`
              SELECT
                wh.barber_id AS "barberId",
                barber.display_name AS "barberName",
                wh.weekday,
                wh.is_open AS "isOpen",
                wh.opens_at AS "opensAt",
                wh.closes_at AS "closesAt",
                wh.timezone
              FROM barber_working_hours wh
              INNER JOIN barbers barber ON barber.id = wh.barber_id
              WHERE barber.is_active = TRUE
                AND (${session.identity.barberId}::text IS NULL OR wh.barber_id = ${session.identity.barberId})
              ORDER BY barber.display_name, wh.weekday
            `,
            sql`
              SELECT
                se.id,
                se.barber_id AS "barberId",
                COALESCE(barber.display_name, 'همه آرایشگران') AS "barberName",
                se.starts_at_utc AS "startsAt",
                se.ends_at_utc AS "endsAt",
                se.reason
              FROM schedule_exceptions se
              LEFT JOIN barbers barber ON barber.id = se.barber_id
              WHERE (${session.identity.barberId}::text IS NULL OR se.barber_id IS NULL OR se.barber_id = ${session.identity.barberId})
              ORDER BY se.starts_at_utc ASC
              LIMIT 500
            `,
          ]);
          return Response.json({ timezone: "Asia/Tehran", workingHours, exceptions, limits: { exceptions: 500 } }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "ADMIN_SCHEDULE_UNAVAILABLE", message: "دریافت برنامه کاری موقتاً ممکن نیست." } }, { status: 503, headers });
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
            return Response.json({ error: { code: "INVALID_REQUEST", message: "اطلاعات تغییر برنامه کاری معتبر نیست." } }, { status: 400, headers });
          }
          const sql = getDatabase();
          const result = await sql.begin(async (tx) => {
            const input = parsed.data;
            if (session.identity.role === "barber_operator") {
              const ownBarberId = session.identity.barberId;
              if (!ownBarberId) throw new ScheduleMutationError("FORBIDDEN", 403, "حساب آرایشگر به پرونده فعال متصل نیست.");
              if (input.action === "set_working_hours" && input.barberId !== ownBarberId) {
                throw new ScheduleMutationError("FORBIDDEN", 403, "تغییر ساعات کاری فقط برای آرایشگر متصل به این حساب مجاز است.");
              }
              if ((input.action === "create_exception" || input.action === "update_exception") && input.barberId !== ownBarberId) {
                throw new ScheduleMutationError("FORBIDDEN", 403, "ثبت یا انتقال استثنا به آرایشگر دیگر یا کل سالن مجاز نیست.");
              }
            }
            if (input["action"] === "set_working_hours") {
              const barber = await tx`SELECT id FROM barbers WHERE id = ${input["barberId"]} AND is_active = TRUE FOR UPDATE`;
              if (barber.length === 0) throw new ScheduleMutationError("BARBER_NOT_FOUND", 404, "آرایشگر موردنظر پیدا نشد یا غیرفعال است.");
              const conflicts = await tx`
                SELECT id
                FROM bookings
                WHERE barber_id = ${input["barberId"]}
                  AND status = 'confirmed'
                  AND starts_at_utc > NOW()
                  AND EXTRACT(DOW FROM (starts_at_utc AT TIME ZONE 'Asia/Tehran')) = ${input["weekday"]}
                  AND (
                    ${input["isOpen"]} = FALSE
                    OR (starts_at_utc AT TIME ZONE 'Asia/Tehran')::time < ${input["opensAt"]}::time
                    OR (ends_at_utc AT TIME ZONE 'Asia/Tehran')::time > ${input["closesAt"]}::time
                  )
                LIMIT 1
                FOR UPDATE
              `;
              if (conflicts.length > 0) {
                throw new ScheduleMutationError("SCHEDULE_CONFLICT", 409, "این تغییر با یک رزرو قطعی آینده تداخل دارد؛ ابتدا زمان رزرو را با مشتری هماهنگ کنید.");
              }
              const rows = await tx`
                INSERT INTO barber_working_hours (barber_id, weekday, is_open, opens_at, closes_at, timezone)
                VALUES (
                  ${input["barberId"]}, ${input["weekday"]}, ${input["isOpen"]},
                  ${input["opensAt"]}, ${input["closesAt"]}, 'Asia/Tehran'
                )
                ON CONFLICT (barber_id, weekday) DO UPDATE
                SET is_open = EXCLUDED.is_open,
                    opens_at = EXCLUDED.opens_at,
                    closes_at = EXCLUDED.closes_at,
                    timezone = EXCLUDED.timezone
                RETURNING
                  barber_id AS "barberId", weekday, is_open AS "isOpen",
                  opens_at AS "opensAt", closes_at AS "closesAt", timezone
              `;
              await tx`
                INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
                VALUES (${randomUUID()}, ${session.identity.id}, 'admin.schedule.working_hours.update', 'barber_working_hours', ${input["barberId"] + ":" + input["weekday"]})
              `;
              return { workingHours: rows[0] };
            }

            if (input["action"] === "delete_exception") {
              const rows = await tx`
                DELETE FROM schedule_exceptions
                WHERE id = ${input["exceptionId"]}
                  AND (${session.identity.barberId}::text IS NULL OR barber_id = ${session.identity.barberId})
                RETURNING id, barber_id AS "barberId"
              `;
              if (rows.length === 0) throw new ScheduleMutationError("EXCEPTION_NOT_FOUND", 404, "تعطیلی یا استثنای موردنظر پیدا نشد.");
              await tx`
                INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
                VALUES (${randomUUID()}, ${session.identity.id}, 'admin.schedule.exception.delete', 'schedule_exception', ${input["exceptionId"]})
              `;
              return { exception: { id: input["exceptionId"], deleted: true } };
            }

            assertValidInterval(input["startsAt"], input["endsAt"]);
            if (input["barberId"]) {
              const barber = await tx`SELECT id FROM barbers WHERE id = ${input["barberId"]} AND is_active = TRUE FOR UPDATE`;
              if (barber.length === 0) throw new ScheduleMutationError("BARBER_NOT_FOUND", 404, "آرایشگر موردنظر پیدا نشد یا غیرفعال است.");
            } else {
              // Global exceptions serialize against booking creation for every active barber.
              await tx`SELECT id FROM barbers WHERE is_active = TRUE ORDER BY id FOR UPDATE`;
            }
            const conflicts = await tx`
              SELECT id
              FROM bookings
              WHERE status = 'confirmed'
                AND (${input["barberId"]}::text IS NULL OR barber_id = ${input["barberId"]})
                AND starts_at_utc < ${input["endsAt"]}::timestamptz
                AND ends_at_utc > ${input["startsAt"]}::timestamptz
              LIMIT 1
              FOR UPDATE
            `;
            if (conflicts.length > 0) {
              throw new ScheduleMutationError("SCHEDULE_CONFLICT", 409, "این تعطیلی با یک رزرو قطعی تداخل دارد؛ ابتدا زمان رزرو را با مشتری هماهنگ کنید.");
            }

            if (input["action"] === "create_exception") {
              const id = randomUUID();
              const rows = await tx`
                INSERT INTO schedule_exceptions (id, barber_id, starts_at_utc, ends_at_utc, reason)
                VALUES (${id}, ${input["barberId"]}, ${input["startsAt"]}, ${input["endsAt"]}, ${input["reason"]})
                RETURNING id, barber_id AS "barberId", starts_at_utc AS "startsAt", ends_at_utc AS "endsAt", reason
              `;
              await tx`
                INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
                VALUES (${randomUUID()}, ${session.identity.id}, 'admin.schedule.exception.create', 'schedule_exception', ${id})
              `;
              return { exception: rows[0] };
            }

            const rows = await tx`
              UPDATE schedule_exceptions
              SET barber_id = ${input["barberId"]},
                  starts_at_utc = ${input["startsAt"]},
                  ends_at_utc = ${input["endsAt"]},
                  reason = ${input["reason"]}
              WHERE id = ${input["exceptionId"]}
                AND (${session.identity.barberId}::text IS NULL OR barber_id = ${session.identity.barberId})
              RETURNING id, barber_id AS "barberId", starts_at_utc AS "startsAt", ends_at_utc AS "endsAt", reason
            `;
            if (rows.length === 0) throw new ScheduleMutationError("EXCEPTION_NOT_FOUND", 404, "تعطیلی یا استثنای موردنظر پیدا نشد.");
            await tx`
              INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
              VALUES (${randomUUID()}, ${session.identity.id}, 'admin.schedule.exception.update', 'schedule_exception', ${input["exceptionId"]})
            `;
            return { exception: rows[0] };
          });
          return Response.json(result, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError || error instanceof ScheduleMutationError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "ADMIN_SCHEDULE_UPDATE_UNAVAILABLE", message: "ذخیره برنامه کاری موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
