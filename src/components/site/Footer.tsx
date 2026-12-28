import { Button } from "@/components/ui-kit/Button";
import { business, navigation } from "@/data/site";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-background pb-28 pt-16 sm:pb-16 sm:pt-20">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_1fr_1fr] lg:gap-16">
          <div>
            <p className="font-display text-2xl font-extrabold tracking-[0.08em]">
              <span className="relative block h-14 w-24 overflow-hidden" aria-hidden="true"><img src="/brand/haghi-studio-logo-clean.svg" alt="" className="absolute left-1/2 top-1/2 h-auto w-[360px] max-w-none -translate-x-1/2 -translate-y-1/2 mix-blend-screen" /></span>
            </p>
            <p className="label mt-4 text-muted-foreground">{business.name} · {business.tagline}</p>
            <Button className="mt-8" asChild>
              <a href="/#barbers">انتخاب آرایشگر برای هماهنگی نوبت</a>
            </Button>
          </div>

          <nav aria-label="پیوندهای سایت">
            <p className="label text-brand">دسترسی سریع</p>
            <ul className="mt-5 space-y-3">
              {navigation.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    className="label text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div>
            <p className="label text-brand">تماس و نشانی</p>
            <ul className="mt-5 space-y-3 text-sm text-muted-foreground">
              <li>{business.name} · {business.address.line1}، {business.address.city}</li>
              {business.phoneHref ? <li><a href={business.phoneHref} dir="ltr" className="transition-colors hover:text-foreground">{business.phone}</a></li> : null}
              {business.openingHours.map((row) => (
                <li key={row.label}>
                  {row.label}: <bdi dir={row.value.includes("–") ? "ltr" : "rtl"}>{row.value}</bdi>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="label text-muted-foreground">
            © {year} <bdi dir="ltr">{business.brandName}</bdi> · {business.name}
          </p>
          <p className="label text-muted-foreground">تمامی حقوق محفوظ است.</p>
        </div>
      </div>
    </footer>
  );
}
