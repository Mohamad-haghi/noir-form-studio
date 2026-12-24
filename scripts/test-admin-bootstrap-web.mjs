import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

import { generateTotp, verifyTotp } from "../src/lib/admin/auth-crypto.server.ts";

const baseUrl = "http://127.0.0.1:3000";
const origin = baseUrl;
const token = process.env["OWNER_BOOTSTRAP_TOKEN"];
const databaseUrl = process.env["DATABASE_URL"];
assert.ok(token && token.length >= 43, "CI owner bootstrap token is required");
assert.ok(databaseUrl, "DATABASE_URL is required");

const sql = postgres(databaseUrl, { max: 2, prepare: false });
const username = `ci-owner-web-${randomUUID().slice(0, 8)}`;
const password = "CI-only-owner-web-passphrase-2026!";

try {
  const invalidOrigin = await fetch(`${baseUrl}/api/admin/bootstrap/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, username, password }),
  });
  assert.equal(invalidOrigin.status, 403, "Owner setup must reject requests without a trusted Origin");

  const invalidToken = await fetch(`${baseUrl}/api/admin/bootstrap/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ token: `${token}-invalid`, username, password }),
  });
  assert.equal(invalidToken.status, 401, "Owner setup must reject an invalid setup token");

  const start = await fetch(`${baseUrl}/api/admin/bootstrap/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ token, username, password }),
  });
  assert.equal(start.status, 200, "A valid setup token should start owner enrollment");
  const challenge = await start.json();
  assert.equal(typeof challenge.secret, "string");
  assert.ok(challenge.provisioningUri.includes(challenge.secret));

  const setCookies = start.headers.getSetCookie();
  const cookiePairs = setCookies.map((value) => value.split(";")[0]);
  const cookieHeader = cookiePairs.join("; ");
  const csrfPair = cookiePairs.find((value) => value.startsWith("haghi_owner_setup_csrf="));
  assert.ok(csrfPair, "A readable CSRF cookie must be issued");
  const csrf = csrfPair.slice(csrfPair.indexOf("=") + 1);

  const validCode = generateTotp(challenge.secret);
  let invalidCode = String((Number(validCode) + 1) % 1_000_000).padStart(6, "0");
  while (verifyTotp(challenge.secret, invalidCode) !== null) {
    invalidCode = String((Number(invalidCode) + 1) % 1_000_000).padStart(6, "0");
  }
  const badCode = await fetch(`${baseUrl}/api/admin/bootstrap/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      Cookie: cookieHeader,
      "X-CSRF-Token": csrf,
    },
    body: JSON.stringify({ code: invalidCode }),
  });
  assert.ok([400, 503].includes(badCode.status), "An invalid TOTP code must not create an owner");

  const code = validCode;
  const complete = await fetch(`${baseUrl}/api/admin/bootstrap/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      Cookie: cookieHeader,
      "X-CSRF-Token": csrf,
    },
    body: JSON.stringify({ code }),
  });
  assert.equal(complete.status, 200, "A valid TOTP code should complete owner setup");
  const result = await complete.json();
  assert.equal(result.user.role, "owner_admin");
  assert.equal(result.user.username, username);
  assert.equal(result.recoveryCodes.length, 10);

  const [owner] = await sql`SELECT id, mfa_enrolled_at FROM admin_users WHERE username_normalized = ${username.toLowerCase()}`;
  assert.ok(owner?.id, "Owner account must persist");
  assert.ok(owner.mfa_enrolled_at, "MFA must be enrolled before owner creation completes");

  const replay = await fetch(`${baseUrl}/api/admin/bootstrap/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ token, username: `${username}-replay`, password }),
  });
  assert.equal(replay.status, 409, "Owner bootstrap must remain permanently closed after first creation");

  console.log("Mobile owner bootstrap HTTP integration tests passed.");
} finally {
  await sql`DELETE FROM admin_users WHERE username_normalized = ${username.toLowerCase()}`;
  await sql.end();
}
