import { test as base, expect, type Page } from "@playwright/test";
import { FakeSupabase } from "./fakeSupabase";

// Every test starts as a brand-new guest in English, with the first-run
// questions (persona, cookie bar) already answered so they don't cover the app.
export const test = base.extend<{ sb: FakeSupabase; errors: string[] }>({
  sb: [async ({ context }, use) => {
    const sb = new FakeSupabase();
    await sb.install(context);
    await context.addInitScript(() => {
      if (sessionStorage.getItem("__e2e_init")) return; // keep data across reloads
      sessionStorage.setItem("__e2e_init", "1");
      localStorage.setItem("evenstory_lang", "en");
      localStorage.setItem("evenstory_persona_asked", "1");
      localStorage.setItem("rpgst_consent", "denied");
    });
    await use(sb);
  }, { auto: true }] as any,
  // Uncaught page errors fail the test (checked in afterEach below).
  // Auto, or it would only start listening once afterEach asks for it.
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e?.stack || e)));
    await use(errors);
  }, { auto: true }],
});

test.afterEach(async ({ errors }) => {
  expect(errors, "uncaught errors in the page").toEqual([]);
});

export { expect };

// Open the app and wait until the starter project is on screen.
export async function openApp(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
}

// The main document / record-description editor.
export const editor = (page: Page) => page.locator('[contenteditable="true"]').first();

// Save now (Ctrl+S) and wait for the app to say so.
export async function saveNow(page: Page) {
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Saved.").first()).toBeVisible();
}
