export function applySecurityHeaders(response: Response, request: Request): Response {
  const headers = new Headers(response.headers);

  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), geolocation=(), microphone=()");

  // Indexing is opt-in. Staging and newly provisioned hosts stay out of search
  // results until the production owner explicitly enables SEO indexing.
  if (process.env["SEO_INDEXING_ENABLED"] !== "true") {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  // Only emit HSTS when the request itself is HTTPS. Do not trust forwarded
  // protocol headers until the deployment's trusted-proxy boundary is defined.
  if (new URL(request.url).protocol === "https:") {
    headers.set("Strict-Transport-Security", "max-age=31536000");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
