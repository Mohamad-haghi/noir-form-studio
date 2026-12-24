import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { isTrustedAdminOrigin } from "@/lib/admin/auth-session.server";
import { OwnerSetupWebError, startOwnerSetup } from "@/lib/admin/owner-bootstrap-web.server";

const schema = z.object({
  token: z.string().min(43).max(256),
  username: z.string().min(3).max(64),
  password: z.string().min(12).max(256),
}).strict();

async function readJson(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type !== "application/json") throw new OwnerSetupWebError("UNSUPPORTED_MEDIA_TYPE", 415, "نوع اطلاعات ارسالی پشتیبانی نمی‌شود.");
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > 16_384) throw new OwnerSetupWebError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
  const reader = request.body?.getReader();
  if (!reader) throw new OwnerSetupWebError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 16_384) {
        await reader.cancel();
        throw new OwnerSetupWebError("BODY_TOO_LARGE", 413, "حجم اطلاعات ارسالی بیش از حد مجاز است.");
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
  try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown; }
  catch { throw new OwnerSetupWebError("INVALID_JSON", 400, "اطلاعات ارسالی معتبر نیست."); }
}

export const Route = createFileRoute("/api/admin/bootstrap/start")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        try {
          const parsed = schema.safeParse(await readJson(request));
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "اطلاعات راه‌اندازی معتبر نیست." } }, { status: 400, headers });
          }
          const secure = process.env["APP_PUBLIC_ORIGIN"]?.startsWith("https://") ?? false;
          const result = await startOwnerSetup(parsed.data, secure);
          for (const cookie of result.cookies) headers.append("Set-Cookie", cookie);
          return Response.json({ secret: result.secret, provisioningUri: result.provisioningUri }, { status: 200, headers });
        } catch (error) {
          if (error instanceof OwnerSetupWebError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "SETUP_UNAVAILABLE", message: "راه‌اندازی اولیه موقتاً در دسترس نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
