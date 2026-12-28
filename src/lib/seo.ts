const INDEXING_ENABLED = process.env["SEO_INDEXING_ENABLED"] === "true";

export function getPublicSiteOrigin(): string | null {
  if (!INDEXING_ENABLED) return null;
  const configured = process.env["APP_PUBLIC_ORIGIN"];
  if (!configured) return null;

  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
