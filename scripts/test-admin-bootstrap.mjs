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
  createBarberOperatorAdmin,
  resetBarberOperatorAdmin,
  OwnerBootstrapError,
  BarberProvisionError,
} from "../src/lib/admin/owner-bootstrap.server.ts";
import { closeDatabase } from "../src/lib/db/client.server.ts";

const databaseUrl = process.env["DATABASE_URL"];
assert.ok(databaseUrl, "DATABASE_URL is required");
assert.ok(process.env["ADMIN_MFA_ENCRYPTION_KEY"], "CI MFA encryption key is required");

const sql = postgres(databaseUrl, { max: 2, prepare: false });
const username = `ci-bootstrap-${randomUUID().slice(0, 8)}`;
const password = "CI-only-owner-passphrase-2026!";
const totpSecret = generateTotpSecret();
const initialTotpStep = Math.floor(Date.now() / 30_000) - 1;
const totpCode = generateTotp(totpSecret, initialTotpStep * 30_000);
let createdUserId;
let createdBarberId;

try {
  const attempts = await Promise.allSettled([
    createInitialOwnerAdmin({ username, password, totpSecret, totpCode }),
    createInitialOwnerAdmin({ username: `${username}-race`, password, totpSecret, totpCode }),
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

  const [stored] = await sql`
    SELECT password_hash, password_salt, mfa_secret_ciphertext, mfa_secret_iv,
           mfa_secret_tag, mfa_enrolled_at, mfa_last_totp_step
    FROM admin_users
    WHERE id = ${createdUserId}
  `;
  assert.ok(stored.mfa_enrolled_at);
  assert.equal(
    await verifyAdminPassword(password, stored.password_salt, stored.password_hash),
    true,
  );
  assert.equal(
    decryptTotpSecret(stored.mfa_secret_ciphertext, stored.mfa_secret_iv, stored.mfa_secret_tag),
    totpSecret,
  );

  const recoveryRows = await sql`
    SELECT code_hash
    FROM admin_mfa_recovery_codes
    WHERE admin_user_id = ${createdUserId}
  `;
  assert.equal(recoveryRows.length, 10);
  for (const code of created.recoveryCodes) {
    assert.ok(recoveryRows.every((row) => row.code_hash !== code));
  }

  const actorTotpStep = Math.floor(Date.now() / 30_000);
  const actorTotpCode = generateTotp(totpSecret, actorTotpStep * 30_000);
  const barberTotpSecret = generateTotpSecret();
  const barberTotpCode = generateTotp(barberTotpSecret);
  const barber = await createBarberOperatorAdmin({
    actorId: createdUserId,
    actorPassword: password,
    actorTotpCode,
    username: `${username}-barber`,
    password,
    totpSecret: barberTotpSecret,
    totpCode: barberTotpCode,
  });
  createdBarberId = barber.identity.id;
  assert.equal(barber.identity.role, "barber_operator");
  assert.equal("recoveryCodes" in barber, false, "Barber recovery material must never be returned to the browser");
  const [storedBarber] = await sql`
    SELECT password_hash, password_salt, barber_id, mfa_secret_ciphertext, mfa_secret_iv,
           mfa_secret_tag, mfa_enrolled_at, mfa_last_totp_step
    FROM admin_users
    WHERE id = ${createdBarberId}
  `;
  assert.ok(storedBarber.mfa_enrolled_at);
  assert.equal(storedBarber.barber_id, null, "The shared operator account must not be linked to one barber profile");
  assert.ok(storedBarber.mfa_last_totp_step !== null);
  assert.equal(
    await verifyAdminPassword(password, storedBarber.password_salt, storedBarber.password_hash),
    true,
  );
  assert.equal(
    decryptTotpSecret(storedBarber.mfa_secret_ciphertext, storedBarber.mfa_secret_iv, storedBarber.mfa_secret_tag),
    barberTotpSecret,
  );
  const barberRecoveryRows = await sql`
    SELECT code_hash FROM admin_mfa_recovery_codes WHERE admin_user_id = ${createdBarberId}
  `;
  assert.equal(barberRecoveryRows.length, 0, "Barber recovery must be handled through owner-managed reset, not unused recovery codes");

  const resetOwnerStep = actorTotpStep + 1;
  const resetOwnerTotpCode = generateTotp(totpSecret, resetOwnerStep * 30_000);
  const resetBarberSecret = generateTotpSecret();
  const resetBarberCode = generateTotp(resetBarberSecret);
  const resetPassword = "CI-only-reset-passphrase-2026!";
  const resetIdentity = await resetBarberOperatorAdmin({
    actorId: createdUserId,
    actorPassword: password,
    actorTotpCode: resetOwnerTotpCode,
    password: resetPassword,
    totpSecret: resetBarberSecret,
    totpCode: resetBarberCode,
  });
  assert.equal(resetIdentity.role, "barber_operator");
  const [resetStored] = await sql`
    SELECT password_hash, password_salt, mfa_secret_ciphertext, mfa_secret_iv,
           mfa_secret_tag, mfa_last_totp_step
    FROM admin_users WHERE id = ${createdBarberId}
  `;
  assert.equal(await verifyAdminPassword(resetPassword, resetStored.password_salt, resetStored.password_hash), true);
  assert.equal(
    decryptTotpSecret(resetStored.mfa_secret_ciphertext, resetStored.mfa_secret_iv, resetStored.mfa_secret_tag),
    resetBarberSecret,
  );
  const resetRecoveryRows = await sql`
    SELECT code_hash FROM admin_mfa_recovery_codes WHERE admin_user_id = ${createdBarberId}
  `;
  assert.equal(resetRecoveryRows.length, 0, "Owner reset must not create unused recovery codes");

  await assert.rejects(
    () => createBarberOperatorAdmin({
      actorId: createdUserId,
      actorPassword: password,
      actorTotpCode,
      username: `${username}-second-barber`,
      password,
      totpSecret: barberTotpSecret,
      totpCode: barberTotpCode,
    }),
    (error) => error instanceof BarberProvisionError && error.code === "OPERATOR_EXISTS",
  );

  const finalTotpStep = Math.floor(Date.now() / 30_000);
  const finalTotpCode = generateTotp(totpSecret, finalTotpStep * 30_000);
  await assert.rejects(
    () => createInitialOwnerAdmin({
      username: `${username}-second`,
      password,
      totpSecret,
      totpCode: finalTotpCode,
    }),
    (error) => error instanceof OwnerBootstrapError && error.code === "BOOTSTRAP_ALREADY_COMPLETED",
  );

  console.log("Secure owner bootstrap integration tests passed.");
} finally {
  if (createdBarberId) await sql`DELETE FROM admin_users WHERE id = ${createdBarberId}`;
  if (createdUserId) await sql`DELETE FROM admin_users WHERE id = ${createdUserId}`;
  await sql.end();
  await closeDatabase();
}
