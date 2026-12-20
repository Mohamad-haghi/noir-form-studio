import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  AdminAuthError,
  isTrustedAdminOrigin,
} from "@/lib/admin/auth-session.server";
import {
  requireAdminMutation,
  requireOperationalAdmin,
} from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const updateSchema = z.object({
  serviceId: z.string().trim().min(1).max(64),
  durationMinutes: z.number().int().min(15).max(240).optional(),
  isActive: z.boolean().optional(),
}).strict().refine(
  (value) => value.durationMinutes !== undefined || value.isActive !== undefined,
  "حداقل یک مشخصه برای تغییر لازم است.",
);

const responseHeaders = {
  "Cache-Control": "no-store",
  Pragma: "no-cache",
};

export const Route = createFileRoute("/api/admin/services")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireOperationalAdmin(request);
          const sql = getDatabase();
          const services = await sql`
            SELECT
              s.id,
              s.name,
              s.description,
              s.duration_minutes AS "durationMinutes",
              s.is_active AS "isActive",
              s.sort_order AS "sortOrder",
              COALESCE(
                array_agg(bs.barber_id ORDER BY bs.barber_id)
                  FILTER (WHERE bs.barber_id IS NOT NULL),
                ARRAY[]::text[]
              ) AS "barberIds"
            FROM services s
            LEFT JOIN barber_services bs ON bs.service_id = s.id
            GROUP BY s.id
            ORDER BY s.sort_order ASC, s.name ASC
          `;
          return Response.json({ services }, { status: 200, headers: responseHeaders });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers: responseHeaders },
            );
          }
          return Response.json(
            { error: { code: "ADMIN_SERVICES_UNAVAILABLE", message: "دریافت فهرست خدمات موقتاً ممکن نیست." } },
            { status: 503, headers: responseHeaders },
          );
        }
      },
      PATCH: async ({ request }) => {
        if (!isTrustedAdminOrigin(request)) {
          return Response.json(
            { error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } },
            { status: 403, headers: responseHeaders },
          );
        }
        const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (contentType !== "application/json") {
          return Response.json(
            { error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } },
            { status: 415, headers: responseHeaders },
          );
        }

        try {
          const session = await requireOperationalAdmin(request);
          await requireAdminMutation(request, session);
          const contentLength = Number(request.headers.get("content-length"));
          if (Number.isFinite(contentLength) && contentLength > 4096) {
            return Response.json(
              { error: { code: "BODY_TOO_LARGE", message: "حجم اطلاعات ارسالی بیش از حد مجاز است." } },
              { status: 413, headers: responseHeaders },
            );
          }

          let payload: unknown;
          try {
            payload = await request.json();
          } catch {
            return Response.json(
              { error: { code: "INVALID_JSON", message: "اطلاعات ارسالی معتبر نیست." } },
              { status: 400, headers: responseHeaders },
            );
          }
          const parsed = updateSchema.safeParse(payload);
          if (!parsed.success) {
            return Response.json(
              { error: { code: "INVALID_REQUEST", message: "مشخصات خدمت معتبر نیست." } },
              { status: 400, headers: responseHeaders },
            );
          }

          const { serviceId, durationMinutes, isActive } = parsed.data;
          const sql = getDatabase();
          const rows = await sql`
            UPDATE services
            SET
              duration_minutes = COALESCE(${durationMinutes ?? null}::integer, duration_minutes),
              is_active = COALESCE(${isActive ?? null}::boolean, is_active),
              updated_at = NOW()
            WHERE id = ${serviceId}
            RETURNING
              id,
              name,
              description,
              duration_minutes AS "durationMinutes",
              is_active AS "isActive",
              sort_order AS "sortOrder"
          `;
          if (rows.length === 0) {
            return Response.json(
              { error: { code: "SERVICE_NOT_FOUND", message: "خدمت موردنظر پیدا نشد." } },
              { status: 404, headers: responseHeaders },
            );
          }
          return Response.json({ service: rows[0] }, { status: 200, headers: responseHeaders });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json(
              { error: { code: error.code, message: error.message } },
              { status: error.status, headers: responseHeaders },
            );
          }
          return Response.json(
            { error: { code: "ADMIN_SERVICE_UPDATE_UNAVAILABLE", message: "ذخیره تغییرات خدمت موقتاً ممکن نیست." } },
            { status: 503, headers: responseHeaders },
          );
        }
      },
    },
  },
});
