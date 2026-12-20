import { createFileRoute } from "@tanstack/react-router";

import { getAdminSession } from "@/lib/admin/auth-session.server";

export const Route = createFileRoute("/api/admin/auth/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const headers = { "Cache-Control": "no-store", "Pragma": "no-cache" };
        try {
          const session = await getAdminSession(request);
          if (!session) {
            return Response.json({ error: { code: "UNAUTHENTICATED", message: "برای ادامه وارد حساب مدیریت شوید." } }, { status: 401, headers });
          }
          return Response.json({ user: session.identity }, { status: 200, headers });
        } catch {
          return Response.json({ error: { code: "AUTH_UNAVAILABLE", message: "بررسی نشست مدیریت موقتاً ممکن نیست." } }, { status: 503, headers });
        }
      },
    },
  },
});
