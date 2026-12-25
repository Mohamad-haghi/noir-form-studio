import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";

import { AdminDashboard } from "@/components/admin/AdminDashboard";

function AdminRouteComponent() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  // The setup route may be represented as a child of /admin by file-route
  // matching. Keep the dashboard out of that branch and render the child.
  if (pathname === "/admin/setup") return <Outlet />;

  return <AdminDashboard />;
}

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "مدیریت سالن حقی | HAGHI STUDIO" },
      { name: "robots", content: "noindex, nofollow, noarchive" },
      { name: "description", content: "پنل داخلی و امن مدیریت سالن حقی." },
    ],
  }),
  component: AdminRouteComponent,
});
