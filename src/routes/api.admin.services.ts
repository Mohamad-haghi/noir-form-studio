import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import {
  AdminAuthError,
  isTrustedAdminOrigin,
} from "@/lib/admin/auth-session.server";
import {
  requireAdminMutation,
  requireOperationalAdmin,
  requireOwnerAdmin,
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

async function readJsonBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    throw new Error("BODY_TOO_LARGE");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new Error("INVALID_JSON");
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 4096) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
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
    throw new Error("INVALID_JSON");
  }
}

export const Route = createFileRoute("/api/admin/services")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const session = await requireOperationalAdmin(request);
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
                  FILTER (WHERE bs.barber_id IS NOT NULL
                    AND (${session.identity.barberId}::text IS NULL OR bs.barber_id = ${session.identity.barberId})),
                ARRAY[]::text[]
              ) AS "barberIds"
            FROM services s
            LEFT JOIN barber_services bs ON bs.service_id = s.id
            WHERE (${session.identity.barberId}::text IS NULL OR EXISTS (
              SELECT 1 FROM barber_services scoped
              WHERE scoped.service_id = s.id AND scoped.barber_id = ${session.identity.barberId}
            ))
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
          const session = await requireOwnerAdmin(request);
          await requireAdminMutation(request, session);
          let payload: unknown;
          try {
            payload = await readJsonBody(request);
          } catch (error) {
            const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
            return Response.json(
              {
                error: {
                  code: tooLarge ? "BODY_TOO_LARGE" : "INVALID_JSON",
                  message: tooLarge ? "حجم اطلاعات ارسالی بیش از حد مجاز است." : "اطلاعات ارسالی معتبر نیست.",
                },
              },
              { status: tooLarge ? 413 : 400, headers: responseHeaders },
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
          const rows = await sql.begin(async (tx) => {
            const updated = await tx`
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
            if (updated.length > 0) {
              await tx`
                INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
                VALUES (${randomUUID()}, ${session.identity.id}, 'admin.service.update', 'service', ${serviceId})
              `;
            }
            return updated;
          });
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
