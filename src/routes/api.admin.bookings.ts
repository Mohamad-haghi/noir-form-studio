import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError } from "@/lib/admin/auth-session.server";
import { requireOperationalAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const dateSchema = z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/).refine((value) => {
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
          await requireOperationalAdmin(request);
          const url = new URL(request.url);
          const parsed = querySchema.safeParse({
            from: url.searchParams.get("from") ?? undefined,
            to: url.searchParams.get("to") ?? undefined,
            status: url.searchParams.get("status") ?? "all",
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
    },
  },
});
