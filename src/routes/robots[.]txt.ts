import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => {
        // Indexing is opt-in. Staging and any unconfigured environment stay
        // closed to crawlers; production must explicitly enable indexing.
        const indexingEnabled = process.env["SEO_INDEXING_ENABLED"] === "true";
        const origin = process.env["APP_PUBLIC_ORIGIN"]?.replace(/\\/$/, "");
        const content = indexingEnabled && origin
          ? `User-agent: *\\nAllow: /\\nSitemap: ${origin}/sitemap.xml\\n`
          : "User-agent: *\\nDisallow: /\\n";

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
