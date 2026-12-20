import assert from "node:assert/strict";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotp,
  generateTotpSecret,
  hashAdminPassword,
  hashRecoveryCode,
  normalizeAdminUsername,
  verifyAdminPassword,
  verifyTotp,
} from "../src/lib/admin/auth-crypto.server.ts";

const timestamp = 59_000;
const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
const knownCode = generateTotp(rfcSecret, timestamp);
assert.equal(knownCode, "287082");
assert.equal(verifyTotp(rfcSecret, knownCode, timestamp), 1);
assert.equal(verifyTotp(rfcSecret, "000000", timestamp), null);
assert.equal(verifyTotp(rfcSecret, knownCode, timestamp + 90_000), null);

const generatedSecret = generateTotpSecret();
assert.match(generatedSecret, /^[A-Z2-7]{32}$/);
assert.equal(generatedSecret.length, 32);

const password = "A long, unique admin passphrase!";
const passwordRecord = await hashAdminPassword(password);
assert.equal(await verifyAdminPassword(password, passwordRecord.salt, passwordRecord.hash), true);
assert.equal(await verifyAdminPassword("incorrect password", passwordRecord.salt, passwordRecord.hash), false);
await assert.rejects(() => hashAdminPassword("short"));

assert.equal(normalizeAdminUsername("  Vahid.Haghi  "), "vahid.haghi");

const recoveryCodes = generateRecoveryCodes();
assert.equal(recoveryCodes.length, 10);
assert.equal(new Set(recoveryCodes).size, 10);
assert.equal(hashRecoveryCode(recoveryCodes[0]!).length, 64);
assert.notEqual(hashRecoveryCode(recoveryCodes[0]!), hashRecoveryCode(recoveryCodes[1]!));
assert.throws(() => hashRecoveryCode("not-a-recovery-code"));

process.env["ADMIN_MFA_ENCRYPTION_KEY"] = Buffer.alloc(32, 7).toString("base64");
const encrypted = encryptTotpSecret(generatedSecret);
assert.notEqual(encrypted.ciphertext.toString("utf8"), generatedSecret);
assert.equal(decryptTotpSecret(encrypted.ciphertext, encrypted.iv, encrypted.tag), generatedSecret);
assert.throws(() => decryptTotpSecret(encrypted.ciphertext, encrypted.iv, Buffer.alloc(16)));

console.log("Admin auth crypto tests passed.");
