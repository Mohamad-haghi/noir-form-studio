import { createFileRoute } from "@tanstack/react-router";

import { BookingEngine } from "@/components/booking/BookingEngine";
import { business } from "@/data/site";

const title = `هماهنگی نوبت | ${business.name} — ${business.brandName}`;
const description =
  "رزرو آنلاین سالن حقی هنوز فعال نیست. برای هماهنگی نوبت با سالن حقی در مشهد، بلوار پیروزی ۶۲، جنب هتل آبان تماس بگیرید.";

export const Route = createFileRoute("/book")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:locale", content: "fa_IR" },
      { property: "og:site_name", content: business.brandName },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
    ],
  }),
  component: BookPage,
});

function BookPage() {
  return (
    <section className="pt-28 pb-24 sm:pt-32">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <p className="label text-brand">هماهنگی نوبت · {business.name}</p>
        <h1 className="display-xl mt-4">درخواست نوبت</h1>
        <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted-foreground">
          رزرو آنلاین هنوز فعال نیست. تا زمان آماده‌شدن سامانه، برای هماهنگی نوبت مستقیماً با مجموعه تماس بگیرید.
        </p>
        <div className="mt-12">
          <BookingEngine enabled={false} />
        </div>
      </div>
    </section>
  );
}
