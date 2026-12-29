import { createFileRoute } from "@tanstack/react-router";

import { getPublicSiteOrigin } from "@/lib/seo";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => {
        // Crawling stays disabled until production indexing is explicitly enabled.
        const origin = getPublicSiteOrigin();
        const content = origin
          ? ["User-agent: *", "Allow: /", "Sitemap: " + origin + "/sitemap.xml", ""].join("\n")
          : ["User-agent: *", "Disallow: /", ""].join("\n");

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
