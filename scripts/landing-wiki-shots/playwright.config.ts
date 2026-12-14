import { defineConfig } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import base from "../../playwright.config";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Screenshots of the real public wiki for the landing page (see README.md).
// Same fake-Supabase build as the click-through tests.
export default defineConfig({
  ...base,
  testDir: ".",
  fullyParallel: false,
  workers: 1,
  timeout: 300_000,
  reporter: "list",
  webServer: { ...(base.webServer as object), cwd: ROOT },
  use: { ...base.use, trace: "off", screenshot: "off" },
});
