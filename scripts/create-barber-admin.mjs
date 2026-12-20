import {
  decryptTotpSecret,
  generateTotpSecret,
  normalizeAdminUsername,
  verifyAdminPassword,
  verifyTotp,
} from "../src/lib/admin/auth-crypto.server.ts";
import {
  BarberProvisionError,
  createBarberOperatorAdmin,
} from "../src/lib/admin/owner-bootstrap.server.ts";
import { getDatabase, closeDatabase } from "../src/lib/db/client.server.ts";

function readTerminal(prompt, hidden = false) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || !process.stdout.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Provisioning must run in an interactive terminal."));
      return;
    }
    process.stdout.write(prompt);
    input.setEncoding("utf8");
    input.setRawMode(true);
    input.resume();
    let value = "";
    const finish = (error) => {
      input.off("data", onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === "\u0003") { finish(new Error("Provisioning cancelled.")); return; }
        if (character === "\r" || character === "\n") { finish(); return; }
        if (character === "\u007f" || character === "\b") {
          value = value.slice(0, -1);
          if (!hidden) process.stdout.write("\b \b");
          continue;
        }
        if (character >= " " && character !== "\u007f") {
          value += character;
          if (!hidden) process.stdout.write(character);
        }
      }
    };
    input.on("data", onData);
  });
}

async function main() {
  if (!process.env["DATABASE_URL"]) throw new Error("DATABASE_URL is not configured.");
  if (!process.env["ADMIN_MFA_ENCRYPTION_KEY"]) throw new Error("ADMIN_MFA_ENCRYPTION_KEY is not configured.");
  if (!process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"] || process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"].length < 32) {
    throw new Error("ADMIN_AUTH_RATE_LIMIT_SECRET must contain at least 32 characters.");
  }
  if (!process.env["APP_PUBLIC_ORIGIN"]) throw new Error("APP_PUBLIC_ORIGIN is not configured.");

  console.log("HAGHI STUDIO — secure barber account provisioning");
  console.log("This creates one barber_operator account. No default credentials are generated or logged.");

  const ownerUsername = normalizeAdminUsername(await readTerminal("Active owner username: "));
  const ownerPassword = await readTerminal("Owner password: ", true);
  const ownerTotpCode = await readTerminal("Current owner Authenticator code: ");
  const sql = getDatabase();
  const [owner] = await sql`
    SELECT id, password_hash, password_salt, mfa_secret_ciphertext,
           mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at
    FROM admin_users
    WHERE username_normalized = ${ownerUsername}
      AND role = 'owner_admin'
      AND is_active = TRUE
    LIMIT 1
  `;
  if (!owner || !owner.mfa_enrolled_at || !owner.mfa_secret_ciphertext || !owner.mfa_secret_iv || !owner.mfa_secret_tag) {
    throw new Error("Owner authentication failed.");
  }
  if (!await verifyAdminPassword(ownerPassword, owner.password_salt, owner.password_hash)) {
    throw new Error("Owner authentication failed.");
  }
  let ownerTotpStep = null;
  try {
    const ownerSecret = decryptTotpSecret(owner.mfa_secret_ciphertext, owner.mfa_secret_iv, owner.mfa_secret_tag);
    ownerTotpStep = verifyTotp(ownerSecret, ownerTotpCode);
  } catch {
    ownerTotpStep = null;
  }
  if (ownerTotpStep === null) throw new Error("Owner authentication failed.");

  const username = await readTerminal("New barber username (Latin letters, numbers, . _ -): ");
  const password = await readTerminal("Set barber password (12–256 characters): ", true);
  const confirmation = await readTerminal("Confirm barber password: ", true);
  if (password !== confirmation) throw new Error("Password confirmation did not match.");

  const totpSecret = generateTotpSecret();
  const issuer = encodeURIComponent("HAGHI STUDIO");
  const account = encodeURIComponent(username.trim());
  const provisioningUri = `otpauth://totp/${issuer}:${account}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  console.log("\nAsk the barber to add this secret to their own authenticator app:");
  console.log(`Secret: ${totpSecret}`);
  console.log(`Provisioning URI: ${provisioningUri}`);
  console.log("The secret will be stored encrypted only after the barber verifies a current code.");

  let result;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const totpCode = await readTerminal(`Enter the barber's current 6-digit code (attempt ${attempt}/3): `);
    try {
      result = await createBarberOperatorAdmin({
        actorId: owner.id, actorTotpStep: ownerTotpStep,
        username, password, totpSecret, totpCode,
      });
      break;
    } catch (error) {
      if (error instanceof BarberProvisionError && error.code === "INVALID_OPERATOR_TOTP" && attempt < 3) {
        console.error("The barber's code was not accepted. Check authenticator time and try again.");
        continue;
      }
      throw error;
    }
  }
  if (!result) throw new Error("Barber account provisioning was not completed.");

  console.log("\nBarber account created and MFA enrollment verified.");
  console.log(`Username: ${result.identity.username}`);
  console.log("Give the password directly to the barber through a secure channel.");
  console.log("Save these recovery codes now. They are shown once and cannot be retrieved later:");
  for (const [index, code] of result.recoveryCodes.entries()) console.log(`${index + 1}. ${code}`);
  console.log("\nStore recovery codes securely and close this terminal.");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Barber account provisioning failed.");
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => undefined);
}

function encodeBase32(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
