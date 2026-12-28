import { MapPin, Phone, Users } from "lucide-react";

import { Button } from "@/components/ui-kit/Button";
import { Reveal } from "@/components/ui-kit/Reveal";
import { SectionHeading } from "@/components/ui-kit/SectionHeading";
import { business } from "@/data/site";

export function Contact() {
  return (
    <section id="contact" className="scroll-mt-20 border-t border-border py-20 sm:py-28 lg:py-36">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <SectionHeading
          index="07"
          eyebrow="نشانی و راه‌های ارتباطی"
          title="با ما در ارتباط باشید"
          subtitle={`${business.address.line1}، ${business.address.city}`}
        />
        <div className="mt-12 grid gap-10 sm:mt-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <Reveal>
            <address className="not-italic">
              <p className="label text-muted-foreground">نشانی</p>
              <p className="mt-3 font-display text-xl font-bold leading-relaxed">
                {business.address.line1}
                <br />
                {business.address.city}، {business.address.country}
              </p>
            </address>

            <dl className="mt-10 border-t border-border">
              {business.openingHours.map((row) => (
                <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border py-4">
                  <dt className="label text-muted-foreground">{row.label}</dt>
                  <dd className="text-sm font-bold">
                    {row.value.includes("–") ? <bdi dir="ltr">{row.value}</bdi> : row.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {business.phoneHref ? (
                <Button variant="outline" asChild>
                  <a href={business.phoneHref} dir="ltr">
                    <Phone className="h-4 w-4" strokeWidth={1.5} />
                    {business.phone}
                  </a>
                </Button>
              ) : null}
              <Button variant="solid" asChild>
                <a href="/#barbers">
                  <Users className="h-4 w-4" strokeWidth={1.5} />
                  انتخاب آرایشگر برای هماهنگی نوبت
                </a>
              </Button>
            </div>
          </Reveal>

          <Reveal delay={120} className="relative">
            <div className="flex aspect-4/3 flex-col justify-between border border-border bg-surface p-6 sm:p-8 lg:aspect-16/12">
              <MapPin className="h-7 w-7 text-brand" strokeWidth={1.5} />
              <div>
                <p className="label text-brand">موقعیت مجموعه</p>
                <p className="mt-4 font-display text-xl font-bold leading-relaxed">{business.address.line1}</p>
                <p className="mt-2 text-sm text-muted-foreground">{business.address.city} · {business.address.country}</p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.mapQuery)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-flex min-h-11 items-center gap-2 border border-brand/40 px-4 py-2 text-sm font-semibold text-brand transition-[background-color,border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-brand hover:bg-brand/10 active:translate-y-0"
                >
                  <MapPin className="h-4 w-4" strokeWidth={1.5} />
                  جست‌وجوی نشانی در نقشه
                </a>
                <p className="mt-3 max-w-md text-xs leading-relaxed text-muted-foreground">
                  نشانی مجموعه ثبت شده است؛ به‌دلیل نداشتن پلاک یا مختصات مستقل، نقطه دقیق ورودی روی نقشه مشخص نشده است.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
