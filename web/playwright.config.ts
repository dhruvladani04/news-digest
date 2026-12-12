import { defineConfig } from "@playwright/test";

const PORT = 4321;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // reduced motion everywhere: Chrome here draws WebGL in software, and the scene's idle
  // animation (drifting motes) in every parallel browser starves the machine
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel: "chrome", trace: "retain-on-failure", reducedMotion: "reduce" },
  webServer: {
    command: `npx cross-env NEXT_PUBLIC_E2E=1 npm run build && node e2e/serve.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/new/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
