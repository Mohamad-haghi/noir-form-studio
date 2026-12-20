import { createFileRoute } from "@tanstack/react-router";

import { BookingCancellation } from "@/components/booking/BookingCancellation";

export const Route = createFileRoute("/cancel")({
  head: () => ({
    meta: [
      { title: "لغو نوبت آنلاین | سالن حقی" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "لغو نوبت سالن حقی با کد پیگیری و شماره تماس ثبت‌شده." },
    ],
  }),
  component: BookingCancellation,
});
