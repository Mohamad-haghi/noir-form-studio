import {
  AdminAuthError,
  getAdminSession,
  verifyAdminCsrf,
  type AdminIdentity,
} from "@/lib/admin/auth-session.server";

export type AdminSession = NonNullable<Awaited<ReturnType<typeof getAdminSession>>>;

export async function requireAdminIdentity(request: Request): Promise<AdminSession> {
  const session = await getAdminSession(request);
  if (!session) {
    throw new AdminAuthError("UNAUTHENTICATED", 401, "برای ادامه وارد حساب مدیریت شوید.");
  }
  return session;
}

export async function requireOwnerAdmin(request: Request): Promise<AdminSession> {
  const session = await requireAdminIdentity(request);
  if (session.identity.role !== "owner_admin") {
    throw new AdminAuthError("FORBIDDEN", 403, "این بخش فقط در دسترس مالک سایت است.");
  }
  return session;
}

export async function requireOperationalAdmin(request: Request): Promise<AdminSession> {
  const session = await requireAdminIdentity(request);
  const role: AdminIdentity["role"] = session.identity.role;
  if (role !== "owner_admin" && role !== "barber_operator") {
    throw new AdminAuthError("FORBIDDEN", 403, "دسترسی عملیاتی مجاز نیست.");
  }
  return session;
}

export async function requireAdminMutation(
  request: Request,
  session: AdminSession,
): Promise<AdminSession> {
  if (!await verifyAdminCsrf(request, session)) {
    throw new AdminAuthError("INVALID_CSRF", 403, "درخواست امنیتی معتبر نیست.");
  }
  return session;
}
