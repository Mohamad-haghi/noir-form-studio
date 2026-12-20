import { createFileRoute } from "@tanstack/react-router";

import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "مدیریت سالن حقی | HAGHI STUDIO" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "پنل داخلی و امن مدیریت سالن حقی." },
    ],
  }),
  component: AdminDashboard,
});
