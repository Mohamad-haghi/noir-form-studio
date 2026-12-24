import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

type SetupError = { error?: { message?: string } };
type StartResult = { secret: string; provisioningUri: string } & SetupError;
type CompleteResult = { user?: { username: string }; recoveryCodes?: string[] } & SetupError;

function csrfToken() {
  const secure = window.location.protocol === "https:";
  const name = secure ? "__Host-haghi_owner_setup_csrf" : "haghi_owner_setup_csrf";
  const prefix = name + "=";
  const item = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return item ? decodeURIComponent(item.slice(prefix.length)) : "";
}

export const Route = createFileRoute("/admin/setup")({
  head: () => ({
    meta: [
      { title: "راه‌اندازی امن مالک | HAGHI STUDIO" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
  component: OwnerSetupPage,
});

function OwnerSetupPage() {
  const [token, setToken] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [secret, setSecret] = useState("");
  const [provisioningUri, setProvisioningUri] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function begin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password !== confirmation) {
      setError("تکرار رمز عبور مطابقت ندارد.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/bootstrap/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token, username, password }),
      });
      const payload = await response.json() as StartResult;
      if (!response.ok || !payload.secret || !payload.provisioningUri) {
        setError(payload.error?.message ?? "شروع راه‌اندازی ممکن نشد.");
        return;
      }
      setSecret(payload.secret);
      setProvisioningUri(payload.provisioningUri);
      setToken("");
      setPassword("");
      setConfirmation("");
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  async function complete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const csrf = csrfToken();
    if (!csrf) {
      setError("نشست امنیتی منقضی شده است؛ صفحه را تازه‌سازی و دوباره شروع کنید.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/bootstrap/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        credentials: "same-origin",
        body: JSON.stringify({ code }),
      });
      const payload = await response.json() as CompleteResult;
      if (!response.ok || !payload.recoveryCodes) {
        setError(payload.error?.message ?? "تکمیل راه‌اندازی ممکن نشد.");
        return;
      }
      setRecoveryCodes(payload.recoveryCodes);
      setSecret("");
      setProvisioningUri("");
      setCode("");
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="mx-auto min-h-screen max-w-xl px-4 py-10 text-foreground">
      <section className="border border-border bg-surface p-5 sm:p-8">
        <p className="text-xs tracking-widest text-muted-foreground">HAGHI STUDIO</p>
        <h1 className="mt-3 text-2xl font-bold">راه‌اندازی امن حساب مالک</h1>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          این صفحه فقط برای ایجاد اولین حساب مالک است. پس از ایجاد حساب، راه‌اندازی اولیه به‌صورت دائمی قفل می‌شود.
          هیچ اطلاعاتی در نشانی صفحه یا حافظه محلی مرورگر ذخیره نمی‌شود.
        </p>

        {error && <p role="alert" className="mt-5 border border-red-500/40 p-3 text-sm text-red-300">{error}</p>}

        {recoveryCodes.length > 0 ? (
          <div className="mt-7 space-y-4">
            <h2 className="text-lg font-semibold">حساب مالک ساخته شد</h2>
            <p className="text-sm leading-7 text-muted-foreground">
              کدهای بازیابی فقط همین یک‌بار نمایش داده می‌شوند. آن‌ها را در محل امنی خارج از این مرورگر نگهداری کنید.
            </p>
            <div className="grid grid-cols-1 gap-2 rounded border border-border bg-background p-4 sm:grid-cols-2" dir="ltr">
              {recoveryCodes.map((item) => <code key={item} className="text-sm">{item}</code>)}
            </div>
            <button type="button" onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join("\n"))} className="h-11 w-full border border-brand px-4 text-sm text-brand">
              کپی کدهای بازیابی
            </button>
            <p className="text-xs leading-6 text-muted-foreground">پس از ذخیره کدها، این صفحه را ببندید و از مسیر ورود مدیریت وارد شوید.</p>
            <a href="/admin" className="block h-11 bg-brand py-3 text-center text-sm font-semibold text-brand-foreground">رفتن به ورود مدیریت</a>
          </div>
        ) : secret ? (
          <form onSubmit={complete} className="mt-7 space-y-5">
            <div className="border border-border p-4">
              <h2 className="font-semibold">۱. فعال‌سازی برنامه تأیید هویت</h2>
              <p className="mt-2 text-sm leading-7 text-muted-foreground">
                این کلید را در برنامه Authenticator وارد کنید. اگر برنامه امکان افزودن دستی ندارد، از نشانی otpauth زیر استفاده کنید.
              </p>
              <code dir="ltr" className="mt-3 block break-all rounded bg-background p-3 text-sm">{secret}</code>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm text-brand">نمایش نشانی تنظیم Authenticator</summary>
                <code dir="ltr" className="mt-2 block break-all text-xs">{provisioningUri}</code>
              </details>
            </div>
            <label className="block text-sm">
              ۲. کد شش‌رقمی برنامه را وارد کنید
              <input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required className="mt-2 h-12 w-full border border-border bg-background px-3 text-center text-xl tracking-[0.4em]" dir="ltr" />
            </label>
            <button disabled={busy || code.length !== 6} className="h-12 w-full bg-brand font-semibold text-brand-foreground disabled:opacity-50">
              {busy ? "در حال تأیید…" : "تأیید MFA و ساخت حساب مالک"}
            </button>
          </form>
        ) : (
          <form onSubmit={begin} className="mt-7 space-y-4">
            <label className="block text-sm">توکن راه‌اندازی یک‌بارمصرف
              <input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} required minLength={43} maxLength={256} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
            </label>
            <label className="block text-sm">نام کاربری مالک
              <input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required minLength={3} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,63}" className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
            </label>
            <label className="block text-sm">رمز عبور (حداقل ۱۲ نویسه)
              <input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} maxLength={256} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
            </label>
            <label className="block text-sm">تکرار رمز عبور
              <input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required minLength={12} maxLength={256} className="mt-2 h-11 w-full border border-border bg-background px-3" dir="ltr" />
            </label>
            <button disabled={busy || !token || !username || !password || !confirmation} className="h-12 w-full bg-brand font-semibold text-brand-foreground disabled:opacity-50">
              {busy ? "در حال بررسی…" : "اعتبارسنجی و آغاز راه‌اندازی"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
