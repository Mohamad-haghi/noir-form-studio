import { randomUUID } from "node:crypto";

import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  hashAdminPassword,
  hashRecoveryCode,
  normalizeAdminUsername,
  verifyAdminPassword,
  verifyTotp,
} from "@/lib/admin/auth-crypto.server";
import { getDatabase } from "@/lib/db/client.server";

export class OwnerBootstrapError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "OwnerBootstrapError";
  }
}

export async function createInitialOwnerAdmin(input: {
  username: string;
  password?: string;
  passwordRecord?: { hash: string; salt: string; algorithm: "scrypt"; params: { N: number; r: number; p: number; keyLength: number } };
  totpSecret: string;
  totpCode: string;
}) {
  const username = input.username.trim();
  const usernameNormalized = normalizeAdminUsername(username);
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(usernameNormalized)) {
    throw new OwnerBootstrapError("INVALID_USERNAME", "نام کاربری باید ۳ تا ۶۴ نویسه و شامل حروف لاتین، عدد، نقطه، خط تیره یا زیرخط باشد.");
  }
  if (input.password !== undefined && (input.password.length < 12 || input.password.length > 256)) {
    throw new OwnerBootstrapError("INVALID_PASSWORD", "رمز عبور باید حداقل ۱۲ و حداکثر ۲۵۶ نویسه داشته باشد.");
  }
  if (!input.password && !input.passwordRecord) {
    throw new OwnerBootstrapError("INVALID_PASSWORD", "رمز عبور معتبر ارائه نشده است.");
  }

  let matchedStep: number | null;
  try {
    matchedStep = verifyTotp(input.totpSecret, input.totpCode);
  } catch {
    matchedStep = null;
  }
  if (matchedStep === null) {
    throw new OwnerBootstrapError("INVALID_TOTP", "کد تأیید برنامه Authenticator معتبر نیست.");
  }

  const db = getDatabase();
  const [existingOwner] = await db`
    SELECT id FROM admin_users
    WHERE role = 'owner_admin'
    LIMIT 1
  `;
  if (existingOwner) {
    throw new OwnerBootstrapError("BOOTSTRAP_ALREADY_COMPLETED", "حساب مالک قبلاً ایجاد شده است؛ bootstrap اولیه فقط یک‌بار مجاز است.");
  }

  const passwordRecord = input.passwordRecord ?? await hashAdminPassword(input.password!);
  const encryptedSecret = encryptTotpSecret(input.totpSecret);
  const recoveryCodes = generateRecoveryCodes(10);
  const recoveryHashes = recoveryCodes.map(hashRecoveryCode);
  const userId = randomUUID();

  const identity = await db.begin(async (tx) => {
    // Serialize concurrent first-owner creation attempts.
    await tx`SELECT pg_advisory_xact_lock(73165036001)`;
    const owners = await tx`
      SELECT COUNT(*)::int AS count
      FROM admin_users
      WHERE role = 'owner_admin'
    `;
    if (Number(owners[0]?.["count"] ?? 0) > 0) {
      throw new OwnerBootstrapError("BOOTSTRAP_ALREADY_COMPLETED", "حساب مالک قبلاً ایجاد شده است؛ bootstrap اولیه فقط یک‌بار مجاز است.");
    }

    const inserted = await tx`
      INSERT INTO admin_users (
        id, username, username_normalized, password_hash, password_salt, role,
        mfa_secret_ciphertext, mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at,
        mfa_last_totp_step
      )
      VALUES (
        ${userId}, ${username}, ${usernameNormalized},
        ${passwordRecord.hash}, ${passwordRecord.salt}, 'owner_admin',
        ${encryptedSecret.ciphertext}, ${encryptedSecret.iv}, ${encryptedSecret.tag},
        NOW(), ${matchedStep}
      )
      RETURNING id, username, role
    `;
    for (const codeHash of recoveryHashes) {
      await tx`
        INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
        VALUES (${randomUUID()}, ${userId}, ${codeHash})
      `;
    }
    await tx`
      INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
      VALUES (${randomUUID()}, ${userId}, 'admin.bootstrap.owner.created', 'admin_user', ${userId})
    `;
    return inserted[0] as { id: string; username: string; role: "owner_admin" };
  });

  return { identity, recoveryCodes };
}


export class BarberProvisionError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "BarberProvisionError";
  }
}

