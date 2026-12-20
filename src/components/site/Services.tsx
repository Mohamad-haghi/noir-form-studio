import { formatDuration, services } from "@/data/site";

export function Services() {
  return (
    <section id="services" className="scroll-mt-20 border-t border-border py-20 sm:py-28">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <p className="label text-brand">خدمات مجموعه</p>
        <h2 className="display-xl mt-5">فهرست خدمات</h2>
        <p className="mt-6 max-w-xl text-sm leading-relaxed text-muted-foreground">
          خدمات پایه مجموعه در این فهرست آمده‌اند. مدت هر خدمت در حال حاضر یک ساعت در نظر گرفته شده و
          با توجه به نوع خدمت و شرایط مراجعه می‌تواند تغییر کند.
        </p>
        <div className="mt-12 grid gap-0 border-y border-border sm:grid-cols-2 sm:gap-x-10 lg:grid-cols-3">
          {services.map((service) => (
            <article
              key={service.id}
              className="flex min-h-36 flex-col justify-between border-b border-border py-7 last:border-b-0 sm:odd:border-r sm:odd:pr-6 sm:even:pl-6 lg:border-b lg:odd:border-r-0 lg:even:border-r lg:odd:pr-0 lg:even:pr-6 lg:nth-[3n+1]:border-r-0 lg:nth-[3n+1]:pr-0 lg:nth-[3n+2]:border-r lg:nth-[3n+2]:pr-6"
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
          ))}
        </div>
      </div>
    </section>
  );
}
