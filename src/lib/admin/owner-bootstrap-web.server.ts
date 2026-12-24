import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

import { getDatabase } from "@/lib/db/client.server";
import {
  encryptTotpSecret,
  generateTotpSecret,
} from "@/lib/admin/auth-crypto.server";
import { createInitialOwnerAdmin } from "@/lib/admin/owner-bootstrap.server";
import { OwnerBootstrapError } from "@/lib/admin/owner-bootstrap.server";

const WINDOW_MS = 15 * 60 * 1000;
const SETUP_TTL_MS = 10 * 60 * 1000;
const SESSION_COOKIE = "haghi_owner_setup";
const CSRF_COOKIE = "haghi_owner_setup_csrf";

type PasswordRecord = {
  hash: string;
  salt: string;
  algorithm: "scrypt";
  params: { N: number; r: number; p: number; keyLength: number };
};

type SetupPayload = {
  username: string;
  passwordRecord: PasswordRecord;
  totpSecretCiphertext: string;
  totpSecretIv: string;
  totpSecretTag: string;
  csrfHash: string;
  issuedAt: number;
};

export class OwnerSetupWebError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
    this.name = "OwnerSetupWebError";
  }
}

function getSetupToken() {
  const token = process.env["OWNER_BOOTSTRAP_TOKEN"];
  if (!token || token.length < 43) {
    throw new OwnerSetupWebError("SETUP_UNAVAILABLE", 503, "راه‌اندازی اولیه مالک هنوز در سرور پیکربندی نشده است.");
  }
  return token;
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function equalHex(left: string, right: string) {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === 32 && b.length === 32 && timingSafeEqual(a, b);
}

function getSetupKey(token: string) {
  return createHash("sha256").update(token).digest();
}

function sealPayload(payload: SetupPayload, token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getSetupKey(token), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

function openPayload(value: string, token: string): SetupPayload {
  try {
    const packed = Buffer.from(value, "base64url");
    if (packed.length < 29 || packed.length > 4096) throw new Error("Invalid setup payload.");
    const iv = packed.subarray(0, 12);
    const tag = packed.subarray(12, 28);
    const ciphertext = packed.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", getSetupKey(token), iv);
    decipher.setAuthTag(tag);
    const raw = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const payload = JSON.parse(raw) as SetupPayload;
    if (
      typeof payload.username !== "string" ||
      typeof payload.csrfHash !== "string" ||
      typeof payload.issuedAt !== "number" ||
      !payload.passwordRecord ||
      typeof payload.passwordRecord.hash !== "string" ||
      typeof payload.passwordRecord.salt !== "string" ||
      typeof payload.totpSecretCiphertext !== "string" ||
      typeof payload.totpSecretIv !== "string" ||
      typeof payload.totpSecretTag !== "string"
    ) throw new Error("Invalid setup payload.");
    return payload;
  } catch {
    throw new OwnerSetupWebError("SETUP_SESSION_INVALID", 401, "نشست راه‌اندازی معتبر نیست؛ فرایند را دوباره آغاز کنید.");
  }
}

function getCookie(request: Request, name: string) {
  const cookies = request.headers.get("cookie") ?? "";
  for (const item of cookies.split(";")) {
    const index = item.indexOf("=");
    if (index > 0 && item.slice(0, index).trim() === name) return item.slice(index + 1).trim();
  }
  return null;
}

function cookieNames(secure: boolean) {
  return {
    session: secure ? "__Host-haghi_owner_setup" : SESSION_COOKIE,
    csrf: secure ? "__Host-haghi_owner_setup_csrf" : CSRF_COOKIE,
  };
}

function setupCookies(session: string, csrf: string, secure: boolean) {
  const names = cookieNames(secure);
  const securePart = secure ? "; Secure" : "";
  return [
    `${names.session}=${session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=600${securePart}`,
    `${names.csrf}=${csrf}; Path=/; SameSite=Strict; Max-Age=600${securePart}`,
  ];
}

export function clearOwnerSetupCookies(request: Request) {
  const secure = process.env["APP_PUBLIC_ORIGIN"]?.startsWith("https://") ?? false;
  const names = cookieNames(secure);
  const securePart = secure ? "; Secure" : "";
  return [
    `${names.session}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${securePart}`,
    `${names.csrf}=; Path=/; SameSite=Strict; Max-Age=0${securePart}`,
  ];
}

async function consumeSetupAttempt() {
  const secret = process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"];
  if (!secret || secret.length < 32) {
    throw new OwnerSetupWebError("SETUP_UNAVAILABLE", 503, "کنترل امنیتی راه‌اندازی در دسترس نیست.");
  }
  const usernameHash = createHmac("sha256", secret).update("haghi-owner-bootstrap").digest("hex");
  const windowStart = new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS);
  const windowEnd = new Date(windowStart.getTime() + WINDOW_MS);
  const db = getDatabase();
  await db`DELETE FROM admin_login_attempts WHERE expires_at < NOW() - INTERVAL '24 hours'`;
  const result = await db`
    INSERT INTO admin_login_attempts (username_hash, window_start_utc, attempts, expires_at)
    VALUES (${usernameHash}, ${windowStart}, 1, ${windowEnd})
    ON CONFLICT (username_hash, window_start_utc)
    DO UPDATE SET attempts = admin_login_attempts.attempts + 1, expires_at = EXCLUDED.expires_at
    WHERE admin_login_attempts.attempts < 10
    RETURNING attempts
  `;
  if (result.length !== 1) {
    throw new OwnerSetupWebError("RATE_LIMITED", 429, "تعداد تلاش‌های راه‌اندازی بیش از حد مجاز است. پانزده دقیقه بعد دوباره تلاش کنید.");
  }
  return { usernameHash, windowStart };
}

async function clearSetupAttempts(rate: { usernameHash: string; windowStart: Date }) {
  const db = getDatabase();
  await db`
    DELETE FROM admin_login_attempts
    WHERE username_hash = ${rate.usernameHash} AND window_start_utc = ${rate.windowStart}
  `;
}

async function assertNoOwner() {
  const db = getDatabase();
  const [owner] = await db`SELECT id FROM admin_users WHERE role = 'owner_admin' LIMIT 1`;
  if (owner) throw new OwnerSetupWebError("BOOTSTRAP_ALREADY_COMPLETED", 409, "حساب مالک قبلاً ایجاد شده است؛ راه‌اندازی اولیه برای همیشه بسته است.");
}

export async function startOwnerSetup(input: {
  token: string;
  username: string;
  password: string;
}, secure: boolean) {
  const rate = await consumeSetupAttempt();
  await assertNoOwner();

  const configuredToken = getSetupToken();
  const suppliedHash = sha256(input.token);
  const configuredHash = sha256(configuredToken);
  if (!equalHex(suppliedHash, configuredHash)) {
    throw new OwnerSetupWebError("INVALID_SETUP_TOKEN", 401, "توکن راه‌اندازی معتبر نیست.");
  }

  const username = input.username.normalize("NFKC").trim();
  const normalized = username.toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(normalized)) {
    throw new OwnerSetupWebError("INVALID_USERNAME", 400, "نام کاربری باید ۳ تا ۶۴ نویسه لاتین، عدد، نقطه، خط تیره یا زیرخط باشد.");
  }
  if (input.password.length < 12 || input.password.length > 256) {
    throw new OwnerSetupWebError("INVALID_PASSWORD", 400, "رمز عبور باید حداقل ۱۲ و حداکثر ۲۵۶ نویسه داشته باشد.");
  }

  const passwordSalt = randomBytes(16);
  // Use the existing scrypt implementation; only the derived record is kept in the encrypted setup cookie.
  const { hashAdminPassword } = await import("@/lib/admin/auth-crypto.server");
  const passwordRecord = await hashAdminPassword(input.password);
  const totpSecret = generateTotpSecret();
  const encrypted = encryptTotpSecret(totpSecret);
  const csrf = randomBytes(32).toString("base64url");
  const payload: SetupPayload = {
    username,
    passwordRecord,
    totpSecretCiphertext: encrypted.ciphertext.toString("base64"),
    totpSecretIv: encrypted.iv.toString("base64"),
    totpSecretTag: encrypted.tag.toString("base64"),
    csrfHash: sha256(csrf),
    issuedAt: Date.now(),
  };
  await clearSetupAttempts(rate);
  const issuer = encodeURIComponent("HAGHI STUDIO");
  const account = encodeURIComponent(username);
  const provisioningUri = `otpauth://totp/${issuer}:${account}?secret=${totpSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  return {
    secret: totpSecret,
    provisioningUri,
    cookies: setupCookies(sealPayload(payload, configuredToken), csrf, secure),
  };
}

export async function completeOwnerSetup(request: Request, code: string) {
  const rate = await consumeSetupAttempt();
  const token = getSetupToken();
  const secure = process.env["APP_PUBLIC_ORIGIN"]?.startsWith("https://") ?? false;
  const names = cookieNames(secure);
  const sessionCookie = getCookie(request, names.session);
  const csrfCookie = getCookie(request, names.csrf);
  const csrfHeader = request.headers.get("x-csrf-token");
  if (!sessionCookie || !csrfCookie || !csrfHeader || csrfCookie.length > 128 || csrfHeader.length > 128) {
    throw new OwnerSetupWebError("INVALID_CSRF", 403, "درخواست امنیتی معتبر نیست؛ فرایند را دوباره آغاز کنید.");
  }
  if (!equalHex(sha256(csrfCookie), sha256(csrfHeader))) {
    throw new OwnerSetupWebError("INVALID_CSRF", 403, "درخواست امنیتی معتبر نیست؛ فرایند را دوباره آغاز کنید.");
  }
  const payload = openPayload(sessionCookie, token);
  if (Date.now() - payload.issuedAt > SETUP_TTL_MS || payload.issuedAt > Date.now() + 30_000) {
    throw new OwnerSetupWebError("SETUP_SESSION_EXPIRED", 401, "مهلت راه‌اندازی تمام شده است؛ فرایند را دوباره آغاز کنید.");
  }
  if (!equalHex(payload.csrfHash, sha256(csrfCookie))) {
    throw new OwnerSetupWebError("INVALID_CSRF", 403, "درخواست امنیتی معتبر نیست؛ فرایند را دوباره آغاز کنید.");
  }
  await assertNoOwner();
  const { decryptTotpSecret } = await import("@/lib/admin/auth-crypto.server");
  const secret = decryptTotpSecret(
    Buffer.from(payload.totpSecretCiphertext, "base64"),
    Buffer.from(payload.totpSecretIv, "base64"),
    Buffer.from(payload.totpSecretTag, "base64"),
  );
  const result = await createInitialOwnerAdmin({
    username: payload.username,
    passwordRecord: payload.passwordRecord,
    totpSecret: secret,
    totpCode: code,
  });
  await clearSetupAttempts(rate);
  return result;
}
