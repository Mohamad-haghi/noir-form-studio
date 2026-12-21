import assert from "node:assert/strict";
import { renderErrorPage } from "../src/lib/error-page.ts";

const html = renderErrorPage();

assert.match(html, /^<!doctype html>/i, "Fallback must be a complete HTML document");
assert.match(html, /<html lang="fa-IR" dir="rtl">/, "Fallback must declare Persian RTL");
assert.match(html, /<h1>بارگذاری صفحه انجام نشد<\/h1>/, "Fallback must show a useful Persian heading");
assert.match(html, /<a href="">تلاش دوباره<\/a>/, "Retry must work without inline JavaScript");
assert.match(html, /<a href="\/">بازگشت به صفحه اصلی<\/a>/, "Fallback must provide a home link");
assert.doesNotMatch(html, /<style\b|<script\b/i, "Fallback must not contain inline style or script blocks");
assert.doesNotMatch(html, /\son[a-z]+\s*=/i, "Fallback must not contain inline event handlers");
assert.doesNotMatch(html, /\sstyle\s*=/i, "Fallback must not contain inline style attributes");

console.log("CSP-safe SSR error page checks passed.");
