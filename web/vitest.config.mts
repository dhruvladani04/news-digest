import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  // fsModuleCache off: the suite is small (the old "reading 'config'" errors were the drive-letter case, see scripts/test.mjs)
  test: {
    include: ["lib/**/*.test.ts", "components/**/*.test.tsx"],
    environment: "node",
    fsModuleCache: false,
  },
});
