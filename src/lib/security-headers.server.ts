export function applySecurityHeaders(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);

  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), geolocation=(), microphone=()");

  // Indexing is opt-in. Staging and newly provisioned hosts stay out of search
  // results until the production owner explicitly enables SEO indexing.
  if (process.env["SEO_INDEXING_ENABLED"] !== "true") {
    headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  // Render terminates public TLS at its edge and forwards plain HTTP to Node.
  // Use the explicitly configured canonical public origin to decide whether
  // HSTS is appropriate; do not infer it from untrusted forwarded headers.
  const configuredPublicOrigin = process.env["APP_PUBLIC_ORIGIN"];
  let publicOriginUsesHttps = false;
  if (configuredPublicOrigin) {
    try {
      publicOriginUsesHttps = new URL(configuredPublicOrigin).protocol === "https:";
    } catch {
      publicOriginUsesHttps = false;
    }
  } else {
    publicOriginUsesHttps = new URL(request.url).protocol === "https:";
  }

  if (publicOriginUsesHttps) {
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
