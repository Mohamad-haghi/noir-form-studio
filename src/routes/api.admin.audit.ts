import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError } from "@/lib/admin/auth-session.server";
import { requireOwnerAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
const cursorSchema = z.object({
  before: z.string().datetime({ offset: true }),
  beforeId: z.string().uuid(),
}).strict();

function parseQuery(request: Request) {
  const params = new URL(request.url).searchParams;
  for (const key of params.keys()) {
    if (!["limit", "before", "beforeId"].includes(key) || params.getAll(key).length !== 1) return null;
  }
  const limitText = params.get("limit") ?? "50";
  if (!/^(?:[1-9]\d?|100)$/.test(limitText)) return null;
  const before = params.get("before");
  const beforeId = params.get("beforeId");
  if ((before === null) !== (beforeId === null)) return null;
  if (before === null || beforeId === null) {
    return { limit: Number(limitText), cursor: null as null | { before: string; beforeId: string } };
  }
  const cursor = cursorSchema.safeParse({ before, beforeId });
  if (!cursor.success) return null;
  return { limit: Number(limitText), cursor: cursor.data };
}

export const Route = createFileRoute("/api/admin/audit")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          await requireOwnerAdmin(request);
          const query = parseQuery(request);
          if (!query) {
            return Response.json(
              { error: { code: "INVALID_AUDIT_QUERY", message: "پارامترهای دریافت سوابق معتبر نیستند." } },
              { status: 400, headers },
            );
          }
          const sql = getDatabase();
          const rows = query.cursor
            ? await sql`
                SELECT
                  event.id,
                  event.admin_user_id AS "actorId",
                  actor.username AS "actorUsername",
                  actor.role AS "actorRole",
                  event.action,
                  event.entity_type AS "entityType",
                  event.entity_id AS "entityId",
                  event.created_at AS "createdAt",
                  to_char(event.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorCreatedAt"
                FROM admin_audit_events event
                LEFT JOIN admin_users actor ON actor.id = event.admin_user_id
                WHERE (event.created_at, event.id) < (${query.cursor.before}::timestamptz, ${query.cursor.beforeId}::uuid)
                ORDER BY event.created_at DESC, event.id DESC
                LIMIT ${query.limit + 1}
              `
            : await sql`
                SELECT
                  event.id,
                  event.admin_user_id AS "actorId",
                  actor.username AS "actorUsername",
                  actor.role AS "actorRole",
                  event.action,
                  event.entity_type AS "entityType",
                  event.entity_id AS "entityId",
                  event.created_at AS "createdAt",
                  to_char(event.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "cursorCreatedAt"
                FROM admin_audit_events event
                LEFT JOIN admin_users actor ON actor.id = event.admin_user_id
                ORDER BY event.created_at DESC, event.id DESC
                LIMIT ${query.limit + 1}
              `;
          const hasMore = rows.length > query.limit;
          const events = rows.slice(0, query.limit);
          const last = events.at(-1) as { id: string; cursorCreatedAt: string } | undefined;
          return Response.json({
            events,
            pagination: {
              limit: query.limit,
              hasMore,
              nextCursor: hasMore && last
                ? { before: last.cursorCreatedAt, beforeId: last.id }
                : null,
            },
          }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json(
            { error: { code: "ADMIN_AUDIT_UNAVAILABLE", message: "دریافت سوابق مدیریتی موقتاً ممکن نیست." } },
            { status: 503, headers },
          );
        }
      },
    },
  },
});
