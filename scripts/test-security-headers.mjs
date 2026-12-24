import assert from "node:assert/strict";
import { applySecurityHeaders } from "../src/lib/security-headers.server.ts";

const originalIndexingSetting = process.env["SEO_INDEXING_ENABLED"];
delete process.env["SEO_INDEXING_ENABLED"];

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
assert.equal(httpResponse.headers.get("X-Robots-Tag"), "noindex, nofollow");
assert.equal(httpResponse.headers.get("Strict-Transport-Security"), null);

const httpsResponse = applySecurityHeaders(
  new Response("secure response", { status: 500 }),
  new Request("https://example.test/"),
);
assert.equal(httpsResponse.status, 500);
assert.equal(await httpsResponse.text(), "secure response");
assert.equal(httpsResponse.headers.get("Strict-Transport-Security"), "max-age=31536000");
assert.equal(httpsResponse.headers.get("X-Robots-Tag"), "noindex, nofollow");

process.env["SEO_INDEXING_ENABLED"] = "true";
const indexableProductionResponse = applySecurityHeaders(
  new Response("production response"),
  new Request("https://studio.example/"),
);
assert.equal(indexableProductionResponse.headers.get("X-Robots-Tag"), null);

const spoofedForwardedProto = applySecurityHeaders(
  new Response("untrusted proxy header"),
  new Request("http://localhost:3000/", {
    headers: { "x-forwarded-proto": "https" },
  }),
);
assert.equal(spoofedForwardedProto.headers.get("Strict-Transport-Security"), null);

if (originalIndexingSetting === undefined) {
  delete process.env["SEO_INDEXING_ENABLED"];
} else {
  process.env["SEO_INDEXING_ENABLED"] = originalIndexingSetting;
}

console.log("Security response header tests passed.");