export async function createBarberOperatorAdmin(input: {
  actorId: string;
  actorPassword: string;
  actorTotpCode: string;
  username: string;
  password: string;
  totpSecret: string;
  totpCode: string;
}) {
  const username = input.username.trim();
  const usernameNormalized = normalizeAdminUsername(username);
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(usernameNormalized)) {
    throw new BarberProvisionError("INVALID_USERNAME", "نام کاربری باید ۳ تا ۶۴ نویسه و شامل حروف لاتین، عدد، نقطه، خط تیره یا زیرخط باشد.");
  }
  if (input.password.length < 12 || input.password.length > 256) {
    throw new BarberProvisionError("INVALID_PASSWORD", "رمز عبور باید حداقل ۱۲ و حداکثر ۲۵۶ نویسه داشته باشد.");
  }

  const db = getDatabase();
  const [owner] = await db`
    SELECT id, password_hash, password_salt, mfa_secret_ciphertext,
           mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at
    FROM admin_users
    WHERE id = ${input.actorId}
      AND role = 'owner_admin'
      AND is_active = TRUE
    LIMIT 1
  `;
  if (!owner || !owner["mfa_enrolled_at"] || !owner["mfa_secret_ciphertext"] || !owner["mfa_secret_iv"] || !owner["mfa_secret_tag"]) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }
  if (!await verifyAdminPassword(input.actorPassword, owner["password_salt"], owner["password_hash"])) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }

  let actorTotpStep: number | null = null;
  try {
    const ownerSecret = decryptTotpSecret(owner["mfa_secret_ciphertext"], owner["mfa_secret_iv"], owner["mfa_secret_tag"]);
    actorTotpStep = verifyTotp(ownerSecret, input.actorTotpCode);
  } catch {
    actorTotpStep = null;
  }
  if (actorTotpStep === null) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }

  let operatorTotpStep: number | null;
  try {
    operatorTotpStep = verifyTotp(input.totpSecret, input.totpCode);
  } catch {
    operatorTotpStep = null;
  }
  if (operatorTotpStep === null) {
    throw new BarberProvisionError("INVALID_OPERATOR_TOTP", "کد Authenticator آرایشگر معتبر نیست.");
  }

  const passwordRecord = await hashAdminPassword(input.password);
  const encryptedSecret = encryptTotpSecret(input.totpSecret);
  const recoveryCodes = generateRecoveryCodes(10);
  const recoveryHashes = recoveryCodes.map(hashRecoveryCode);
  const userId = randomUUID();

  try {
    const identity = await db.begin(async (tx) => {
      const [actor] = await tx`
        SELECT id
        FROM admin_users
        WHERE id = ${owner["id"]}
          AND role = 'owner_admin'
          AND is_active = TRUE
        FOR UPDATE
      `;
      if (!actor) {
        throw new BarberProvisionError("OWNER_REQUIRED", "فقط مالک فعال می‌تواند حساب آرایشگر ایجاد کند.");
      }

      const [existingOperator] = await tx`
        SELECT id FROM admin_users WHERE role = 'barber_operator' LIMIT 1 FOR UPDATE
      `;
      if (existingOperator) {
        throw new BarberProvisionError("OPERATOR_EXISTS", "حساب عملیاتی مشترک قبلاً ایجاد شده است.");
      }

      const consumedOwnerStep = await tx`
        UPDATE admin_users
        SET mfa_last_totp_step = ${actorTotpStep}, updated_at = NOW()
        WHERE id = ${owner["id"]}
          AND role = 'owner_admin'
          AND is_active = TRUE
          AND (mfa_last_totp_step IS NULL OR mfa_last_totp_step < ${actorTotpStep})
        RETURNING id
      `;
      if (consumedOwnerStep.length !== 1) {
        throw new BarberProvisionError("OWNER_MFA_REPLAY", "کد تأیید مالک قبلاً استفاده شده است؛ کد جدیدی وارد کنید.");
      }

      const inserted = await tx`
        INSERT INTO admin_users (
          id, username, username_normalized, password_hash, password_salt, role, barber_id,
          mfa_secret_ciphertext, mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at,
          mfa_last_totp_step
        )
        VALUES (
          ${userId}, ${username}, ${usernameNormalized},
          ${passwordRecord.hash}, ${passwordRecord.salt}, 'barber_operator', NULL,
          ${encryptedSecret.ciphertext}, ${encryptedSecret.iv}, ${encryptedSecret.tag},
          NOW(), ${operatorTotpStep}
        )
        RETURNING id, username, role
      `;
      for (const codeHash of recoveryHashes) {
        await tx`
          INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
          VALUES (${randomUUID()}, ${userId}, ${codeHash})
        `;
      }
      await tx`
        INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
        VALUES (${randomUUID()}, ${owner["id"]}, 'admin.provision.barber.created', 'admin_user', ${userId})
      `;
      return inserted[0] as { id: string; username: string; role: "barber_operator" };
    });
    return { identity, recoveryCodes };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error["code"] === "23505") {
      if ("constraint" in error && error["constraint"] === "idx_admin_users_single_barber_operator") {
        throw new BarberProvisionError("OPERATOR_EXISTS", "حساب عملیاتی مشترک قبلاً ایجاد شده است.");
      }
      throw new BarberProvisionError("USERNAME_TAKEN", "این نام کاربری قبلاً استفاده شده است.");
    }
    throw error;
  }
}


