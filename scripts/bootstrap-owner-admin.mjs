import {
  generateTotpSecret,
} from "../src/lib/admin/auth-crypto.server.ts";
import {
  createInitialOwnerAdmin,
  OwnerBootstrapError,
} from "../src/lib/admin/owner-bootstrap.server.ts";
import { closeDatabase } from "../src/lib/db/client.server.ts";

function readTerminal(prompt, hidden = false) {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || !process.stdout.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Bootstrap must run in an interactive terminal."));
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
        if (character === "\u0003") {
          finish(new Error("Bootstrap cancelled."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          return;
        }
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
  if (!process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"] || process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"].length < 32) {
    throw new Error("ADMIN_AUTH_RATE_LIMIT_SECRET must contain at least 32 characters.");
  }
  if (!process.env["ADMIN_MFA_ENCRYPTION_KEY"]) {
    throw new Error("ADMIN_MFA_ENCRYPTION_KEY is not configured.");
  }
  if (!process.env["APP_PUBLIC_ORIGIN"]) {
    throw new Error("APP_PUBLIC_ORIGIN is not configured.");
  }

  console.log("HAGHI STUDIO — one-time owner account bootstrap");
  console.log("This creates only the first owner_admin account. No default password is used.");
  console.log("The password is entered without echo and is never written to logs or files.");

  const username = await readTerminal("Owner username (Latin letters, numbers, . _ -): ");
  const password = await readTerminal("Choose a strong password (12–256 characters): ", true);
  const confirmation = await readTerminal("Confirm password: ", true);
  if (password !== confirmation) throw new Error("Password confirmation did not match.");

  const totpSecret = generateTotpSecret();
  const issuer = encodeURIComponent("HAGHI STUDIO");
  const account = encodeURIComponent(username.trim());
  const provisioningUri = `otpauth://totp/${issuer}:${account}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

  console.log("\nAdd this secret to an authenticator app before continuing:");
  console.log(`Secret: ${totpSecret}`);
  console.log(`Provisioning URI: ${provisioningUri}`);
  console.log("Keep the secret private. The secret will be stored encrypted after verification.");

  let result;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const totpCode = await readTerminal(`Enter the current 6-digit authenticator code (attempt ${attempt}/3): `);
    try {
      result = await createInitialOwnerAdmin({ username, password, totpSecret, totpCode });
      break;
    } catch (error) {
      if (error instanceof OwnerBootstrapError && error.code === "INVALID_TOTP" && attempt < 3) {
        console.error("The code was not accepted. Check the authenticator time and try again.");
        continue;
      }
      throw error;
    }
  }
  if (!result) throw new Error("Owner bootstrap was not completed.");

  console.log("\nOwner account created and MFA enrollment verified.");
  console.log(`Username: ${result.identity.username}`);
  console.log("Save these recovery codes now. They are shown once and cannot be retrieved later:");
  for (const [index, code] of result.recoveryCodes.entries()) {
    console.log(`${index + 1}. ${code}`);
  }
  console.log("\nStore the recovery codes securely and close this terminal.");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Owner bootstrap failed.");
  process.exitCode = 1;
} finally {
  await closeDatabase().catch(() => undefined);
}
