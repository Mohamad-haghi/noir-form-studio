import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => {
        // Crawling stays disabled until production indexing is explicitly enabled.
        const indexingEnabled = process.env["SEO_INDEXING_ENABLED"] === "true";
        const origin = process.env["APP_PUBLIC_ORIGIN"]?.replace(/\/+$/, "");
        const content = indexingEnabled && origin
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
