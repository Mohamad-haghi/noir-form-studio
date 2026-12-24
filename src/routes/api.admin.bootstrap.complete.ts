import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { isTrustedAdminOrigin } from "@/lib/admin/auth-session.server";
import { OwnerBootstrapError } from "@/lib/admin/owner-bootstrap.server";
import {
  clearOwnerSetupCookies,
  completeOwnerSetup,
  OwnerSetupWebError,
} from "@/lib/admin/owner-bootstrap-web.server";

const schema = z.object({ code: z.string().regex(/^\d{6}$/) }).strict();

export const Route = createFileRoute("/api/admin/bootstrap/complete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        try {
          const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
          if (type !== "application/json") {
            return Response.json({ error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "نوع اطلاعات ارسالی پشتیبانی نمی‌شود." } }, { status: 415, headers });
          }
          const length = Number(request.headers.get("content-length"));
          if (Number.isFinite(length) && length > 1024) {
            return Response.json({ error: { code: "BODY_TOO_LARGE", message: "حجم اطلاعات ارسالی بیش از حد مجاز است." } }, { status: 413, headers });
          }
          const parsed = schema.safeParse(await request.json());
          if (!parsed.success) {
            return Response.json({ error: { code: "INVALID_REQUEST", message: "کد تأیید باید شش رقم باشد." } }, { status: 400, headers });
          }
          const result = await completeOwnerSetup(request, parsed.data.code);
          for (const cookie of clearOwnerSetupCookies()) headers.append("Set-Cookie", cookie);
          return Response.json({ user: result.identity, recoveryCodes: result.recoveryCodes }, { status: 200, headers });
        } catch (error) {
          if (error instanceof OwnerBootstrapError) {
            const status = error.code === "BOOTSTRAP_ALREADY_COMPLETED" ? 409 : 400;
            return Response.json({ error: { code: error.code, message: error.message } }, { status, headers });
          }
          if (error instanceof OwnerSetupWebError) {
            return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
          }
          return Response.json({ error: { code: "SETUP_UNAVAILABLE", message: "تکمیل راه‌اندازی اولیه ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
