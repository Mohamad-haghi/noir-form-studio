import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { getGlobalStartContext } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // TanStack Router applies the per-request nonce to its SSR scripts,
    // styles, and links. On hydration it reads the nonce from HeadContent.
    ssr: getGlobalStartContext()?.cspNonce
      ? { nonce: getGlobalStartContext()?.cspNonce }
      : {},
  });

  return router;
};
