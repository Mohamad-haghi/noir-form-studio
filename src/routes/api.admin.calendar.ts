import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError } from "@/lib/admin/auth-session.server";
import { requireOperationalAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T12:00:00+03:30`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}, "تاریخ معتبر نیست.");

const querySchema = z.object({
  from: dateSchema,
  to: dateSchema,
}).strict();

const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };

export const Route = createFileRoute("/api/admin/calendar")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const session = await requireOperationalAdmin(request);
          const params = new URL(request.url).searchParams;
          for (const key of params.keys()) {
            if (!["from", "to"].includes(key) || params.getAll(key).length !== 1) {
              return Response.json(
                { error: { code: "INVALID_DATE_RANGE", message: "برای نمایش تقویم، تاریخ شروع و پایان معتبر لازم است." } },
                { status: 400, headers },
              );
            }
          }
          const parsed = querySchema.safeParse({
            from: params.get("from"),
            to: params.get("to"),
          });
          if (!parsed.success) {
            return Response.json(
              { error: { code: "INVALID_DATE_RANGE", message: "برای نمایش تقویم، تاریخ شروع و پایان معتبر لازم است." } },
              { status: 400, headers },
            );
          }

          const { from, to } = parsed.data;
          if (from > to) {
            return Response.json(
              { error: { code: "INVALID_DATE_RANGE", message: "تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد." } },
              { status: 400, headers },
            );
          }
          const start = Date.parse(`${from}T00:00:00Z`);
          const end = Date.parse(`${to}T00:00:00Z`);
          if (end - start > 31 * 24 * 60 * 60 * 1000) {
            return Response.json(
              { error: { code: "DATE_RANGE_TOO_LARGE", message: "بازه تقویم نمی‌تواند بیش از ۳۲ روز تقویمی باشد." } },
              { status: 400, headers },
            );
          }

          const sql = getDatabase();
          const rangeStart = `${from} 00:00:00`;
          const rangeEnd = `${to} 00:00:00`;
          const [bookings, workingHours, exceptions] = await Promise.all([
            sql`
              SELECT
                b.id,
                b.reference,
                b.barber_id AS "barberId",
                barber.display_name AS "barberName",
                b.customer_name AS "customerName",
                b.starts_at_utc AS "startsAt",
                b.ends_at_utc AS "endsAt",
                b.business_timezone AS timezone,
                b.status,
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
              WHERE b.starts_at_utc < ((${rangeEnd}::timestamp + INTERVAL '1 day') AT TIME ZONE 'Asia/Tehran')
                AND b.ends_at_utc > (${rangeStart}::timestamp AT TIME ZONE 'Asia/Tehran')
              GROUP BY b.id, barber.display_name
              ORDER BY b.starts_at_utc ASC
              LIMIT 500
            `,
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
              WHERE se.starts_at_utc < ((${rangeEnd}::timestamp + INTERVAL '1 day') AT TIME ZONE 'Asia/Tehran')
                AND se.ends_at_utc > (${rangeStart}::timestamp AT TIME ZONE 'Asia/Tehran')
              ORDER BY se.starts_at_utc ASC
              LIMIT 200
            `,
          ]);

          return Response.json({
            range: { from, to, timezone: "Asia/Tehran" },
            bookings,
            workingHours,
            exceptions,
            limits: { bookings: 500, exceptions: 200 },
          }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers },
            );
          }
          return Response.json(
            { error: { code: "ADMIN_CALENDAR_UNAVAILABLE", message: "دریافت تقویم مشترک موقتاً ممکن نیست." } },
            { status: 503, headers },
          );
        }
      },
    },
  },
});
