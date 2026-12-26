import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

import { renderErrorPage } from "./lib/error-page";

const cspReportOnlyMiddleware = createMiddleware().server(({ next, request }) => {
  // A fresh nonce is generated for each HTML document. Nonce-bearing HTML
  // must not be stored in a shared cache or reused for another visitor.
  if (!request.headers.get("accept")?.includes("text/html")) {
    return next();
  }

  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = Buffer.from(nonceBytes).toString("base64");

  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}' https://fonts.googleapis.com`,
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
  ].join("; ");

  setResponseHeader("Content-Security-Policy-Report-Only", policy);
  setResponseHeader("Cache-Control", "private, no-store");

  // Add a response-level indexing safeguard in non-indexable environments.
  // This complements robots.txt for crawlers that can fetch the HTML page.
  if (process.env["SEO_INDEXING_ENABLED"] !== "true") {
    setResponseHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return next({ context: { cspNonce: nonce } });
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [cspReportOnlyMiddleware, errorMiddleware, csrfMiddleware],
}));
