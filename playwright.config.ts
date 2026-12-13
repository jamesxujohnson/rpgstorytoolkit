import { defineConfig } from "@playwright/test";

// Click-through tests of the real web app (npm run e2e). The app is built with a
// fake Supabase URL that each test answers itself (e2e/fakeSupabase.ts), so no
// account, network or real data is involved.
const PORT = 4319;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1400, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: `vite build --outDir .e2e-dist --emptyOutDir && vite preview --outDir .e2e-dist --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { VITE_SUPABASE_URL: "http://fake-sb.test", VITE_SUPABASE_ANON_KEY: "fake-anon-key" },
  },
});
