import { defineConfig } from "@playwright/test";
const baseURL = process.env.TORI_E2E_BASE_URL ?? "http://127.0.0.1:3000";
export default defineConfig({ testDir: "./tests/e2e", fullyParallel: false, use: { baseURL, channel: "chrome", trace: "retain-on-failure" }, webServer: { command: "npm run dev", url: baseURL, reuseExistingServer: !process.env.CI, timeout: 120_000 } });
