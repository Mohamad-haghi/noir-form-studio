import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

import { getDatabase } from "@/lib/db/client.server";
import { decryptTotpSecret, hashAdminPassword, hashRecoveryCode, verifyAdminPassword, verifyTotp } from "@/lib/admin/auth-crypto.server";

const SESSION_COOKIE = "haghi_admin_session";
const CSRF_COOKIE = "haghi_admin_csrf";
const ABSOLUTE_SESSION_MS = 8 * 60 * 60 * 1000;
const IDLE_SESSION_MS = 30 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
let dummyPasswordRecordPromise: ReturnType<typeof hashAdminPassword> | undefined;

function getDummyPasswordRecord() {
  dummyPasswordRecordPromise ??= hashAdminPassword(randomBytes(32).toString("base64url"));
  return dummyPasswordRecordPromise;
}

export type AdminIdentity = {
  id: string;
  username: string;
  role: "owner_admin" | "barber_operator";
  barberId: string | null;
};

export class AdminAuthError extends Error {
  constructor(readonly code: string, readonly status: number, message: string) {
    super(message);
    this.name = "AdminAuthError";
  }
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function getRateLimitSecret() {
  const secret = process.env["ADMIN_AUTH_RATE_LIMIT_SECRET"];
  if (!secret || secret.length < 32) {
    throw new AdminAuthError("AUTH_UNAVAILABLE", 503, "ورود مدیریت موقتاً در دسترس نیست.");
  }
  return secret;
}

function getTrustedPublicOrigin() {
  const configured = process.env["APP_PUBLIC_ORIGIN"];
  if (!configured) return null;
  try {
    const url = new URL(configured);
    const isLocalHttp = url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !isLocalHttp) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function isTrustedAdminOrigin(request: Request) {
  const expected = getTrustedPublicOrigin();
  return Boolean(expected && request.headers.get("origin") === expected);
}

function getCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      return part.slice(separator + 1).trim();
    }
  }
  return null;
}

