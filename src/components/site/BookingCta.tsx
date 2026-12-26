import { Button } from "@/components/ui-kit/Button";
import { Reveal } from "@/components/ui-kit/Reveal";

export function BookingCta() {
  return (
    <section className="border-t border-border bg-surface py-20 sm:py-28 lg:py-36">
      <div className="mx-auto max-w-[1600px] px-5 sm:px-8">
        <Reveal className="grid gap-10 lg:grid-cols-[1.2fr_1fr] lg:items-end lg:gap-20">
          <div>
            <p className="label text-brand">05 — نوبت و هماهنگی</p>
            <h2 className="display-xl mt-6 text-balance">
              برای دریافت نوبت
              <br />
              آرایشگر خود را انتخاب کنید
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-muted-foreground">
              رزرو آنلاین هنوز فعال نیست. برای هماهنگی نوبت، آرایشگر موردنظر خود را انتخاب کنید.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
            <Button size="lg" asChild>
              <a href="/#barbers">مشاهده آرایشگران</a>
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
