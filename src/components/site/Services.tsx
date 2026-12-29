import { SectionHeading } from "@/components/ui-kit/SectionHeading";
import { formatDuration } from "@/data/site";
import type { PublicService } from "@/lib/public-services.server";

export function Services({ services }: { services: PublicService[] }) {
  return (
    <section id="services" className="scroll-mt-20 border-t border-border py-20 sm:py-28">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <SectionHeading
          index="03"
          eyebrow="خدمات مجموعه"
          title="فهرست خدمات"
          subtitle="خدمات فعال مجموعه در این فهرست آمده‌اند. مدت هر خدمت مطابق آخرین اطلاعات ثبت‌شده در مجموعه نمایش داده می‌شود."
        />
        <div className="mt-12 grid gap-0 border-y border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
          {services.length > 0 ? (
            services.map((service) => (
              <article
                key={service.id}
                className="group relative flex min-h-40 flex-col justify-between border-b border-border px-4 py-7 transition-colors duration-300 hover:bg-surface sm:px-5"
              >
                <span aria-hidden="true" className="absolute inset-x-4 top-0 h-px origin-right scale-x-0 bg-brand transition-transform duration-500 ease-editorial group-hover:scale-x-100" />
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="numeric-display text-xs text-brand transition-transform duration-300 group-hover:-translate-x-1">{service.index}</span>
                    <span className="text-xs text-muted-foreground">{formatDuration(service.duration)}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-medium">{service.name}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{service.description}</p>
                </div>
              </article>
            ))
          ) : (
            <p className="py-8 text-sm text-muted-foreground">در حال حاضر خدمتی برای نمایش ثبت نشده است.</p>
          )}
        </div>
      </div>
    </section>
  );
}
