const baseUrl = process.env.APP_BASE_URL ?? "http://127.0.0.1:3000";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function hasNonceAttribute(tag, nonce) {
  return tag.includes(`nonce="${nonce}"`) || tag.includes(`nonce='${nonce}'`);
}

async function fetchDocument() {
  const response = await fetch(baseUrl, {
    headers: { accept: "text/html" },
    redirect: "manual",
  });
  const html = await response.text();
  assert(response.status === 200, `Expected homepage 200, received ${response.status}`);

  const policy = response.headers.get("content-security-policy-report-only") ?? "";
  const nonceMatch = policy.match(/'nonce-([^']+)'/);
  assert(nonceMatch, "CSP report-only header must contain a nonce");
  const nonce = nonceMatch[1];

  assert(policy.includes("default-src 'self'"), "CSP must define default-src");
  assert(policy.includes("object-src 'none'"), "CSP must disable object sources");
  assert(policy.includes("https://fonts.googleapis.com"), "CSP must allow the configured Google Fonts stylesheet origin");
  assert(policy.includes("https://fonts.gstatic.com"), "CSP must allow the configured Google Fonts font origin");

  const scriptTags = html.match(/<script\b[^>]*>/gi) ?? [];
  assert(scriptTags.length > 0, "SSR homepage must contain framework script tags");
  for (const tag of scriptTags) {
    assert(hasNonceAttribute(tag, nonce), `SSR script tag is missing the response nonce: ${tag.slice(0, 180)}`);
  }

  const styleTags = html.match(/<style\b[^>]*>/gi) ?? [];
  for (const tag of styleTags) {
    assert(hasNonceAttribute(tag, nonce), `SSR style tag is missing the response nonce: ${tag.slice(0, 180)}`);
  }

  const nonceMeta = html.match(/<meta\b[^>]*property=["']csp-nonce["'][^>]*>/i);
  assert(nonceMeta, "HeadContent must expose the nonce meta tag for client hydration");
  assert(nonceMeta[0].includes(nonce), "The nonce meta tag must contain the response nonce");

  const cacheControl = response.headers.get("cache-control") ?? "";
  assert(/private/i.test(cacheControl) && /no-store/i.test(cacheControl), "Nonce-bearing HTML must be private and no-store");

  return nonce;
}

const firstNonce = await fetchDocument();
const secondNonce = await fetchDocument();
assert(firstNonce !== secondNonce, "Each HTML response must receive a unique nonce");

console.log("CSP report-only SSR nonce checks passed.");