export async function resetBarberOperatorAdmin(input: {
  actorId: string;
  actorPassword: string;
  actorTotpCode: string;
  password: string;
  totpSecret: string;
  totpCode: string;
}) {
  if (input.password.length < 12 || input.password.length > 256) {
    throw new BarberProvisionError("INVALID_PASSWORD", "رمز عبور باید حداقل ۱۲ و حداکثر ۲۵۶ نویسه داشته باشد.");
  }
  const db = getDatabase();
  const [owner] = await db`
    SELECT id, password_hash, password_salt, mfa_secret_ciphertext,
           mfa_secret_iv, mfa_secret_tag, mfa_enrolled_at
    FROM admin_users
    WHERE id = ${input.actorId}
      AND role = 'owner_admin'
      AND is_active = TRUE
    LIMIT 1
  `;
  if (!owner || !owner["mfa_enrolled_at"] || !owner["mfa_secret_ciphertext"] || !owner["mfa_secret_iv"] || !owner["mfa_secret_tag"]) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }
  if (!await verifyAdminPassword(input.actorPassword, owner["password_salt"], owner["password_hash"])) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }
  let actorTotpStep: number | null = null;
  try {
    const ownerSecret = decryptTotpSecret(owner["mfa_secret_ciphertext"], owner["mfa_secret_iv"], owner["mfa_secret_tag"]);
    actorTotpStep = verifyTotp(ownerSecret, input.actorTotpCode);
  } catch {
    actorTotpStep = null;
  }
  if (actorTotpStep === null) {
    throw new BarberProvisionError("OWNER_AUTH_FAILED", "احراز هویت مالک ناموفق بود.");
  }
  let operatorTotpStep: number | null = null;
  try {
    operatorTotpStep = verifyTotp(input.totpSecret, input.totpCode);
  } catch {
    operatorTotpStep = null;
  }
  if (operatorTotpStep === null) {
    throw new BarberProvisionError("INVALID_OPERATOR_TOTP", "کد Authenticator جدید معتبر نیست.");
  }
  const passwordRecord = await hashAdminPassword(input.password);
  const encryptedSecret = encryptTotpSecret(input.totpSecret);
  const recoveryHashes = generateRecoveryCodes(10).map(hashRecoveryCode);

  return await db.begin(async (tx) => {
    const [actor] = await tx`
      SELECT id FROM admin_users
      WHERE id = ${owner["id"]} AND role = 'owner_admin' AND is_active = TRUE
      FOR UPDATE
    `;
    if (!actor) throw new BarberProvisionError("OWNER_REQUIRED", "فقط مالک فعال می‌تواند حساب آرایشگر را بازیابی کند.");
    const [operator] = await tx`
      SELECT id FROM admin_users
      WHERE role = 'barber_operator'
      LIMIT 1 FOR UPDATE
    `;
    if (!operator) throw new BarberProvisionError("OPERATOR_NOT_FOUND", "حساب عملیاتی آرایشگر هنوز ایجاد نشده است.");
    const consumedOwnerStep = await tx`
      UPDATE admin_users
      SET mfa_last_totp_step = ${actorTotpStep}, updated_at = NOW()
      WHERE id = ${owner["id"]}
        AND role = 'owner_admin'
        AND is_active = TRUE
        AND (mfa_last_totp_step IS NULL OR mfa_last_totp_step < ${actorTotpStep})
      RETURNING id
    `;
    if (consumedOwnerStep.length !== 1) {
      throw new BarberProvisionError("OWNER_MFA_REPLAY", "کد تأیید مالک قبلاً استفاده شده است؛ کد جدیدی وارد کنید.");
    }
    const [updated] = await tx`
      UPDATE admin_users
      SET password_hash = ${passwordRecord.hash},
          password_salt = ${passwordRecord.salt},
          mfa_secret_ciphertext = ${encryptedSecret.ciphertext},
          mfa_secret_iv = ${encryptedSecret.iv},
          mfa_secret_tag = ${encryptedSecret.tag},
          mfa_enrolled_at = NOW(),
          mfa_last_totp_step = ${operatorTotpStep},
          updated_at = NOW()
      WHERE id = ${operator["id"]}
      RETURNING id, username, role
    `;
    await tx`DELETE FROM admin_mfa_recovery_codes WHERE admin_user_id = ${operator["id"]}`;
    for (const codeHash of recoveryHashes) {
      await tx`
        INSERT INTO admin_mfa_recovery_codes (id, admin_user_id, code_hash)
        VALUES (${randomUUID()}, ${operator["id"]}, ${codeHash})
      `;
    }
    await tx`
      UPDATE admin_sessions
      SET revoked_at = NOW()
      WHERE admin_user_id = ${operator["id"]} AND revoked_at IS NULL
    `;
    await tx`
      INSERT INTO admin_audit_events (id, admin_user_id, action, entity_type, entity_id)
      VALUES (${randomUUID()}, ${owner["id"]}, 'admin.provision.barber.reset', 'admin_user', ${operator["id"]})
    `;
    return updated as { id: string; username: string; role: "barber_operator" };
  });
}
