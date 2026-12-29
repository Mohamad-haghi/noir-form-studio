export function getPublicSiteOrigin(): string | null {
  // Route head functions may also run during client-side navigation.
  // Never read Node environment variables in the browser.
  const env = typeof process === "undefined" ? undefined : process.env;
  if (env?.["SEO_INDEXING_ENABLED"] !== "true") return null;

  const configured = env["APP_PUBLIC_ORIGIN"];
  if (!configured) return null;

  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
