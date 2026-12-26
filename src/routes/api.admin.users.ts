import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError, isTrustedAdminOrigin } from "@/lib/admin/auth-session.server";
import { generateTotpSecret } from "@/lib/admin/auth-crypto.server";
import { BarberProvisionError, createBarberOperatorAdmin, resetBarberOperatorAdmin } from "@/lib/admin/owner-bootstrap.server";
import { requireAdminMutation, requireOwnerAdmin } from "@/lib/admin/authorization.server";
import { getDatabase } from "@/lib/db/client.server";

const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
const updateSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
}).strict();

class AdminUserMutationError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
  }
}

async function readJsonBody(request: Request): Promise<unknown> {
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > 4096) {
    throw new AdminUserMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new AdminUserMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) {
        await reader.cancel();
        throw new AdminUserMutationError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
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
    throw new AdminUserMutationError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  }
}

export const Route = createFileRoute("/api/admin/users")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
        if (contentType !== "application/json") {
          return Response.json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } }, { status: 415, headers });
        }
        try {
          const session = await requireOwnerAdmin(request);
          await requireAdminMutation(request, session);
          const body = await readJsonBody(request);
          if (!body || typeof body !== "object" || !("action" in body)) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "درخواست معتبر نیست." } }, { status: 400, headers });
          }
          if (body.action === "reset_operator") {
            const parsed = z.object({
              action: z.literal("reset_operator"),
              password: z.string().min(12).max(256),
              ownerPassword: z.string().min(1).max(256),
              ownerTotpCode: z.string().regex(/^\d{6}$/),
              totpSecret: z.string().regex(/^[A-Z2-7]{32}$/),
              totpCode: z.string().regex(/^\d{6}$/),
            }).strict().safeParse(body);
            if (!parsed.success) {
              return Response.json({ error: { code: "INVALID_REQUEST", message: "اطلاعات بازیابی حساب معتبر نیست." } }, { status: 400, headers });
            }
            const identity = await resetBarberOperatorAdmin({
              actorId: session.identity.id,
              actorPassword: parsed.data.ownerPassword,
              actorTotpCode: parsed.data.ownerTotpCode,
              password: parsed.data.password,
              totpSecret: parsed.data.totpSecret,
              totpCode: parsed.data.totpCode,
            });
            return Response.json({ user: identity, reset: true }, { status: 200, headers });
          }
          if (body.action === "start_provision") {
            const parsed = z.object({ action: z.literal("start_provision"), username: z.string().trim().min(3).max(64) }).strict().safeParse(body);
            if (!parsed.success) {
              return Response.json({ error: { code: "INVALID_REQUEST", message: "نام کاربری معتبر نیست." } }, { status: 400, headers });
            }
            const secret = generateTotpSecret();
            const label = encodeURIComponent(`HAGHI STUDIO:${parsed.data.username.trim()}`);
            const issuer = encodeURIComponent("HAGHI STUDIO");
            const provisioningUri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
            return Response.json({ secret, provisioningUri }, { status: 200, headers });
          }
          const parsed = z.object({
            action: z.literal("create_operator"),
            username: z.string().trim().min(3).max(64),
            password: z.string().min(12).max(256),
            ownerPassword: z.string().min(1).max(256),
            ownerTotpCode: z.string().regex(/^\d{6}$/),
            totpSecret: z.string().regex(/^[A-Z2-7]{32}$/),
            totpCode: z.string().regex(/^\d{6}$/),
          }).strict().safeParse(body);
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "اطلاعات ایجاد حساب معتبر نیست." } }, { status: 400, headers });
          }
          const result = await createBarberOperatorAdmin({
            actorId: session.identity.id,
            actorPassword: parsed.data.ownerPassword,
            actorTotpCode: parsed.data.ownerTotpCode,
            username: parsed.data.username,
            password: parsed.data.password,
            totpSecret: parsed.data.totpSecret,
            totpCode: parsed.data.totpCode,
          });
          return Response.json({ user: result.identity }, { status: 201, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          if (error instanceof BarberProvisionError) {
            const status = error.code === "OPERATOR_EXISTS" || error.code === "OPERATOR_NOT_FOUND" || error.code === "USERNAME_TAKEN" || error.code === "OWNER_MFA_REPLAY" ? 409 : error.code === "OWNER_AUTH_FAILED" ? 401 : 400;
            return Response.json({ error: { code: error.code, message: error.message } }, { status, headers });
          }
          return Response.json({ error: { code: "ADMIN_USER_CREATE_UNAVAILABLE", message: "ایجاد حساب آرایشگر موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
      GET: async ({ request }) => {
        try {
          await requireOwnerAdmin(request);
          if ([...new URL(request.url).searchParams].length > 0) {
            return Response.json(
              { error: { code: "INVALID_USERS_QUERY", message: "این مسیر پارامتر جست‌وجو نمی‌پذیرد." } },
              { status: 400, headers },
            );
          }
          const sql = getDatabase();
          const users = await sql`
            SELECT
              u.id,
              u.username,
              u.role,
              u.barber_id AS "barberId",
              barber.display_name AS "barberName",
              u.is_active AS "isActive",
              u.created_at AS "createdAt",
              u.last_login_at AS "lastLoginAt",
              (u.mfa_enrolled_at IS NOT NULL) AS "mfaEnrolled"
            FROM admin_users u
            LEFT JOIN barbers barber ON barber.id = u.barber_id
            ORDER BY
              CASE u.role WHEN 'owner_admin' THEN 0 ELSE 1 END,
              u.username_normalized ASC
          `;
          return Response.json({ users }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "ADMIN_USERS_UNAVAILABLE", message: "دریافت حساب‌های مدیریت موقتاً ممکن نیست." } }, { status: 503, headers });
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
          const session = await requireOwnerAdmin(request);
          await requireAdminMutation(request, session);
          const parsed = updateSchema.safeParse(await readJsonBody(request));
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "مشخصات تغییر حساب معتبر نیست." } }, { status: 400, headers });
          }
          const sql = getDatabase();
          const result = await sql.begin(async (tx) => {
            // Serialize account mutations using a stable lock order. Locking the
            // target first and then all owners can deadlock when two owners
            // concurrently deactivate different owner accounts.
            await tx`
              SELECT id FROM admin_users
              WHERE role = 'owner_admin' AND is_active = TRUE
              ORDER BY id
              FOR UPDATE
            `;
            const [target] = await tx`
              SELECT id, role, is_active AS "isActive"
              FROM admin_users
              WHERE id = ${parsed.data.userId}
              FOR UPDATE
            `;
            if (!target) throw new AdminUserMutationError("USER_NOT_FOUND", 404, "حساب مدیریت موردنظر پیدا نشد.");
            if (target["id"] === session.identity.id && !parsed.data.isActive) {
              throw new AdminUserMutationError("CANNOT_DISABLE_SELF", 409, "نمی‌توانید حسابی را که با آن وارد شده‌اید غیرفعال کنید.");
            }
            if (target["role"] === "owner_admin" && !parsed.data.isActive) {
              const [activeOwners] = await tx`
                SELECT COUNT(*)::int AS count
                FROM admin_users
                WHERE role = 'owner_admin' AND is_active = TRUE
              `;
              if (Number(activeOwners?.["count"] ?? 0) <= 1) {
                throw new AdminUserMutationError("LAST_ACTIVE_OWNER", 409, "حداقل یک حساب مالک فعال باید باقی بماند.");
              }
            }
            if (target["isActive"] === parsed.data.isActive) {
              return { user: { id: target["id"], isActive: target["isActive"] }, changed: false };
            }
            const [updated] = await tx`
              UPDATE admin_users
              SET is_active = ${parsed.data.isActive}, updated_at = NOW()
              WHERE id = ${target["id"]}
              RETURNING id, username, role, is_active AS "isActive"
            `;
            if (!parsed.data.isActive) {
              await tx`
                UPDATE admin_sessions
                SET revoked_at = NOW()
                WHERE admin_user_id = ${target["id"]} AND revoked_at IS NULL
              `;
            }
            await tx`
              INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
              VALUES (
                ${randomUUID()}, ${session.identity.id},
                ${parsed.data.isActive ? "admin.user.activate" : "admin.user.deactivate"},
                'admin_user', ${target["id"]}
              )
            `;
            return { user: updated, changed: true };
          });
          return Response.json(result, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError || error instanceof AdminUserMutationError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "ADMIN_USER_UPDATE_UNAVAILABLE", message: "تغییر حساب مدیریت موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
