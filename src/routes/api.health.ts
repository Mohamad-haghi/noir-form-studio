import { createFileRoute } from "@tanstack/react-router";

import { getDatabase } from "@/lib/db/client.server";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const db = getDatabase();
          const result = await db`SELECT 1 AS ok`;
          const connected = result[0]?.["ok"] === 1;

          return Response.json(
            { status: connected ? "ok" : "unavailable", database: connected ? "connected" : "unavailable" },
            { status: connected ? 200 : 503 },
          );
        } catch {
          return Response.json(
            { status: "unavailable", database: "unavailable" },
            { status: 503 },
          );
        }
      },
    },
  },
});
