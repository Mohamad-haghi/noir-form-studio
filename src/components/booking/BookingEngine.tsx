import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Button } from "@/components/ui-kit/Button";
import { barbers, services } from "@/data/site";

type BookingSlot = {
  time: string;
  startsAtUtc: string;
  endsAtUtc: string;
  durationMinutes: number;
};
type BookingConfirmation = {
  reference: string;
  barberId: string;
  startsAtUtc: string;
  endsAtUtc: string;
  status: string;
};
type ApiError = { error?: { message?: string } };

function tehranToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}
function addDays(date: string, days: number) {
  const [year = 1970, month = 1, day = 1] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}
function formatTehranDate(date: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "long",
  }).format(new Date(date + "T12:00:00+03:30"));
}
function formatTehranTime(value: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}
function apiError(payload: unknown, fallback: string) {
  if (payload && typeof payload === "object" && "error" in payload) {
    const message = (payload as ApiError).error?.message;
    if (message) return message;
  }
  return fallback;
}

export function BookingEngine({ enabled = false }: { enabled?: boolean }) {
  const [barberId, setBarberId] = useState(barbers[0]?.id ?? "");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [date, setDate] = useState(tehranToday);
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [selectedTime, setSelectedTime] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNote, setCustomerNote] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const today = tehranToday();
  const maxDate = addDays(today, 20);
  const availableServices = useMemo(
    () => services.filter((service) => service.barberIds.includes(barberId)),
    [barberId],
  );
  const selectedSlot = slots.find((slot) => slot.time === selectedTime);

  useEffect(() => {
    setSlots([]);
    setSelectedTime("");
    setNotice("");
    setError("");
  }, [barberId, serviceIds, date]);

  useEffect(() => {
    setIdempotencyKey(null);
  }, [barberId, serviceIds, date, selectedTime, customerName, customerPhone, customerNote]);

  function toggleService(serviceId: string, checked: boolean) {
    setServiceIds((current) => checked
      ? [...current, serviceId]
      : current.filter((id) => id !== serviceId));
  }

  async function loadAvailability() {
    if (!barberId || serviceIds.length === 0 || !date) return;
    setLoadingSlots(true);
    setError("");
    setNotice("");
    setSlots([]);
    setSelectedTime("");
    try {
      const query = new URLSearchParams({
        barberId,
        serviceIds: serviceIds.join(","),
        date,
      });
      const response = await fetch(`/api/booking/availability?${query.toString()}`, {
        method: "GET", cache: "no-store", credentials: "same-origin",
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiError(payload, "دریافت زمان‌های آزاد انجام نشد."));
      const result = payload as { slots?: BookingSlot[] };
      setSlots(result.slots ?? []);
      if (!result.slots?.length) setNotice("برای این روز زمان آزادی پیدا نشد. تاریخ دیگری را امتحان کنید.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت زمان‌های آزاد انجام نشد.");
    } finally {
      setLoadingSlots(false);
    }
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSlot || !barberId || !serviceIds.length) return;
    setSubmitting(true);
    setError("");
    setNotice("");
    const key = idempotencyKey ?? crypto.randomUUID();
    setIdempotencyKey(key);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          barberId,
          serviceIds,
          date,
          time: selectedSlot.time,
          customerName,
          customerPhone,
          customerNote,
        }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(apiError(payload, "ثبت نوبت انجام نشد."));
      const result = payload as { booking?: BookingConfirmation };
      if (!result.booking) throw new Error("پاسخ ثبت نوبت کامل نیست؛ وضعیت را از طریق پروفایل آرایشگر انتخاب‌شده پیگیری کنید.");
      setConfirmation(result.booking);
      setSlots([]);
      setSelectedTime("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت نوبت انجام نشد. در صورت تکرار، از طریق پروفایل آرایشگر انتخاب‌شده پیگیری کنید.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetBooking() {
    setConfirmation(null);
    setServiceIds([]);
    setDate(tehranToday());
    setSlots([]);
    setSelectedTime("");
    setCustomerName("");
    setCustomerPhone("");
    setCustomerNote("");
    setIdempotencyKey(null);
    setError("");
    setNotice("");
  }

  if (!enabled) return (
    <section className="border border-border p-6 sm:p-8" aria-labelledby="booking-unavailable-title">
      <p className="label text-brand">رزرو آنلاین</p>
      <h2 id="booking-unavailable-title" className="display-xl mt-4 text-balance">
        سامانه رزرو آنلاین در حال آماده‌سازی است
      </h2>
      <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        تا تکمیل آزمون‌های پذیرش و آماده‌شدن محیط عملیاتی، ثبت نوبت عمومی غیرفعال است. برای جلوگیری از نمایش زمان نمونه یا ایجاد رزرو ناخواسته، این بخش هنوز فعال نشده است.
      </p>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        برای هماهنگی نوبت جدید، آرایشگر موردنظر خود را از فهرست مجموعه انتخاب کنید. اگر نوبت قبلی دارید و بیش از ۱۲ ساعت تا شروع آن باقی مانده، می‌توانید از <a href="/cancel" className="text-brand underline underline-offset-4">صفحه لغو آنلاین نوبت</a> استفاده کنید.
      </p>
      <Button className="mt-6" asChild>
        <a href="/#barbers">مشاهده آرایشگران</a>
      </Button>
    </section>
  );

  if (confirmation) return (
    <section className="border border-emerald-500/30 bg-emerald-500/5 p-6 sm:p-8" aria-live="polite">
      <p className="label text-emerald-300">درخواست ثبت شد</p>
      <h2 className="mt-3 text-2xl font-bold">نوبت شما تأیید شد</h2>
      <p className="mt-4 text-sm leading-7 text-muted-foreground">کد پیگیری را نگه دارید و برای پیگیری‌های بعدی از آن استفاده کنید. پیامک یا پرداخت آنلاین در این سامانه فعال نیست.</p>
      <dl className="mt-6 grid gap-3 border border-border bg-background p-4 sm:grid-cols-2">
        <div><dt className="text-xs text-muted-foreground">کد پیگیری</dt><dd className="mt-1 text-lg font-bold tracking-wider" dir="ltr">{confirmation.reference}</dd></div>
        <div><dt className="text-xs text-muted-foreground">آرایشگر</dt><dd className="mt-1 font-semibold">{barbers.find((barber) => barber.id === confirmation.barberId)?.name ?? "آرایشگر"}</dd></div>
        <div><dt className="text-xs text-muted-foreground">تاریخ</dt><dd className="mt-1 font-semibold">{formatTehranDate(date)}</dd></div>
        <div><dt className="text-xs text-muted-foreground">ساعت</dt><dd className="mt-1 font-semibold">{formatTehranTime(confirmation.startsAtUtc)}</dd></div>
      </dl>
      <p className="mt-5 text-sm text-muted-foreground">برای لغو آنلاین تا ۱۲ ساعت پیش از نوبت، <a href="/cancel" className="text-brand underline underline-offset-4">اینجا را انتخاب کنید</a>. برای تغییر نوبت با آرایشگر انتخاب‌شده تماس بگیرید.</p>
      <button onClick={resetBooking} className="mt-6 h-11 border border-border px-5 text-sm hover:border-brand">ثبت نوبت دیگر</button>
    </section>
  );

  return (
    <section className="border border-border p-5 sm:p-8" aria-labelledby="booking-form-title" dir="rtl">
      <p className="label text-brand">رزرو آنلاین · HAGHI STUDIO</p>
      <h2 id="booking-form-title" className="mt-3 text-2xl font-bold">انتخاب نوبت</h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">آرایشگر و خدمات را انتخاب کنید، سپس زمان‌های آزاد واقعی را دریافت کنید. مدت و ظرفیت از سامانه مرکزی محاسبه می‌شود.</p>

      <form onSubmit={submitBooking} className="mt-7 space-y-7">
        <fieldset>
          <legend className="mb-3 text-sm font-semibold">۱. انتخاب آرایشگر</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {barbers.map((barber) => (
              <label key={barber.id} className={`flex cursor-pointer items-center gap-3 border p-4 transition-colors ${barberId === barber.id ? "border-brand bg-brand/5" : "border-border"}`}>
                <input type="radio" name="barber" value={barber.id} checked={barberId === barber.id} onChange={() => setBarberId(barber.id)} />
                <span className="font-semibold">{barber.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold">۲. انتخاب خدمات</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {availableServices.map((service) => (
              <label key={service.id} className={`flex cursor-pointer items-start gap-3 border p-3 transition-colors ${serviceIds.includes(service.id) ? "border-brand bg-brand/5" : "border-border"}`}>
                <input type="checkbox" checked={serviceIds.includes(service.id)} onChange={(event) => toggleService(service.id, event.target.checked)} className="mt-1" />
                <span><span className="block text-sm font-medium">{service.name}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{service.description}</span></span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">امکان انتخاب چند خدمت برای یک آرایشگر وجود دارد.</p>
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold">۳. انتخاب تاریخ</legend>
          <div className="max-w-xs">
            <input type="date" required min={today} max={maxDate} value={date} onChange={(event) => setDate(event.target.value)} className="h-12 w-full border border-border bg-background px-3 text-left" dir="ltr" />
            <p className="mt-2 text-xs text-muted-foreground">تاریخ‌ها بر اساس ساعت مشهد محاسبه می‌شوند؛ امکان انتخاب تا ۲۰ روز آینده وجود دارد.</p>
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold">۴. زمان‌های آزاد</legend>
          <button type="button" disabled={!barberId || !serviceIds.length || !date || loadingSlots} onClick={() => void loadAvailability()} className="h-11 border border-brand px-5 text-sm text-brand disabled:opacity-40">
            {loadingSlots ? "در حال دریافت زمان‌ها…" : "نمایش زمان‌های آزاد"}
          </button>
          {slots.length > 0 && <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => <button key={slot.startsAtUtc} type="button" onClick={() => setSelectedTime(slot.time)} className={`h-11 border text-sm ${selectedTime === slot.time ? "border-brand bg-brand text-brand-foreground" : "border-border hover:border-brand"}`}>{slot.time}</button>)}
          </div>}
          {selectedSlot && <p className="mt-3 text-xs text-muted-foreground">مدت کل خدمات: {selectedSlot.durationMinutes} دقیقه</p>}
        </fieldset>

        <fieldset>
          <legend className="mb-3 text-sm font-semibold">۵. اطلاعات تماس</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm">نام و نام خانوادگی
              <input required minLength={2} maxLength={100} autoComplete="name" value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="mt-2 h-12 w-full border border-border bg-background px-3" />
            </label>
            <label className="text-sm">شماره موبایل
              <input required minLength={8} maxLength={24} type="tel" inputMode="tel" autoComplete="tel" placeholder="09xxxxxxxxx" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} className="mt-2 h-12 w-full border border-border bg-background px-3 text-left" dir="ltr" />
            </label>
          </div>
          <label className="mt-4 block text-sm">توضیحات (اختیاری)
            <textarea maxLength={500} rows={3} value={customerNote} onChange={(event) => setCustomerNote(event.target.value)} className="mt-2 w-full border border-border bg-background p-3" />
          </label>
        </fieldset>

        {error && <p role="alert" className="border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}
        {notice && <p role="status" className="border border-border p-3 text-sm text-muted-foreground">{notice}</p>}
        <div className="border-t border-border pt-5">
          <p className="mb-4 text-xs leading-6 text-muted-foreground">با ثبت نوبت، اطلاعات تماس برای مدیریت رزرو استفاده می‌شود. پرداخت در محل انجام می‌شود و هیچ مبلغی در سایت دریافت نمی‌شود.</p>
          <button type="submit" disabled={!selectedSlot || !customerName.trim() || !customerPhone.trim() || submitting} className="h-12 w-full bg-brand px-5 font-semibold text-brand-foreground disabled:opacity-40">
            {submitting ? "در حال ثبت نوبت…" : "ثبت نهایی نوبت"}
          </button>
        </div>
      </form>
    </section>
  );
}
