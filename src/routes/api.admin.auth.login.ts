import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { AdminAuthError, isTrustedAdminOrigin, loginAdmin } from "@/lib/admin/auth-session.server";

const MAX_BODY_BYTES = 16 * 1024;
const loginSchema = z.object({
  username: z.string().trim().min(3).max(64),
  password: z.string().min(1).max(256),
  totpCode: z.string().regex(/^\d{6}$/).optional(),
  recoveryCode: z.string().min(32).max(64).optional(),
}).strict().refine(
  (value) => (typeof value.totpCode === "string") !== (typeof value.recoveryCode === "string"),
  { message: "Exactly one MFA factor is required." },
);

async function readJson(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") throw new AdminAuthError("UNSUPPORTED_MEDIA_TYPE", 415, "نوع اطلاعات ارسالی پشتیبانی نمی‌شود.");
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) throw new AdminAuthError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  const reader = request.body?.getReader();
  if (!reader) throw new AdminAuthError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new AdminAuthError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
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
    throw new AdminAuthError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  }
}

export const Route = createFileRoute("/api/admin/auth/login")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = new Headers({ "Cache-Control": "no-store", "Pragma": "no-cache" });
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        try {
          const parsed = loginSchema.safeParse(await readJson(request));
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "اطلاعات ورود معتبر نیست." } }, { status: 400, headers });
          }
          const result = await loginAdmin(parsed.data);
          for (const cookie of result.cookies) headers.append("Set-Cookie", cookie);
          return Response.json({ user: result.identity }, { status: 200, headers });
        } catch (error) {
          if (error instanceof AdminAuthError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "ورود مدیریت موقتاً در دسترس نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
