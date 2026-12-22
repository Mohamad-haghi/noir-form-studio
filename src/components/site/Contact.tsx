import { MapPin, Phone } from "lucide-react";

import { Button } from "@/components/ui-kit/Button";
import { Reveal } from "@/components/ui-kit/Reveal";
import { SectionHeading } from "@/components/ui-kit/SectionHeading";
import { business } from "@/data/site";

export function Contact() {
  return (
    <section id="contact" className="scroll-mt-20 border-t border-border py-20 sm:py-28 lg:py-36">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <SectionHeading
          index="۱۰"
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
                <Button variant="solid" asChild>
                  <a href={business.phoneHref}>
                    <Phone className="h-4 w-4" strokeWidth={1.5} />
                    تماس با مجموعه · <bdi dir="ltr">{business.phone}</bdi>
                  </a>
                </Button>
              ) : null}
            </div>
          </Reveal>

          <Reveal delay={120} className="relative">
            <div className="flex aspect-4/3 flex-col justify-between border border-border bg-surface p-6 sm:p-8 lg:aspect-16/12">
              <MapPin className="h-7 w-7 text-brand" strokeWidth={1.5} />
              <div>
                <p className="label text-brand">موقعیت مجموعه</p>
                <p className="mt-4 font-display text-xl font-bold leading-relaxed">{business.address.line1}</p>
                <p className="mt-2 text-sm text-muted-foreground">{business.address.city} · {business.address.country}</p>
                <p className="mt-5 max-w-md text-xs leading-relaxed text-muted-foreground">
                  پس از دریافت پلاک و مختصات دقیق، موقعیت مجموعه روی نقشه ثبت خواهد شد.
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
