import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";

import {
  decryptTotpSecret,
  generateTotp,
  generateTotpSecret,
  verifyAdminPassword,
} from "../src/lib/admin/auth-crypto.server.ts";
import {
  createInitialOwnerAdmin,
  OwnerBootstrapError,
} from "../src/lib/admin/owner-bootstrap.server.ts";
import { closeDatabase } from "../src/lib/db/client.server.ts";

const databaseUrl = process.env["DATABASE_URL"];
assert.ok(databaseUrl, "DATABASE_URL is required");
assert.ok(process.env["ADMIN_MFA_ENCRYPTION_KEY"], "CI MFA encryption key is required");

const sql = postgres(databaseUrl, { max: 2, prepare: false });
const username = \`ci-bootstrap-\${randomUUID().slice(0, 8)}\`;
const password = "CI-only-owner-passphrase-2026!";
const totpSecret = generateTotpSecret();
const totpCode = generateTotp(totpSecret);
let createdUserId;

try {
  const attempts = await Promise.allSettled([
    createInitialOwnerAdmin({ username, password, totpSecret, totpCode }),
    createInitialOwnerAdmin({ username: \`\${username}-race\`, password, totpSecret, totpCode }),
  ]);
  const successes = attempts.filter((result) => result.status === "fulfilled");
  const failures = attempts.filter((result) => result.status === "rejected");
  assert.equal(successes.length, 1, "Only one concurrent first-owner bootstrap may succeed");
  assert.equal(failures.length, 1, "The competing bootstrap must be rejected");
  assert.ok(failures[0].reason instanceof OwnerBootstrapError);
  assert.equal(failures[0].reason.code, "BOOTSTRAP_ALREADY_COMPLETED");

  const created = successes[0].value;
  createdUserId = created.identity.id;
  assert.ok([username, `${username}-race`].includes(created.identity.username));
  assert.equal(created.identity.role, "owner_admin");
  assert.equal(created.recoveryCodes.length, 10);
  assert.equal(new Set(created.recoveryCodes).size, 10);

  const [stored] = await sql\`
    SELECT password_hash, password_salt, mfa_secret_ciphertext, mfa_secret_iv,
           mfa_secret_tag, mfa_enrolled_at, mfa_last_totp_step
    FROM admin_users
    WHERE id = \${createdUserId}
  \`;
  assert.ok(stored.mfa_enrolled_at);
  assert.equal(
    await verifyAdminPassword(password, stored.password_salt, stored.password_hash),
    true,
  );
  assert.equal(
    decryptTotpSecret(stored.mfa_secret_ciphertext, stored.mfa_secret_iv, stored.mfa_secret_tag),
    totpSecret,
  );

  const recoveryRows = await sql\`
    SELECT code_hash
    FROM admin_mfa_recovery_codes
    WHERE admin_user_id = \${createdUserId}
  \`;
  assert.equal(recoveryRows.length, 10);
  for (const code of created.recoveryCodes) {
    assert.ok(recoveryRows.every((row) => row.code_hash !== code));
  }

  await assert.rejects(
    () => createInitialOwnerAdmin({
      username: \`\${username}-second\`,
      password,
      totpSecret,
      totpCode,
    }),
    (error) => error instanceof OwnerBootstrapError && error.code === "BOOTSTRAP_ALREADY_COMPLETED",
  );

  console.log("Secure owner bootstrap integration tests passed.");
} finally {
  if (createdUserId) await sql\`DELETE FROM admin_users WHERE id = \${createdUserId}\`;
  await sql.end();
  await closeDatabase();
}
