#!/usr/bin/env node

import postgres from "postgres";

const baseUrlValue = process.env["STAGING_BASE_URL"];

if (!baseUrlValue) {
  throw new Error("STAGING_BASE_URL is required.");
}

let baseUrl;
try {
  baseUrl = new URL(baseUrlValue);
} catch {
  throw new Error("STAGING_BASE_URL must be a valid absolute URL.");
}

const isLocalHttp = baseUrl.protocol === "http:" &&
  ["localhost", "127.0.0.1", "[::1]"].includes(baseUrl.hostname);

if (baseUrl.protocol !== "https:" && !isLocalHttp) {
  throw new Error("STAGING_BASE_URL must use HTTPS except for localhost testing.");
}
if (baseUrl.username || baseUrl.password || baseUrl.pathname !== "/" || baseUrl.search || baseUrl.hash) {
  throw new Error("STAGING_BASE_URL must be an origin without credentials, path, query, or fragment.");
}

const origin = baseUrl.origin;
const requiredHeaders = [
  ["x-content-type-options", "nosniff"],
  ["x-frame-options", "SAMEORIGIN"],
  ["referrer-policy", "strict-origin-when-cross-origin"],
  ["permissions-policy", "camera=(), geolocation=(), microphone=()"],
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertSecurityHeaders(response, label) {
  for (const [name, expected] of requiredHeaders) {
    assert(
      response.headers.get(name)?.toLowerCase() === expected.toLowerCase(),
      `${label}: missing or incorrect ${name} header.`,
    );
  }
  if (baseUrl.protocol === "https:") {
    assert(
      Boolean(response.headers.get("strict-transport-security")),
      `${label}: HTTPS response is missing Strict-Transport-Security.`,
    );
  } else {
    assert(
      !response.headers.get("strict-transport-security"),
      `${label}: HSTS must not be sent over local HTTP.`,
    );
  }
}

async function request(path, init, label) {
  const response = await fetch(new URL(path, origin), {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  assert(response.status < 300 || response.status >= 400, `${label}: redirects are not accepted.`);
  return response;
}

async function waitForServer() {
  let lastError;
  for (let attempt = 1; attempt <= 20; attempt += 1) {
    try {
      const response = await fetch(new URL("/", origin), {
        redirect: "manual",
        signal: AbortSignal.timeout(2000),
      });
      if (response.status === 200) return;
      lastError = new Error(`Homepage returned HTTP ${response.status}.`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Staging server did not become ready: ${lastError instanceof Error ? lastError.message : "unknown error"}`);
}

await waitForServer();

const homeResponse = await request("/", { method: "GET", headers: { Accept: "text/html" } }, "Homepage");
assert(homeResponse.status === 200, `Homepage: expected HTTP 200, received ${homeResponse.status}.`);
assertSecurityHeaders(homeResponse, "Homepage");
assert(
  homeResponse.headers.get("x-robots-tag")?.toLowerCase() === "noindex, nofollow, noarchive",
  "Homepage: non-indexable environment must send X-Robots-Tag: noindex, nofollow, noarchive.",
);
const html = await homeResponse.text();
assert(html.includes('lang="fa-IR" dir="rtl"'), "Homepage: Persian RTL document attributes were not found.");

const robotsResponse = await request("/robots.txt", { method: "GET" }, "robots.txt");
assert(robotsResponse.status === 200, `robots.txt: expected HTTP 200, received ${robotsResponse.status}.`);
assert(
  (await robotsResponse.text()).trim() === "User-agent: *\nDisallow: /",
  "robots.txt: indexing-disabled environment must disallow all crawlers.",
);

const sitemapResponse = await request("/sitemap.xml", { method: "GET" }, "sitemap.xml");
assert(
  sitemapResponse.status === 404,
  `sitemap.xml: expected HTTP 404 while indexing is disabled, received ${sitemapResponse.status}.`,
);

for (const path of ["/book", "/cancel"]) {
  const response = await request(path, { method: "GET", headers: { Accept: "text/html" } }, path);
  assert(response.status === 200, `${path}: expected HTTP 200.`);
  const page = await response.text();
  assert(
    /<meta[^>]+name=["']robots["'][^>]+content=["']noindex, nofollow, noarchive["']/i.test(page),
    `${path}: must explicitly remain out of search results.`,
  );
}

const sql = postgres(process.env["DATABASE_URL"], { max: 1, prepare: false });
try {
  const activeServices = await sql`
    SELECT name
    FROM services
    WHERE is_active = TRUE
    ORDER BY sort_order ASC, name ASC
  `;
  assert(activeServices.length > 0, "Public service catalog: no active services are present in the test database.");
  for (const service of activeServices) {
    assert(
      html.includes(service.name),
      `Public service catalog: active database service "${service.name}" is missing from server-rendered homepage HTML.`,
    );
  }
  console.log(`- Public catalog matches all ${activeServices.length} active database services.`);
} finally {
  await sql.end({ timeout: 5 });
}

const setupResponse = await request("/admin/setup", { method: "GET", headers: { Accept: "text/html" } }, "Owner setup page");
assert(setupResponse.status === 200, `Owner setup page: expected HTTP 200, received ${setupResponse.status}.`);
assertSecurityHeaders(setupResponse, "Owner setup page");
assert(
  setupResponse.headers.get("x-robots-tag")?.toLowerCase() === "noindex, nofollow, noarchive",
  "Owner setup page: non-indexable environment must send the X-Robots-Tag header.",
);
const setupHtml = await setupResponse.text();
const setupVisibleText = setupHtml
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .slice(0, 1200);
assert(
  setupHtml.includes("راه‌اندازی امن حساب مالک"),
  `Owner setup page: expected the owner bootstrap form, but its heading was not found. Visible page text: ${setupVisibleText || "[empty]"}`,
);
assert(
  setupHtml.includes("توکن راه‌اندازی یک‌بارمصرف"),
  "Owner setup page: expected the one-time bootstrap token field, but it was not found.",
);

const healthResponse = await request("/api/health", { method: "GET", headers: { Accept: "application/json" } }, "Health API");
assert(healthResponse.status === 200, `Health API: expected HTTP 200, received ${healthResponse.status}.`);
assertSecurityHeaders(healthResponse, "Health API");
const health = await healthResponse.json();
assert(health.status === "ok" && health.database === "connected", "Health API: database is not connected.");

for (const path of ["/api/bookings", "/api/bookings/cancel"]) {
  const response = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: "{}",
  }, path);

  assert(response.status === 503, `${path}: expected HTTP 503 while public booking is disabled, received ${response.status}.`);
  assert(response.headers.get("cache-control")?.toLowerCase().includes("no-store"), `${path}: response must not be cached.`);
  assert(response.headers.get("retry-after") === "3600", `${path}: expected Retry-After: 3600.`);

  const payload = await response.json();
  assert(
    payload.error?.code === "PUBLIC_BOOKING_DISABLED",
    `${path}: expected PUBLIC_BOOKING_DISABLED, received ${payload.error?.code ?? "no error code"}.`,
  );
}

console.log("Staging smoke test passed:");
console.log("- Homepage is available and rendered in Persian RTL.");
console.log("- robots.txt blocks crawling and sitemap.xml stays unavailable while indexing is disabled.");
console.log("- Booking and cancellation pages explicitly remain noindex.");
console.log("- Public HTML responses carry the noindex response header.");
console.log("- Owner setup page serves the first-owner bootstrap form.");
console.log("- Database health check is connected.");
console.log("- Required security headers are present.");
console.log("- Public booking and cancellation remain disabled (HTTP 503).");
