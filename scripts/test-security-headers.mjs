import assert from "node:assert/strict";
import { applySecurityHeaders } from "../src/lib/security-headers.server.ts";

const originalIndexingSetting = process.env["SEO_INDEXING_ENABLED"];
const originalPublicOrigin = process.env["APP_PUBLIC_ORIGIN"];
delete process.env["SEO_INDEXING_ENABLED"];
delete process.env["APP_PUBLIC_ORIGIN"];

const original = new Response("preserved body", {
  status: 201,
  statusText: "Created",
  headers: { "content-type": "text/plain", "x-existing": "preserved" },
});

const httpResponse = applySecurityHeaders(original.clone(), new Request("http://localhost:3000/"));
assert.equal(httpResponse.status, 201);
assert.equal(httpResponse.statusText, "Created");
assert.equal(await httpResponse.text(), "preserved body");
assert.equal(httpResponse.headers.get("x-existing"), "preserved");
assert.equal(httpResponse.headers.get("X-Content-Type-Options"), "nosniff");
assert.equal(httpResponse.headers.get("X-Frame-Options"), "SAMEORIGIN");
assert.equal(httpResponse.headers.get("Referrer-Policy"), "strict-origin-when-cross-origin");
assert.equal(httpResponse.headers.get("Permissions-Policy"), "camera=(), geolocation=(), microphone=()");
assert.equal(httpResponse.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");
assert.equal(httpResponse.headers.get("Strict-Transport-Security"), null);

const httpsResponse = applySecurityHeaders(
  new Response("secure response", { status: 500 }),
  new Request("https://example.test/"),
);
assert.equal(httpsResponse.status, 500);
assert.equal(await httpsResponse.text(), "secure response");
assert.equal(httpsResponse.headers.get("Strict-Transport-Security"), "max-age=31536000");
assert.equal(httpsResponse.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive");

// Render terminates public TLS before forwarding HTTP to the Node process.
// The canonical HTTPS origin therefore enables HSTS even when the internal
// request URL is HTTP; no forwarded request header is trusted for this choice.
process.env["APP_PUBLIC_ORIGIN"] = "https://haghi-studio-staging.onrender.com";
const renderEdgeHttpsResponse = applySecurityHeaders(
  new Response("render edge response"),
  new Request("http://internal-service:10000/", {
    headers: { "x-forwarded-proto": "https" },
  }),
);
assert.equal(renderEdgeHttpsResponse.headers.get("Strict-Transport-Security"), "max-age=31536000");

// A client-supplied X-Forwarded-Proto value cannot enable HSTS when the
// configured canonical origin is HTTP.
process.env["APP_PUBLIC_ORIGIN"] = "http://localhost:3000";
const spoofedForwardedProto = applySecurityHeaders(
  new Response("untrusted proxy header"),
  new Request("http://localhost:3000/", {
    headers: { "x-forwarded-proto": "https" },
  }),
);
assert.equal(spoofedForwardedProto.headers.get("Strict-Transport-Security"), null);

process.env["SEO_INDEXING_ENABLED"] = "true";
process.env["APP_PUBLIC_ORIGIN"] = "https://studio.example";
const indexableProductionResponse = applySecurityHeaders(
  new Response("production response"),
  new Request("http://internal-service:10000/"),
);
assert.equal(indexableProductionResponse.headers.get("X-Robots-Tag"), null);
assert.equal(indexableProductionResponse.headers.get("Strict-Transport-Security"), "max-age=31536000");

if (originalIndexingSetting === undefined) {
  delete process.env["SEO_INDEXING_ENABLED"];
} else {
  process.env["SEO_INDEXING_ENABLED"] = originalIndexingSetting;
}
if (originalPublicOrigin === undefined) {
  delete process.env["APP_PUBLIC_ORIGIN"];
} else {
  process.env["APP_PUBLIC_ORIGIN"] = originalPublicOrigin;
}

console.log("Security response header tests passed.");
