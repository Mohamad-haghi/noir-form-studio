import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type AdminUser = { id: string; username: string; role: "owner_admin" | "barber_operator"; barberId: string | null };
type Service = { id: string; name: string; description: string | null; durationMinutes: number; isActive: boolean; barberIds: string[] };
type BookingService = { serviceId: string; name: string; durationMinutes: number; position: number };
type Booking = {
  id: string; reference: string; barberId: string; barberName: string; customerName: string;
  customerPhone: string; customerNote: string | null; startsAt: string; endsAt: string;
  timezone: string; status: "confirmed" | "cancelled" | "completed" | "no_show";
  services: BookingService[];
};
type WorkingHour = {
  barberId: string; barberName: string; weekday: number; isOpen: boolean;
  opensAt: string | null; closesAt: string | null; timezone: string;
};
type ScheduleException = {
  id: string; barberId: string | null; barberName: string; startsAt: string; endsAt: string; reason: string;
};
type CalendarData = { bookings: Booking[]; workingHours: WorkingHour[]; exceptions: ScheduleException[] };
type AuditEvent = {
  id: string; actorId: string | null; actorUsername: string | null; actorRole: string | null;
  action: string; entityType: string | null; entityId: string | null; createdAt: string;
};
type AuditCursor = { before: string; beforeId: string };
type ScheduleData = { workingHours: WorkingHour[]; exceptions: ScheduleException[] };
type AdminAccount = { id: string; username: string; role: "owner_admin" | "barber_operator"; barberId: string | null; barberName: string | null; isActive: boolean; createdAt: string; lastLoginAt: string | null; mfaEnrolled: boolean };
type Tab = "overview" | "bookings" | "calendar" | "services" | "schedule" | "users" | "audit";

const weekdayNames = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
const statusNames: Record<Booking["status"], string> = {
  confirmed: "تأییدشده", cancelled: "لغوشده", completed: "انجام‌شده", no_show: "عدم مراجعه",
};
const statusStyles: Record<Booking["status"], string> = {
  confirmed: "border-amber-500/40 text-amber-300", cancelled: "border-red-500/30 text-red-300",
  completed: "border-emerald-500/30 text-emerald-300", no_show: "border-zinc-500 text-zinc-300",
};
const tabNames: Record<Tab, string> = {
  overview: "نمای کلی", bookings: "نوبت‌ها", calendar: "تقویم مشترک",
  services: "خدمات", schedule: "ساعات کاری", users: "حساب‌های مدیریت", audit: "سوابق امنیتی",
};

function tehranDate(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(Date.UTC(Number(values["year"]), Number(values["month"]) - 1, Number(values["day"]) + offsetDays))
    .toISOString().slice(0, 10);
}

function addCalendarDays(date: string, offset: number) {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + offset)).toISOString().slice(0, 10);
}
function tehranWeekStart(offsetWeeks = 0) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", weekday: "short" }).format(new Date());
  const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const daysBack = ((weekdayIndex[weekday] ?? 6) + 1) % 7;
  return tehranDate(-daysBack + offsetWeeks * 7);
}
function tehranDateKey(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(value));
}
function formatTehranDay(value: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "short",
  }).format(new Date(value + "T12:00:00+03:30"));
}
function csrfToken() {
  const secure = window.location.protocol === "https:";
  const name = secure ? "__Host-haghi_admin_csrf" : "haghi_admin_csrf";
  const prefix = name + "=";
  const item = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return item ? decodeURIComponent(item.slice(prefix.length)) : "";
}
function formatDate(value: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", weekday: "short", day: "numeric", month: "long",
  }).format(new Date(value));
}
function formatTime(value: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}
function errorMessage(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const error = (payload as { error?: { message?: string } }).error;
    if (error?.message) return error.message;
  }
  return fallback;
}

