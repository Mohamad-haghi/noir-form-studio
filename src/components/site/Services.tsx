import { formatDuration } from "@/data/site";
import type { PublicService } from "@/lib/public-services.server";

export function Services({ services }: { services: PublicService[] }) {
  return (
    <section id="services" className="scroll-mt-20 border-t border-border py-20 sm:py-28">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <p className="label text-brand">خدمات مجموعه</p>
        <h2 className="display-xl mt-5">فهرست خدمات</h2>
        <p className="mt-6 max-w-xl text-sm leading-relaxed text-muted-foreground">
          خدمات فعال مجموعه در این فهرست آمده‌اند. مدت هر خدمت مطابق آخرین اطلاعات ثبت‌شده در مجموعه نمایش داده می‌شود.
        </p>
        <div className="mt-12 grid gap-0 border-y border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
          {services.length > 0 ? (
            services.map((service) => (
              <article
                key={service.id}
                className="flex min-h-36 flex-col justify-between border-b border-border py-7"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="label text-brand">{service.index}</span>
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
