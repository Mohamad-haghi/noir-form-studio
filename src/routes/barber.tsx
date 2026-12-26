import { createFileRoute } from "@tanstack/react-router";

import { AdminDashboard } from "@/components/admin/AdminDashboard";

function BarberPanelRoute() {
  return <AdminDashboard panel="barber" />;
}

export const Route = createFileRoute("/barber")({
  head: () => ({
    meta: [
      { title: "پنل آرایشگر | HAGHI STUDIO" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "ورود امن و پنل عملیاتی آرایشگران سالن حقی." },
    ],
  }),
  component: BarberPanelRoute,
});