function cookieOptions(secure: boolean) {
  return `Path=/; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;
}

function csrfCookieOptions(secure: boolean) {
  return `Path=/; SameSite=Strict${secure ? "; Secure" : ""}`;
}

function getSecureCookieFlag() {
  return getTrustedPublicOrigin()?.startsWith("https://") ?? false;
}

function getSessionCookieName() {
  return getSecureCookieFlag() ? "__Host-haghi_admin_session" : SESSION_COOKIE;
}

function getCsrfCookieName() {
  return getSecureCookieFlag() ? "__Host-haghi_admin_csrf" : CSRF_COOKIE;
}

function setAuthCookies(sessionToken: string, csrfToken: string) {
  const secure = getSecureCookieFlag();
  return [
    `${getSessionCookieName()}=${sessionToken}; ${cookieOptions(secure)}; Max-Age=${Math.floor(ABSOLUTE_SESSION_MS / 1000)}`,
    `${getCsrfCookieName()}=${csrfToken}; ${csrfCookieOptions(secure)}; Max-Age=${Math.floor(ABSOLUTE_SESSION_MS / 1000)}`,
  ];
}

export function clearAuthCookies() {
  const secure = getSecureCookieFlag();
  return [
    `${getSessionCookieName()}=; ${cookieOptions(secure)}; Max-Age=0`,
    `${getCsrfCookieName()}=; ${csrfCookieOptions(secure)}; Max-Age=0`,
  ];
}

function genericLoginFailure() {
  return new AdminAuthError("INVALID_CREDENTIALS", 401, "نام کاربری، رمز عبور یا کد تأیید معتبر نیست.");
}

export async function consumeAdminSensitiveAttempt(username: string) {
  const normalized = username.normalize("NFKC").trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 64) {
    throw new AdminAuthError("INVALID_CREDENTIALS", 401, "احراز هویت مالک ناموفق بود.");
  }
  await consumeLoginAttempt(`sensitive:${normalized}`);
}

async function consumeLoginAttempt(username: string) {
  const secret = getRateLimitSecret();
  const usernameHash = createHmac("sha256", secret).update(username).digest("hex");
  const windowStart = new Date(Math.floor(Date.now() / LOGIN_WINDOW_MS) * LOGIN_WINDOW_MS);
  const windowEnd = new Date(windowStart.getTime() + LOGIN_WINDOW_MS);
  const db = getDatabase();
  await db`DELETE FROM admin_login_attempts WHERE expires_at < NOW() - INTERVAL '24 hours'`;
  const result = await db`
    INSERT INTO admin_login_attempts (username_hash, window_start_utc, attempts, expires_at)
    VALUES (${usernameHash}, ${windowStart}, 1, ${windowEnd})
    ON CONFLICT (username_hash, window_start_utc)
    DO UPDATE
      SET attempts = admin_login_attempts.attempts + 1,
          expires_at = EXCLUDED.expires_at
      WHERE admin_login_attempts.attempts < 10
    RETURNING attempts
  `;
  if (result.length === 0) {
    throw new AdminAuthError("RATE_LIMITED", 429, "تعداد تلاش‌های ورود بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.");
  }
  return { usernameHash, windowStart };
}

export async function loginAdmin(input: { username: string; password: string } & (
  | { totpCode: string; recoveryCode?: never }
  | { recoveryCode: string; totpCode?: never }
)) {
  const username = input.username.normalize("NFKC").trim().toLowerCase();
  if (username.length < 3 || username.length > 64 || input.password.length < 1 || input.password.length > 256) {
    throw genericLoginFailure();
  }
  const rateLimit = await consumeLoginAttempt(username);
  const db = getDatabase();
  const rows = await db`
    SELECT u.id, u.username, u.username_normalized, u.password_hash, u.password_salt,
           u.role, u.is_active, u.barber_id, barber.is_active AS barber_is_active,
           u.mfa_secret_ciphertext, u.mfa_secret_iv, u.mfa_secret_tag, u.mfa_enrolled_at, u.mfa_last_totp_step
    FROM admin_users u
    LEFT JOIN barbers barber ON barber.id = u.barber_id
    WHERE u.username_normalized = ${username}
    LIMIT 1
  `;
  const user = rows[0] as {
    id: string; username: string; username_normalized: string; password_hash: string;
    password_salt: string; role: "owner_admin" | "barber_operator"; is_active: boolean;
    barber_id: string | null; barber_is_active: boolean | null;
    mfa_secret_ciphertext: Buffer | null; mfa_secret_iv: Buffer | null; mfa_secret_tag: Buffer | null;
    mfa_enrolled_at: Date | null; mfa_last_totp_step: string | number | null;
  } | undefined;

  const passwordRecord = user && user.is_active
    ? { salt: user.password_salt, hash: user.password_hash }
    : await getDummyPasswordRecord();
  const passwordValid = await verifyAdminPassword(input.password, passwordRecord.salt, passwordRecord.hash);
  if (!user || !user.is_active || !passwordValid ||
      (user.role === "owner_admin" && user.barber_id !== null) ||
      (user.role === "barber_operator" && user.barber_id !== null) ||
      !user.mfa_enrolled_at || !user.mfa_secret_ciphertext || !user.mfa_secret_iv || !user.mfa_secret_tag) {
    throw genericLoginFailure();
  }

  let matchedStep: number | null = null;
  let recoveryCodeHash: string | null = null;
  if (typeof input.totpCode === "string") {
    try {
      const secret = decryptTotpSecret(user.mfa_secret_ciphertext, user.mfa_secret_iv, user.mfa_secret_tag);
      matchedStep = verifyTotp(secret, input.totpCode);
    } catch {
      throw genericLoginFailure();
    }
    if (matchedStep === null) throw genericLoginFailure();
  } else {
    try {
      recoveryCodeHash = hashRecoveryCode(input.recoveryCode);
    } catch {
      throw genericLoginFailure();
    }
  }

  const sessionToken = randomBytes(32).toString("base64url");
  const csrfToken = randomBytes(32).toString("base64url");
  const sessionId = randomUUID();
  const now = new Date();
  const idleExpiry = new Date(now.getTime() + IDLE_SESSION_MS);
  const absoluteExpiry = new Date(now.getTime() + ABSOLUTE_SESSION_MS);

  const identity = await db.begin(async (tx) => {
    let consumed: Array<{ id: string; username: string; role: "owner_admin" | "barber_operator"; barberId: string | null }>;
    if (recoveryCodeHash) {
      const recovery = await tx`
        UPDATE admin_mfa_recovery_codes
        SET consumed_at = NOW()
        WHERE admin_user_id = ${user.id}
          AND code_hash = ${recoveryCodeHash}
          AND consumed_at IS NULL
        RETURNING id
      `;
      if (recovery.length !== 1) throw genericLoginFailure();
      consumed = await tx`
        UPDATE admin_users
        SET last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id} AND is_active = TRUE
        RETURNING id, username, role, barber_id AS "barberId"
      `;
    } else {
      consumed = await tx`
        UPDATE admin_users
        SET mfa_last_totp_step = ${matchedStep}, last_login_at = NOW(), updated_at = NOW()
        WHERE id = ${user.id}
          AND is_active = TRUE
          AND (mfa_last_totp_step IS NULL OR mfa_last_totp_step < ${matchedStep})
        RETURNING id, username, role, barber_id AS "barberId"
      `;
    }
    if (consumed.length !== 1) throw genericLoginFailure();

    await tx`
      INSERT INTO admin_sessions (
        id, admin_user_id, token_hash, csrf_token_hash,
        created_at, last_seen_at, idle_expires_at, absolute_expires_at, mfa_verified_at
      )
      VALUES (
        ${sessionId}, ${user.id}, ${sha256(sessionToken)}, ${sha256(csrfToken)},
        ${now}, ${now}, ${idleExpiry}, ${absoluteExpiry}, ${now}
      )
    `;
    await tx`
      INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
      VALUES (${randomUUID()}, ${user.id}, ${recoveryCodeHash ? "admin.login.recovery_code" : "admin.login.success"}, 'admin_session', ${sessionId})
    `;
    return consumed[0] as AdminIdentity;
  });

  await db`
    DELETE FROM admin_login_attempts
    WHERE username_hash = ${rateLimit.usernameHash}
      AND window_start_utc = ${rateLimit.windowStart}
  `;
  return { identity, cookies: setAuthCookies(sessionToken, csrfToken) };
}

export async function getAdminSession(request: Request) {
  const token = getCookie(request, getSessionCookieName());
  if (!token || token.length > 128) return null;
  const tokenHash = sha256(token);
  const db = getDatabase();
  const rows = await db`
    UPDATE admin_sessions AS s
    SET last_seen_at = NOW(),
        idle_expires_at = LEAST(NOW() + INTERVAL '30 minutes', s.absolute_expires_at)
    FROM admin_users AS u
    WHERE s.admin_user_id = u.id
      AND s.token_hash = ${tokenHash}
      AND s.revoked_at IS NULL
      AND s.idle_expires_at > NOW()
      AND s.absolute_expires_at > NOW()
      AND u.is_active = TRUE
      AND s.mfa_verified_at IS NOT NULL
      AND (
        (u.role = 'owner_admin' AND u.barber_id IS NULL)
        OR (u.role = 'barber_operator' AND u.barber_id IS NULL)
      )
    RETURNING s.id AS session_id, s.admin_user_id, s.csrf_token_hash, u.username, u.role, u.barber_id
  `;
  if (rows.length !== 1) return null;
  const row = rows[0] as {
    session_id: string; admin_user_id: string; csrf_token_hash: string;
    username: string; role: "owner_admin" | "barber_operator"; barber_id: string | null;
  };
  return {
    sessionId: row.session_id,
    identity: { id: row.admin_user_id, username: row.username, role: row.role, barberId: row.barber_id } as AdminIdentity,
    csrfTokenHash: row.csrf_token_hash,
  };
}

export async function verifyAdminCsrf(request: Request, session: Awaited<ReturnType<typeof getAdminSession>>) {
  if (!session || !isTrustedAdminOrigin(request)) return false;
  const cookieToken = getCookie(request, getCsrfCookieName());
  const headerToken = request.headers.get("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken.length > 128 || headerToken.length > 128) return false;
  const cookieHash = sha256(cookieToken);
  const headerHash = sha256(headerToken);
  const storedHash = session.csrfTokenHash;
  const expected = Buffer.from(storedHash, "hex");
  const cookieDigest = Buffer.from(cookieHash, "hex");
  const headerDigest = Buffer.from(headerHash, "hex");
  return expected.length === 32 &&
    timingSafeEqual(expected, cookieDigest) &&
    timingSafeEqual(expected, headerDigest);
}

export async function logoutAdmin(sessionId: string, adminUserId: string) {
  const db = getDatabase();
  await db.begin(async (tx) => {
    await tx`
      UPDATE admin_sessions SET revoked_at = NOW()
      WHERE id = ${sessionId} AND revoked_at IS NULL
    `;
    await tx`
      INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
      VALUES (${randomUUID()}, ${adminUserId}, 'admin.logout', 'admin_session', ${sessionId})
    `;
  });
}
