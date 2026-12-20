import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Standalone Node.js output for local testing and future self-hosting.
  // The final Iranian host is not selected yet.
  nitro: { preset: "node_server" },
  tanstackStart: {
    server: { entry: "server" },
  },
});
