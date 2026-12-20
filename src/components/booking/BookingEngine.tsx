import { Button } from "@/components/ui-kit/Button";
import { business } from "@/data/site";

export function BookingEngine() {
  return (
    <section className="border border-border p-6 sm:p-8" aria-labelledby="booking-unavailable-title">
      <p className="label text-brand">رزرو آنلاین</p>
      <h2 id="booking-unavailable-title" className="display-xl mt-4 text-balance">
        سامانه رزرو آنلاین در حال آماده‌سازی است
      </h2>
      <p className="mt-5 max-w-xl text-sm leading-relaxed text-muted-foreground">
        هنوز زمان‌های آزاد و ثبت نوبت به سامانه واقعی متصل نشده‌اند. برای جلوگیری از نمایش زمان‌های نمونه یا ایجاد درخواست ثبت‌نشده، رزرو آنلاین موقتاً غیرفعال است.
      </p>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
        برای هماهنگی نوبت، لطفاً مستقیماً با مجموعه تماس بگیرید.
      </p>
      <Button className="mt-6" asChild>
        <a href={business.phoneHref}>تماس با مجموعه · <bdi dir="ltr">{business.phone}</bdi></a>
      </Button>
    </section>
  );
}
