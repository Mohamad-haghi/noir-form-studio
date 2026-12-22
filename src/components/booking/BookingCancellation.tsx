import { useState, type FormEvent } from "react";

type CancellationResponse = { changed: boolean; cancellation: { reference: string; status: "cancelled" } };
type ApiError = { error?: { message?: string } };

function getError(payload: unknown) {
  if (payload && typeof payload === "object" && "error" in payload) {
    return (payload as ApiError).error?.message ?? "لغو نوبت انجام نشد.";
  }
  return "لغو نوبت انجام نشد.";
}

export function BookingCancellation() {
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CancellationResponse | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/bookings/cancel", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookingReference: reference.trim().toUpperCase(), customerPhone: phone.trim() }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(getError(payload));
      setResult(payload as CancellationResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "لغو نوبت موقتاً امکان‌پذیر نیست.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-xl border border-border bg-surface p-5 sm:p-8" dir="rtl">
      <p className="label text-brand">مدیریت نوبت</p>
      <h1 className="mt-3 text-2xl font-bold">لغو نوبت آنلاین</h1>
      <p className="mt-3 text-sm leading-7 text-muted-foreground">
        کد پیگیری و همان شماره موبایلی را وارد کنید که هنگام رزرو ثبت کرده‌اید. لغو آنلاین فقط تا ۱۲ ساعت پیش از شروع نوبت امکان‌پذیر است.
      </p>
      {result ? (
        <div className="mt-7 border border-emerald-500/30 bg-emerald-500/5 p-4" role="status">
          <p className="font-semibold text-emerald-300">{result.changed ? "نوبت با موفقیت لغو شد." : "این نوبت قبلاً لغو شده بود."}</p>
          <p className="mt-2 text-sm text-muted-foreground">کد پیگیری: <bdi dir="ltr">{result.cancellation.reference}</bdi></p>
          <button onClick={() => { setResult(null); setReference(""); setPhone(""); }} className="mt-4 h-10 border border-border px-4 text-sm">بررسی نوبت دیگر</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-7 space-y-5">
          <label className="block text-sm">کد پیگیری
            <input
              required
              minLength={18}
              maxLength={18}
              autoCapitalize="characters"
              autoComplete="off"
              value={reference}
              onChange={(event) => setReference(event.target.value.toUpperCase())}
              placeholder="HS-20261221-A1B2C3"
              className="mt-2 h-12 w-full border border-border bg-background px-3 text-left tracking-wider"
              dir="ltr"
            />
          </label>
          <label className="block text-sm">شماره موبایل ثبت‌شده
            <input
              required
              minLength={8}
              maxLength={24}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="09xxxxxxxxx"
              className="mt-2 h-12 w-full border border-border bg-background px-3 text-left"
              dir="ltr"
            />
          </label>
          {error && <p role="alert" className="border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}
          <button disabled={busy || !reference.trim() || !phone.trim()} className="h-12 w-full border border-red-500/40 text-sm font-semibold text-red-300 disabled:opacity-40">
            {busy ? "در حال بررسی…" : "تأیید و لغو نوبت"}
          </button>
        </form>
      )}
      <p className="mt-6 text-xs leading-6 text-muted-foreground">اگر کمتر از ۱۲ ساعت تا نوبت باقی مانده، برای هماهنگی با آرایشگر مربوط تماس بگیرید. فهرست شماره‌های تماس در <a href="/#barbers" className="text-brand underline underline-offset-4">بخش آرایشگران</a> قرار دارد. اطلاعات تماس واردشده فقط برای تطبیق نوبت استفاده می‌شود.</p>
    </section>
  );
}
