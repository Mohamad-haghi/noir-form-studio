import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";

const SCRYPT_PARAMS = { N: 16_384, r: 8, p: 1, keyLength: 64 } as const;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      SCRYPT_PARAMS.keyLength,
      { N: SCRYPT_PARAMS.N, r: SCRYPT_PARAMS.r, p: SCRYPT_PARAMS.p, maxmem: SCRYPT_MAXMEM },
      (error, derivedKey) => (error ? reject(error) : resolve(derivedKey as Buffer)),
    );
  });
}

export function normalizeAdminUsername(username: string): string {
  return username.normalize("NFKC").trim().toLowerCase();
}

export async function hashAdminPassword(password: string) {
  if (password.length < 12 || password.length > 256) {
    throw new Error("Password must contain between 12 and 256 characters.");
  }
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt);
  return {
    hash: hash.toString("hex"),
    salt: salt.toString("hex"),
    algorithm: "scrypt" as const,
    params: SCRYPT_PARAMS,
  };
}

export async function verifyAdminPassword(password: string, saltHex: string, hashHex: string) {
  if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(hashHex)) {
    return false;
  }
  const expected = Buffer.from(hashHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function encodeBase32(input: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of input) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(input: string): Buffer {
  const normalized = input.toUpperCase().replace(/[=\\s-]/g, "");
  if (!normalized || /[^A-Z2-7]/.test(normalized)) {
    throw new Error("Invalid Base32 value.");
  }
  let bits = 0;
  let value = 0;
  const output: number[] = [];
  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

export function generateTotp(secret: string, timestampMs = Date.now()): string {
  const counter = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(counterBuffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

export function verifyTotp(secret: string, code: string, timestampMs = Date.now()) {
  if (!/^\\d{6}$/.test(code)) return null;
  const currentStep = Math.floor(timestampMs / 1000 / TOTP_STEP_SECONDS);
  for (const step of [currentStep, currentStep - 1, currentStep + 1]) {
    const expected = generateTotp(secret, step * TOTP_STEP_SECONDS * 1000);
    const candidate = Buffer.from(code);
    const comparison = Buffer.from(expected);
    if (timingSafeEqual(candidate, comparison)) return step;
  }
  return null;
}

function getMfaEncryptionKey(): Buffer {
  const encoded = process.env["ADMIN_MFA_ENCRYPTION_KEY"];
  if (!encoded) throw new Error("ADMIN_MFA_ENCRYPTION_KEY is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("ADMIN_MFA_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  return key;
}

export function encryptTotpSecret(secret: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getMfaEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return { ciphertext, iv, tag: cipher.getAuthTag() };
}

export function decryptTotpSecret(ciphertext: Buffer, iv: Buffer, tag: Buffer) {
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid encrypted MFA secret shape.");
  const decipher = createDecipheriv("aes-256-gcm", getMfaEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function generateRecoveryCodes(count = 10): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new Error("Recovery code count must be between 1 and 20.");
  }
  return Array.from({ length: count }, () => randomBytes(16).toString("hex").toUpperCase());
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.replace(/[\\s-]/g, "").toUpperCase();
  if (!/^[A-F0-9]{32}$/.test(normalized)) throw new Error("Invalid recovery code.");
  return createHmac("sha256", Buffer.from(normalized, "utf8"))
    .update("HAGHI-STUDIO-ADMIN-RECOVERY-V1")
    .digest("hex");
}
