import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots[.]txt")({
  server: {
    handlers: {
      GET: async () => {
        // Indexing is opt-in. Staging and any unconfigured environment stay
        // closed to crawlers; production must explicitly enable indexing.
        const indexingEnabled = process.env["SEO_INDEXING_ENABLED"] === "true";
        const content = indexingEnabled
          ? "User-agent: *\nAllow: /\n"
          : "User-agent: *\nDisallow: /\n";

        return new Response(content, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
