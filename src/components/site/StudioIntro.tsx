import { Reveal } from "@/components/ui-kit/Reveal";
import { business, studioStats } from "@/data/site";

export function StudioIntro() {
  return (
    <section id="studio" className="scroll-mt-24 border-t border-border py-20 sm:py-28 lg:py-36">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:gap-20">
          <div>
            <Reveal className="flex items-center gap-4">
              <span className="label text-brand">01 — درباره مجموعه</span>
              <span className="hairline flex-1" aria-hidden="true" />
            </Reveal>
            <Reveal delay={80}>
              <h2 className="display-xl mt-8 text-balance">
                <bdi dir="ltr">{business.brandName}</bdi>
                <br />
                <span className="text-brand">{business.name}</span>
                <br />
                <span className="text-base font-medium text-muted-foreground">آرایشگاه مردانه در مشهد</span>
              </h2>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-8 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {business.shortDescription}
              </p>
            </Reveal>
            <dl className="mt-14 grid grid-cols-2 gap-y-10 sm:grid-cols-4 lg:mt-20">
              {studioStats.map((stat, i) => (
                <Reveal key={stat.label} delay={i * 90} className="border-r border-border pr-4">
                  <dt className="label mt-2 text-muted-foreground">{stat.label}</dt>
                  <dd className="numeric-display mt-1 text-[clamp(2rem,4vw,3rem)]">{stat.value}</dd>
                </Reveal>
              ))}
            </dl>
          </div>
          <Reveal delay={120} className="flex flex-col justify-end border border-border bg-surface p-7 sm:p-10">
            <p className="label text-brand">نشانی {business.name}</p>
            <p className="mt-5 font-display text-xl font-bold leading-relaxed">{business.address.line1}</p>
            <p className="mt-2 text-sm text-muted-foreground">{business.address.city}، {business.address.country}</p>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.mapQuery)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-6 inline-flex min-h-11 items-center border border-brand/40 px-4 py-2 text-sm font-semibold text-brand transition-[background-color,border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-brand hover:bg-brand/10 active:translate-y-0"
            >
              مشاهده نشانی در نقشه
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
