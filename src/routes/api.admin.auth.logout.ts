import { createFileRoute } from "@tanstack/react-router";

import {
  clearAuthCookies,
  getAdminSession,
  isTrustedAdminOrigin,
  logoutAdmin,
  verifyAdminCsrf,
} from "@/lib/admin/auth-session.server";

export const Route = createFileRoute("/api/admin/auth/logout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const headers = new Headers({ "Cache-Control": "no-store", "Pragma": "no-cache" });
        if (!isTrustedAdminOrigin(request)) {
          return Response.json({ error: { code: "INVALID_ORIGIN", message: "مبدأ درخواست معتبر نیست." } }, { status: 403, headers });
        }
        try {
          const session = await getAdminSession(request);
          if (!session) {
            for (const cookie of clearAuthCookies()) headers.append("Set-Cookie", cookie);
            return Response.json({ error: { code: "UNAUTHENTICATED", message: "نشست مدیریت معتبر نیست." } }, { status: 401, headers });
          }
          if (!await verifyAdminCsrf(request, session)) {
            return Response.json({ error: { code: "INVALID_CSRF", message: "درخواست امنیتی معتبر نیست." } }, { status: 403, headers });
          }
          await logoutAdmin(session.sessionId, session.identity.id);
          for (const cookie of clearAuthCookies()) headers.append("Set-Cookie", cookie);
          return Response.json({ ok: true }, { status: 200, headers });
        } catch {
          return Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "خروج از مدیریت موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
