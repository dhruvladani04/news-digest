import { defineConfig } from "@playwright/test";

const PORT = 4321;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", trace: "retain-on-failure" },
  webServer: {
    command: `npm run build && node e2e/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}/new/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