export function AdminDashboard({ panel = "admin" }: { panel?: "admin" | "barber" } = {}) {
  const isBarberPanel = panel === "barber";
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [factor, setFactor] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [calendarWeekOffset, setCalendarWeekOffset] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingFrom, setBookingFrom] = useState(tehranDate(-1));
  const [bookingTo, setBookingTo] = useState(tehranDate(14));
  const [bookingStatus, setBookingStatus] = useState("all");
  const [calendar, setCalendar] = useState<CalendarData | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminAccount[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [auditCursor, setAuditCursor] = useState<AuditCursor | null>(null);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [exceptionBarber, setExceptionBarber] = useState("");
  const [exceptionStart, setExceptionStart] = useState("");
  const [exceptionEnd, setExceptionEnd] = useState("");
  const [exceptionReason, setExceptionReason] = useState("");
  const [barberUsername, setBarberUsername] = useState("");
  const [barberPassword, setBarberPassword] = useState("");
  const [ownerReauthPassword, setOwnerReauthPassword] = useState("");
  const [ownerReauthTotp, setOwnerReauthTotp] = useState("");
  const [barberTotp, setBarberTotp] = useState("");
  const [barberTotpSecret, setBarberTotpSecret] = useState("");

  const api = useCallback(async (url: string, init: RequestInit = {}) => {
    const response = await fetch(url, {
      ...init, credentials: "same-origin", cache: "no-store",
      headers: { ...(init.headers ?? {}), ...(init.method && init.method !== "GET" ? { "x-csrf-token": csrfToken() } : {}) },
    });
    const payload: unknown = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(errorMessage(payload, "انجام درخواست با مشکل روبه‌رو شد."));
    return payload as Record<string, unknown>;
  }, []);

  const loadData = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const from = tehranDate(-1);
      const to = tehranDate(14);
      const calendarFrom = tehranWeekStart(calendarWeekOffset);
      const calendarTo = addCalendarDays(calendarFrom, 6);
      const [bookingData, calendarData, serviceData, scheduleData] = await Promise.all([
        api(`/api/admin/bookings?from=${from}&to=${to}&status=all`),
        api(`/api/admin/calendar?from=${calendarFrom}&to=${calendarTo}`),
        api("/api/admin/services"),
        api("/api/admin/schedule"),
      ]);
      setBookings((bookingData["bookings"] ?? []) as Booking[]);
      setCalendar(calendarData as unknown as CalendarData);
      setServices((serviceData["services"] ?? []) as Service[]);
      setSchedule(scheduleData as unknown as ScheduleData);
      if (user?.role === "owner_admin") {
        const userData = await api("/api/admin/users");
        setAdminUsers((userData["users"] ?? []) as AdminAccount[]);
      } else {
        setAdminUsers([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت اطلاعات پنل ممکن نشد.");
    } finally {
      setBusy(false);
    }
  }, [api, user, calendarWeekOffset]);

  const loadBookings = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api(`/api/admin/bookings?from=${bookingFrom}&to=${bookingTo}&status=${bookingStatus}`);
      setBookings((result["bookings"] ?? []) as Booking[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت سوابق نوبت‌ها ممکن نشد.");
    } finally {
      setBusy(false);
    }
  }, [api, bookingFrom, bookingTo, bookingStatus]);

  const loadAudit = useCallback(async (cursor?: AuditCursor | null) => {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (cursor) {
        params.set("before", cursor.before);
        params.set("beforeId", cursor.beforeId);
      }
      const result = await api(`/api/admin/audit?${params.toString()}`);
      setAuditEvents((result["events"] ?? []) as AuditEvent[]);
      const pagination = result["pagination"] as { hasMore?: boolean; nextCursor?: AuditCursor | null } | undefined;
      setAuditHasMore(Boolean(pagination?.hasMore));
      setAuditCursor(pagination?.nextCursor ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت سوابق امنیتی ممکن نشد.");
    } finally {
      setBusy(false);
    }
  }, [api]);

  const checkSession = useCallback(async () => {
    try {
      const result = await api("/api/admin/auth/me");
      setUser(result["user"] as AdminUser);
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, [api]);

  useEffect(() => { void checkSession(); }, [checkSession]);
  useEffect(() => { if (user) void loadData(); }, [user, loadData]);
  useEffect(() => {
    if (user?.role === "owner_admin" && tab === "audit") void loadAudit();
  }, [user, tab, loadAudit]);

  const todayBookings = useMemo(() => bookings.filter((booking) =>
    booking.status === "confirmed" && new Date(booking.startsAt).getTime() >= Date.now()
      && new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(booking.startsAt)) === tehranDate()
  ), [bookings]);
  const upcomingBookings = useMemo(() => bookings.filter((booking) =>
    booking.status === "confirmed" && new Date(booking.endsAt).getTime() >= Date.now()
  ), [bookings]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api("/api/admin/auth/login", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password, totpCode: factor.trim() }),
      });
      setUser(result["user"] as AdminUser);
      setPassword(""); setFactor("");
      setNotice("ورود با موفقیت انجام شد.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ورود انجام نشد.");
    } finally { setBusy(false); }
  }

  async function handleLogout() {
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/auth/logout", { method: "POST" });
      setUser(null); setBookings([]); setCalendar(null); setServices([]); setSchedule(null); setAdminUsers([]);
      setNotice("از حساب مدیریت خارج شدید.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خروج انجام نشد.");
    } finally { setBusy(false); }
  }

  async function mutateBooking(bookingId: string, action: "cancel" | "complete" | "no_show") {
    if (action === "cancel" && !window.confirm("از لغو این نوبت مطمئن هستید؟")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/bookings", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookingId, action }),
      });
      setNotice("وضعیت نوبت به‌روزرسانی شد.");
      await loadData();
      await loadBookings();
    } catch (err) { setError(err instanceof Error ? err.message : "تغییر نوبت انجام نشد."); }
    finally { setBusy(false); }
  }

  async function saveService(service: Service) {
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/services", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ serviceId: service.id, durationMinutes: service.durationMinutes, isActive: service.isActive }),
      });
      setNotice("خدمت ذخیره شد.");
      await loadData();
    } catch (err) { setError(err instanceof Error ? err.message : "ذخیره خدمت انجام نشد."); }
    finally { setBusy(false); }
  }

  async function saveHours(hour: WorkingHour, form: HTMLFormElement) {
    const data = new FormData(form);
    const isOpen = data.get("isOpen") === "on";
    const opensAt = isOpen ? String(data.get("opensAt") ?? "") : null;
    const closesAt = isOpen ? String(data.get("closesAt") ?? "") : null;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/schedule", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "set_working_hours", barberId: hour.barberId, weekday: hour.weekday,
          isOpen, opensAt, closesAt,
        }),
      });
      setNotice("ساعات کاری ذخیره شد.");
      await loadData();
    } catch (err) { setError(err instanceof Error ? err.message : "ذخیره ساعات کاری انجام نشد."); }
    finally { setBusy(false); }
  }

  async function createException(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!exceptionStart || !exceptionEnd) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const asTehranInstant = (value: string) => new Date(value + ":00+03:30").toISOString();
      await api("/api/admin/schedule", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "create_exception", barberId: exceptionBarber || (user?.role === "barber_operator" ? schedule?.workingHours[0]?.barberId ?? user.barberId : null),
          startsAt: asTehranInstant(exceptionStart), endsAt: asTehranInstant(exceptionEnd),
          reason: exceptionReason,
        }),
      });
      setExceptionStart(""); setExceptionEnd(""); setExceptionReason("");
      setNotice("تعطیلی یا استثنا ثبت شد.");
      await loadData();
    } catch (err) { setError(err instanceof Error ? err.message : "ثبت استثنا انجام نشد."); }
    finally { setBusy(false); }
  }

  async function deleteException(id: string) {
    if (!window.confirm("این استثنا حذف شود؟")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/schedule", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "delete_exception", exceptionId: id }),
      });
      setNotice("استثنا حذف شد.");
      await loadData();
    } catch (err) { setError(err instanceof Error ? err.message : "حذف استثنا انجام نشد."); }
    finally { setBusy(false); }
  }

  async function startBarberMfaSetup() {
    if (!barberUsername.trim() && !adminUsers.some((account) => account.role === "barber_operator")) {
      setError("ابتدا نام کاربری حساب مشترک را وارد کنید.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await api("/api/admin/users", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "start_provision",
          username: adminUsers.find((account) => account.role === "barber_operator")?.username ?? barberUsername.trim(),
        }),
      });
      setBarberTotpSecret(String(result["secret"] ?? ""));
      setBarberTotp("");
      setNotice("کلید Authenticator آماده شد؛ آن را در برنامه Authenticator ثبت کنید.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "آماده‌سازی Authenticator انجام نشد.");
    } finally { setBusy(false); }
  }

  async function saveBarberOperator(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!barberTotpSecret || !/^\d{6}$/.test(barberTotp) || !/^\d{6}$/.test(ownerReauthTotp)) {
      setError("کدهای شش‌رقمی مالک و Authenticator حساب آرایشگر را وارد کنید.");
      return;
    }
    const existingOperator = adminUsers.some((account) => account.role === "barber_operator");
    if (existingOperator && !window.confirm("رمز و Authenticator حساب مشترک جایگزین می‌شود و همه نشست‌های فعال آرایشگرها بسته خواهد شد. ادامه می‌دهید؟")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/users", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(existingOperator ? {
          action: "reset_operator",
          password: barberPassword,
          ownerPassword: ownerReauthPassword,
          ownerTotpCode: ownerReauthTotp,
          totpSecret: barberTotpSecret,
          totpCode: barberTotp,
        } : {
          action: "create_operator",
          username: barberUsername.trim(),
          password: barberPassword,
          ownerPassword: ownerReauthPassword,
          ownerTotpCode: ownerReauthTotp,
          totpSecret: barberTotpSecret,
          totpCode: barberTotp,
        }),
      });
      setBarberPassword(""); setOwnerReauthPassword(""); setOwnerReauthTotp(""); setBarberTotp("");
      setBarberTotpSecret("");
      setNotice(existingOperator ? "رمز و MFA حساب مشترک بازنشانی شد؛ نشست‌های قبلی باطل شدند." : "حساب مشترک آرایشگرها با موفقیت ایجاد شد.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ذخیره حساب آرایشگر انجام نشد.");
    } finally { setBusy(false); }
  }

  async function setAdminUserActive(account: AdminAccount, isActive: boolean) {
    if (!window.confirm(isActive ? "این حساب دوباره فعال شود؟" : "این حساب غیرفعال شود؟ نشست‌های فعال آن نیز بسته می‌شوند.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await api("/api/admin/users", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: account.id, isActive }),
      });
      setNotice(isActive ? "حساب فعال شد." : "حساب غیرفعال و نشست‌های آن باطل شد.");
      await loadData();
    } catch (err) { setError(err instanceof Error ? err.message : "تغییر وضعیت حساب انجام نشد."); }
    finally { setBusy(false); }
  }

  if (!authChecked) return <div className="flex min-h-[70vh] items-center justify-center text-sm text-muted-foreground">در حال بررسی نشست امن مدیریت…</div>;

  if (!user) return (
    <section className="min-h-screen bg-background px-5 py-16 sm:px-8" dir="rtl">
      <div className="mx-auto mt-8 max-w-md border border-border bg-surface p-6 sm:p-9">
        <p className="label text-brand">HAGHI STUDIO · ADMIN</p>
        <h1 className="mt-4 text-3xl font-bold">{isBarberPanel ? "ورود پنل آرایشگرها" : "ورود مدیریت"}</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">برای ورود، نام کاربری، گذرواژه و کد شش‌رقمی برنامه Authenticator را وارد کنید.</p>
        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <label className="block text-sm">نام کاربری
            <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-2 h-12 w-full border border-border bg-background px-3 text-left" dir="ltr" />
          </label>
          <label className="block text-sm">گذرواژه
            <input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-12 w-full border border-border bg-background px-3 text-left" dir="ltr" />
          </label>
          <label className="block text-sm">کد شش‌رقمی Authenticator
            <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={factor} onChange={(event) => setFactor(event.target.value)} className="mt-2 h-12 w-full border border-border bg-background px-3 text-left tracking-widest" dir="ltr" />
          </label>
          {error && <p role="alert" className="border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
          <button disabled={busy} className="h-12 w-full bg-brand px-5 font-semibold text-brand-foreground disabled:opacity-50">{busy ? "در حال بررسی…" : "ورود امن"}</button>
        </form>
        <p className="mt-6 text-xs leading-6 text-muted-foreground">ثبت‌نام عمومی غیرفعال است. ایجاد حساب فقط از مسیر امن مالک انجام می‌شود.</p>
      </div>
    </section>
  );

  return (
    <section className="min-h-screen bg-background px-4 py-6 sm:px-7 lg:px-10" dir="rtl">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
          <div>
            <p className="label text-brand">HAGHI STUDIO · MANAGEMENT</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{user.role === "barber_operator" ? "پنل آرایشگرها" : "پنل مدیریت سالن حقی"}</h1>
            <p className="mt-2 text-xs text-muted-foreground">{user.username} · {user.role === "owner_admin" ? "مدیریت مالک" : "مدیریت عملیاتی آرایشگاه"}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => void loadData()} disabled={busy} className="h-10 border border-border px-4 text-sm hover:border-brand">به‌روزرسانی</button>
            <button onClick={() => void handleLogout()} disabled={busy} className="h-10 border border-border px-4 text-sm hover:border-red-400 hover:text-red-300">خروج امن</button>
          </div>
        </header>

        <nav className="no-scrollbar mt-6 flex gap-2 overflow-x-auto border-b border-border pb-3">
          {(Object.keys(tabNames) as Tab[]).filter((key) =>
            (key !== "users" && key !== "audit") || user.role === "owner_admin"
          ).map((key) => (
            <button key={key} onClick={() => setTab(key)} className={`shrink-0 px-4 py-2 text-sm transition-colors ${tab === key ? "bg-brand text-brand-foreground" : "border border-border text-muted-foreground hover:text-foreground"}`}>{tabNames[key]}</button>
          ))}
        </nav>

        {error && <div role="alert" className="mt-5 border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-300">{error}</div>}
        {notice && <div role="status" className="mt-5 border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-300">{notice}</div>}
        {busy && <p className="mt-4 text-xs text-muted-foreground">در حال پردازش اطلاعات…</p>}

        {tab === "overview" && (
          <div className="mt-7 space-y-7">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="نوبت‌های امروز" value={todayBookings.length} />
              <Stat label="نوبت‌های تأییدشده آینده" value={upcomingBookings.length} />
              <Stat label="خدمات فعال" value={services.filter((service) => service.isActive).length} />
            </div>
            <section>
              <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">نوبت‌های پیش‌رو</h2><button onClick={() => setTab("bookings")} className="text-sm text-brand">همه نوبت‌ها</button></div>
              <BookingList bookings={upcomingBookings.slice(0, 6)} onAction={mutateBooking} />
            </section>
          </div>
        )}

        {tab === "bookings" && (
          <section className="mt-7 space-y-5">
            <div><h2 className="text-lg font-bold">مدیریت و سوابق نوبت‌ها</h2><p className="mt-1 text-sm text-muted-foreground">بازه دلخواه و وضعیت نوبت را انتخاب کنید؛ حداکثر ۲۰۰ نتیجه در هر درخواست نمایش داده می‌شود.</p></div>
            <div className="grid gap-3 border border-border bg-surface p-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <label className="text-xs text-muted-foreground">از تاریخ
                <input type="date" value={bookingFrom} onChange={(event) => setBookingFrom(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
              </label>
              <label className="text-xs text-muted-foreground">تا تاریخ
                <input type="date" value={bookingTo} onChange={(event) => setBookingTo(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
              </label>
              <label className="text-xs text-muted-foreground">وضعیت نوبت
                <select value={bookingStatus} onChange={(event) => setBookingStatus(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3">
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="confirmed">تأییدشده</option>
                  <option value="cancelled">لغوشده</option>
                  <option value="completed">انجام‌شده</option>
                  <option value="no_show">عدم مراجعه</option>
                </select>
              </label>
              <button onClick={() => void loadBookings()} disabled={busy || !bookingFrom || !bookingTo || bookingFrom > bookingTo} className="h-11 bg-brand px-5 font-semibold text-brand-foreground disabled:opacity-50">اعمال فیلتر</button>
            </div>
            <BookingList bookings={bookings} onAction={mutateBooking} showCustomer />
          </section>
        )}

        {tab === "calendar" && (
          <section className="mt-7 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">تقویم هفتگی مشترک</h2>
                <p className="mt-1 text-sm text-muted-foreground">{formatTehranDay(tehranWeekStart(calendarWeekOffset))} تا {formatTehranDay(addCalendarDays(tehranWeekStart(calendarWeekOffset), 6))} · ساعت مشهد</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setCalendarWeekOffset((value) => value - 1)} className="h-10 border border-border px-3 text-sm">هفته قبل</button>
                <button onClick={() => setCalendarWeekOffset(0)} className="h-10 border border-border px-3 text-sm">این هفته</button>
                <button onClick={() => setCalendarWeekOffset((value) => value + 1)} className="h-10 border border-border px-3 text-sm">هفته بعد</button>
              </div>
            </div>
            {calendar && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
              {Array.from({ length: 7 }, (_, index) => {
                const date = addCalendarDays(tehranWeekStart(calendarWeekOffset), index);
                const weekday = new Date(date + "T12:00:00+03:30").getUTCDay();
                const dayBookings = calendar.bookings
                  .filter((booking) => tehranDateKey(booking.startsAt) === date)
                  .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
                const dayHours = calendar.workingHours.filter((hour) => hour.weekday === weekday);
                const dayStart = new Date(date + "T00:00:00+03:30").getTime();
                const dayEnd = new Date(date + "T00:00:00+03:30").getTime() + 24 * 60 * 60_000;
                const dayExceptions = calendar.exceptions.filter((item) =>
                  Date.parse(item.startsAt) < dayEnd && Date.parse(item.endsAt) > dayStart
                );
                return <article key={date} className="min-h-56 border border-border bg-surface p-3">
                  <header className="border-b border-border pb-3">
                    <h3 className="text-sm font-bold">{formatTehranDay(date)}</h3>
                    <div className="mt-2 space-y-1">
                      {dayHours.map((hour) => <p key={hour.barberId} className="text-[11px] text-muted-foreground">
                        {hour.barberName}: {hour.isOpen ? `${hour.opensAt?.slice(0, 5)} تا ${hour.closesAt?.slice(0, 5)}` : "تعطیل"}
                      </p>)}
                    </div>
                  </header>
                  <div className="mt-3 space-y-2">
                    {dayBookings.map((booking) => <div key={booking.id} className="border border-border bg-background p-2">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold">{formatTime(booking.startsAt)}</span>
                        <span className={`border px-1 py-0.5 text-[10px] ${statusStyles[booking.status]}`}>{statusNames[booking.status]}</span>
                      </div>
                      <p className="mt-1 text-xs">{booking.customerName}</p>
                      <p className="mt-1 text-[10px] text-muted-foreground">{booking.barberName}</p>
                      <p className="mt-1 text-[10px] leading-5 text-muted-foreground">{booking.services.map((service) => service.name).join("، ")}</p>
                    </div>)}
                    {dayExceptions.map((item) => <div key={item.id} className="border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] text-amber-200">
                      {item.barberName} · {item.reason || "تعطیلی / استثنا"}
                    </div>)}
                    {!dayBookings.length && !dayExceptions.length && <p className="py-4 text-center text-[11px] text-muted-foreground">بدون نوبت</p>}
                  </div>
                </article>;
              })}
            </div>}
            {calendar?.exceptions.length ? <div><h3 className="mb-2 font-semibold">فهرست تعطیلی‌ها و استثناها</h3><ExceptionList items={calendar.exceptions} onDelete={deleteException} canDelete={(item) => user.role === "owner_admin" || item.barberId !== null} /></div> : null}
          </section>
        )}

        {tab === "services" && (
          <section className="mt-7">
            <h2 className="mb-2 text-lg font-bold">مدیریت خدمات</h2>
            <p className="mb-5 text-sm text-muted-foreground">{user.role === "owner_admin" ? "مدت هر خدمت و فعال یا غیرفعال بودن آن قابل تنظیم است. قیمت در این سامانه ثبت نمی‌شود." : "فهرست خدمات برای مشاهده در دسترس است؛ تغییر کاتالوگ مشترک فقط توسط مالک انجام می‌شود."}</p>
            <div className="space-y-3">{services.map((service) => <article key={service.id} className="grid gap-4 border border-border bg-surface p-4 sm:grid-cols-[1fr_130px_110px_auto] sm:items-center">
              <div><h3 className="font-semibold">{service.name}</h3><p className="mt-1 text-xs text-muted-foreground">{service.description}</p></div>
              <label className="text-xs text-muted-foreground">مدت (دقیقه)
                <input type="number" min="15" max="240" step="5" value={service.durationMinutes} disabled={user.role !== "owner_admin"} onChange={(event) => setServices((old) => old.map((item) => item.id === service.id ? { ...item, durationMinutes: Number(event.target.value) } : item))} className="mt-1 h-10 w-full border border-border bg-background px-2 text-left" dir="ltr" />
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={user.role !== "owner_admin"} checked={service.isActive} onChange={(event) => setServices((old) => old.map((item) => item.id === service.id ? { ...item, isActive: event.target.checked } : item))} />فعال</label>
              {user.role === "owner_admin" && <button onClick={() => void saveService(service)} disabled={busy} className="h-10 border border-brand px-4 text-sm text-brand disabled:opacity-50">ذخیره</button>}
            </article>)}</div>
          </section>
        )}

        {tab === "schedule" && (
          <section className="mt-7 space-y-8">
            <div><h2 className="text-lg font-bold">ساعات کاری هفتگی</h2><p className="mt-1 text-sm text-muted-foreground">ساعت‌ها بر اساس منطقه زمانی Asia/Tehran ذخیره می‌شوند. تغییر ناسازگار با نوبت قطعی رد خواهد شد.</p></div>
            {schedule && <div className="space-y-3">{schedule.workingHours.map((hour) => <form key={hour.barberId + hour.weekday} onSubmit={(event) => { event.preventDefault(); void saveHours(hour, event.currentTarget); }} className="grid gap-3 border border-border bg-surface p-4 sm:grid-cols-[1fr_100px_120px_120px_auto] sm:items-end">
              <div><p className="font-semibold">{hour.barberName}</p><p className="mt-1 text-xs text-muted-foreground">{weekdayNames[hour.weekday]}</p></div>
              <label className="flex h-10 items-center gap-2 text-sm"><input name="isOpen" type="checkbox" defaultChecked={hour.isOpen} />باز</label>
              <label className="text-xs text-muted-foreground">شروع
                <input name="opensAt" type="time" defaultValue={hour.opensAt ?? "09:00"} disabled={!hour.isOpen} className="mt-1 h-10 w-full border border-border bg-background px-2" dir="ltr" />
              </label>
              <label className="text-xs text-muted-foreground">پایان
                <input name="closesAt" type="time" defaultValue={hour.closesAt ?? "23:00"} disabled={!hour.isOpen} className="mt-1 h-10 w-full border border-border bg-background px-2" dir="ltr" />
              </label>
              <button disabled={busy} className="h-10 border border-brand px-4 text-sm text-brand disabled:opacity-50">ذخیره</button>
            </form>)}</div>}
            <div className="border border-border bg-surface p-5">
              <h3 className="font-semibold">ثبت تعطیلی یا مرخصی</h3>
              <form onSubmit={createException} className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="text-sm">محدوده
                  <select value={exceptionBarber || (user.role === "barber_operator" ? schedule?.workingHours[0]?.barberId ?? user.barberId ?? "" : "")} onChange={(event) => setExceptionBarber(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3">
                    {user.role === "owner_admin" && <option value="">هر دو آرایشگر (تعطیلی مشترک)</option>}
                    {schedule?.workingHours.filter((hour, index, all) => all.findIndex((item) => item.barberId === hour.barberId) === index).map((hour) => <option key={hour.barberId} value={hour.barberId}>{hour.barberName}</option>)}
                  </select>
                </label>
                <label className="text-sm">دلیل (اختیاری)<input value={exceptionReason} onChange={(event) => setExceptionReason(event.target.value)} maxLength={240} className="mt-2 h-11 w-full border border-border bg-background px-3" /></label>
                <label className="text-sm">شروع (ساعت مشهد)<input required type="datetime-local" value={exceptionStart} onChange={(event) => setExceptionStart(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" /></label>
                <label className="text-sm">پایان (ساعت مشهد)<input required type="datetime-local" value={exceptionEnd} onChange={(event) => setExceptionEnd(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" /></label>
                <button disabled={busy} className="h-11 bg-brand px-5 font-semibold text-brand-foreground sm:col-span-2">ثبت استثنا</button>
              </form>
              <div className="mt-5"><ExceptionList items={schedule?.exceptions ?? []} onDelete={deleteException} canDelete={(item) => user.role === "owner_admin" || item.barberId !== null} /></div>
            </div>
          </section>
        )}

        {tab === "audit" && user.role === "owner_admin" && (
          <section className="mt-7 space-y-5">
            <div>
              <h2 className="text-lg font-bold">سوابق امنیتی و مدیریتی</h2>
              <p className="mt-1 text-sm text-muted-foreground">این گزارش فقط برای مالک قابل مشاهده است و اطلاعات حساس ورود یا نشست را نمایش نمی‌دهد.</p>
            </div>
            <div className="overflow-x-auto border border-border">
              <table className="w-full min-w-[760px] text-right text-sm">
                <thead className="bg-surface text-xs text-muted-foreground">
                  <tr>
                    <th className="p-3">زمان</th><th className="p-3">حساب اجراکننده</th>
                    <th className="p-3">عملیات</th><th className="p-3">نوع موجودیت</th><th className="p-3">شناسه موجودیت</th>
                  </tr>
                </thead>
                <tbody>
                  {auditEvents.map((event) => <tr key={event.id} className="border-t border-border">
                    <td className="whitespace-nowrap p-3">{formatDate(event.createdAt)} · {formatTime(event.createdAt)}</td>
                    <td className="p-3" dir="ltr">{event.actorUsername ?? "حساب حذف‌شده"}</td>
                    <td className="p-3" dir="ltr">{event.action}</td>
                    <td className="p-3" dir="ltr">{event.entityType ?? "—"}</td>
                    <td className="max-w-48 truncate p-3 font-mono text-xs" dir="ltr">{event.entityId ?? "—"}</td>
                  </tr>)}
                  {!auditEvents.length && <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">رویدادی برای نمایش وجود ندارد.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">حداکثر ۵۰ رویداد در هر صفحه · مرتب‌سازی از جدید به قدیم</p>
              <div className="flex gap-2">
                <button onClick={() => void loadAudit()} disabled={busy} className="h-10 border border-border px-4 text-sm">صفحه نخست / تازه‌سازی</button>
                <button onClick={() => auditCursor && void loadAudit(auditCursor)} disabled={busy || !auditHasMore || !auditCursor} className="h-10 border border-brand px-4 text-sm text-brand disabled:opacity-40">رویدادهای قدیمی‌تر</button>
              </div>
            </div>
          </section>
        )}

        {tab === "users" && user.role === "owner_admin" && (
          <section className="mt-7 space-y-5">
            <div><h2 className="text-lg font-bold">حساب‌های مدیریت</h2><p className="mt-1 text-sm text-muted-foreground">این بخش فقط برای مالک قابل مشاهده است. غیرفعال‌سازی حساب، همه نشست‌های فعال آن را فوراً باطل می‌کند.</p></div>
            <div className="space-y-3">{adminUsers.map((account) => <article key={account.id} className="grid gap-3 border border-border bg-surface p-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div><p className="font-semibold" dir="ltr">{account.username}</p><p className="mt-1 text-xs text-muted-foreground">{account.role === "owner_admin" ? "مالک سایت" : "حساب عملیاتی مشترک · وحید و امید حقی"} · {account.mfaEnrolled ? "تأیید دومرحله‌ای فعال" : "تأیید دومرحله‌ای ثبت نشده"}</p><p className="mt-1 text-xs text-muted-foreground">آخرین ورود: {account.lastLoginAt ? formatDate(account.lastLoginAt) + "، " + formatTime(account.lastLoginAt) : "هنوز وارد نشده"}</p></div>
              <span className={`border px-3 py-1 text-xs ${account.isActive ? "border-emerald-500/30 text-emerald-300" : "border-red-500/30 text-red-300"}`}>{account.isActive ? "فعال" : "غیرفعال"}</span>
              <button disabled={busy} onClick={() => void setAdminUserActive(account, !account.isActive)} className="h-10 border border-border px-4 text-sm disabled:opacity-50">{account.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}</button>
            </article>)}</div>
            <div className="border border-border bg-surface p-5">
              <h3 className="font-semibold">{adminUsers.some((account) => account.role === "barber_operator") ? "بازنشانی امن حساب مشترک آرایشگرها" : "ایجاد حساب مشترک وحید و امید"}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">این یک حساب عملیاتی مشترک برای ورود به پنل آرایشگرهاست. برای ایجاد یا بازنشانی، یک رمز جدید تعیین و Authenticator را دوباره ثبت کنید. تأیید مالک فقط برای این عملیات حساس لازم است.</p>
              <form onSubmit={saveBarberOperator} className="mt-4 space-y-4">
                {!adminUsers.some((account) => account.role === "barber_operator") && <label className="block text-sm">نام کاربری حساب مشترک
                  <input required minLength={3} maxLength={64} pattern="[A-Za-z0-9._-]+" value={barberUsername} onChange={(event) => setBarberUsername(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3 text-left" dir="ltr" autoComplete="off" />
                </label>}
                <label className="block text-sm">رمز جدید حساب آرایشگرها
                  <input required minLength={12} maxLength={256} type="password" autoComplete="new-password" value={barberPassword} onChange={(event) => setBarberPassword(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3 text-left" dir="ltr" />
                  <span className="mt-1 block text-xs text-muted-foreground">حداقل ۱۲ نویسه؛ این رمز فقط هنگام ثبت به سرور ارسال می‌شود.</span>
                </label>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => void startBarberMfaSetup()} disabled={busy || (!barberUsername.trim() && !adminUsers.some((account) => account.role === "barber_operator"))} className="h-11 border border-brand px-4 text-sm text-brand disabled:opacity-50">ساخت کلید Authenticator</button>
                </div>
                {barberTotpSecret && <div className="border border-border bg-background p-4">
                  <p className="text-sm font-semibold">کلید ثبت در Authenticator</p>
                  <p className="mt-2 break-all font-mono text-sm tracking-wider" dir="ltr">{barberTotpSecret}</p>
                  <p className="mt-2 text-xs leading-6 text-muted-foreground">در برنامه Authenticator گزینه افزودن حساب با کلید دستی را بزنید؛ نوع کلید را زمان‌محور (TOTP) انتخاب کنید. این کلید فقط در همین مرحله نمایش داده می‌شود و پس از تکمیل فرم از صفحه پاک خواهد شد.</p>
                </div>}
                {barberTotpSecret && <>
                  <label className="block text-sm">کد شش‌رقمی Authenticator جدید
                    <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={barberTotp} onChange={(event) => setBarberTotp(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3 text-left tracking-widest" dir="ltr" autoComplete="one-time-code" />
                  </label>
                  <label className="block text-sm">رمز عبور مالک برای تأیید
                    <input required type="password" autoComplete="current-password" value={ownerReauthPassword} onChange={(event) => setOwnerReauthPassword(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3 text-left" dir="ltr" />
                  </label>
                  <label className="block text-sm">کد شش‌رقمی Authenticator مالک
                    <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={ownerReauthTotp} onChange={(event) => setOwnerReauthTotp(event.target.value)} className="mt-2 h-11 w-full border border-border bg-background px-3 text-left tracking-widest" dir="ltr" autoComplete="one-time-code" />
                  </label>
                  <button disabled={busy || barberPassword.length < 12 || ownerReauthPassword.length < 1 || barberTotp.length !== 6 || ownerReauthTotp.length !== 6} className="h-11 bg-brand px-5 font-semibold text-brand-foreground disabled:opacity-50">{busy ? "در حال ثبت…" : "ثبت و فعال‌سازی حساب"}</button>
                </>}
              </form>
            </div>
          </section>
        )}

        {user.role === "owner_admin" && (
          <aside className="mt-10 border border-border p-4 text-sm text-muted-foreground">
            <strong className="text-foreground">بخش مالک و زیرساخت</strong>
            <p className="mt-2 leading-6">کنترل‌های فنی، امنیتی و مدیریت حساب‌ها در مرحله بعدی پنل مالک اضافه می‌شوند. این نسخه هیچ تنظیم فنی یا زیرساختی را در اختیار نقش آرایشگر قرار نمی‌دهد.</p>
          </aside>
        )}
        <footer className="mt-12 border-t border-border pt-5 text-xs text-muted-foreground">پنل داخلی سالن حقی · منطقه زمانی Asia/Tehran · اطلاعات مدیریتی بدون ذخیره در حافظه مرورگر</footer>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="border border-border bg-surface p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-3 text-3xl font-bold tabular-nums">{new Intl.NumberFormat("fa-IR").format(value)}</p></div>;
}

function BookingList({ bookings, onAction, showCustomer = false }: {
  bookings: Booking[]; onAction: (id: string, action: "cancel" | "complete" | "no_show") => void; showCustomer?: boolean;
}) {
  if (!bookings.length) return <p className="border border-border p-6 text-center text-sm text-muted-foreground">نوبتی برای نمایش وجود ندارد.</p>;
  return <div className="space-y-3">{bookings.map((booking) => <article key={booking.id} className="border border-border bg-surface p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><p className="font-semibold">{booking.customerName}</p><p className="mt-1 text-xs text-muted-foreground">{booking.reference} · {booking.barberName}</p>
        <p className="mt-2 text-sm text-brand">{formatDate(booking.startsAt)} · {formatTime(booking.startsAt)} تا {formatTime(booking.endsAt)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{booking.services.map((service) => service.name).join("، ")}</p>
        {showCustomer && <p className="mt-2 text-xs text-muted-foreground" dir="ltr">{booking.customerPhone}</p>}
        {showCustomer && booking.customerNote && <p className="mt-2 text-xs text-muted-foreground">یادداشت: {booking.customerNote}</p>}
      </div>
      <span className={`border px-2 py-1 text-xs ${statusStyles[booking.status]}`}>{statusNames[booking.status]}</span>
    </div>
    {booking.status === "confirmed" && <div className="mt-4 flex flex-wrap gap-2">
      {new Date(booking.endsAt).getTime() <= Date.now() && <button onClick={() => onAction(booking.id, "complete")} className="h-9 border border-emerald-500/40 px-3 text-xs text-emerald-300">ثبت انجام‌شدن</button>}
      {new Date(booking.startsAt).getTime() + 10 * 60_000 <= Date.now() && <button onClick={() => onAction(booking.id, "no_show")} className="h-9 border border-border px-3 text-xs">عدم مراجعه</button>}
      {new Date(booking.startsAt).getTime() - Date.now() >= 12 * 60 * 60_000 && <button onClick={() => onAction(booking.id, "cancel")} className="h-9 border border-red-500/30 px-3 text-xs text-red-300">لغو نوبت</button>}
    </div>}
  </article>)}</div>;
}

function ExceptionList({ items, onDelete, canDelete = () => true }: { items: ScheduleException[]; onDelete: (id: string) => void; canDelete?: (item: ScheduleException) => boolean }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">استثنایی ثبت نشده است.</p>;
  return <div className="space-y-2">{items.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-border p-3">
    <div><p className="text-sm font-medium">{item.barberName} {item.reason ? "· " + item.reason : ""}</p><p className="mt-1 text-xs text-muted-foreground">{formatDate(item.startsAt)} {formatTime(item.startsAt)} تا {formatDate(item.endsAt)} {formatTime(item.endsAt)}</p></div>
    {canDelete(item) && <button onClick={() => onDelete(item.id)} className="text-xs text-red-300">حذف</button>}
  </div>)}</div>;
}
