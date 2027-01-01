import { test, expect } from "./fixtures";
import type { Page } from "@playwright/test";

// The same project open in two places (src/openHere.ts): the copy opened last edits,
// the other one shows its saves read-only until "Edit here instead". Two tabs of one
// browser find each other over BroadcastChannel.

const editor = (page: Page) => page.locator('[contenteditable="true"]').first();
const bar = (page: Page) => page.getByTestId("open-here-bar");

async function open(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
}

async function typeAtEnd(page: Page, text: string) {
  await editor(page).click();
  await page.waitForTimeout(100);
  await page.keyboard.press("Control+End");
  await page.keyboard.type(text);
}

test("two tabs: the newer one edits, the other follows read-only and can take over", async ({ page, context }) => {
  await open(page);
  await expect(bar(page)).toHaveCount(0);

  const tab2 = await context.newPage();
  await open(tab2);

  // The first tab steps back; the new one edits.
  await expect(bar(page)).toHaveAttribute("data-state", "viewing");
  await expect(bar(page)).toContainText("another tab");
  await expect(bar(tab2)).toHaveCount(0, { timeout: 15000 });
  await expect(page.getByTestId("sync-pill")).toHaveAttribute("data-elsewhere", "viewing");

  // Typing in the read-only tab does nothing.
  const before = await editor(page).innerText();
  await typeAtEnd(page, "Typed in the wrong tab.");
  await expect(editor(page)).not.toContainText("Typed in the wrong tab.");
  expect(await editor(page).innerText()).toBe(before);

  // What tab two saves shows up in tab one.
  await typeAtEnd(tab2, " Written in tab two.");
  await tab2.keyboard.press("Control+s");
  await expect(editor(page)).toContainText("Written in tab two.", { timeout: 15000 });

  // Edit here instead: tab one takes over once tab two has saved and stepped back.
  await typeAtEnd(tab2, " Saved on hand over.");
  await bar(page).getByTestId("open-here-claim").click();
  await expect(bar(tab2)).toHaveAttribute("data-state", "viewing", { timeout: 10000 });
  await expect(bar(page)).toHaveCount(0, { timeout: 15000 });
  await expect(editor(page)).toContainText("Saved on hand over.");

  await typeAtEnd(page, " Back in tab one.");
  await page.keyboard.press("Control+s");
  await expect(editor(tab2)).toContainText("Back in tab one.", { timeout: 15000 });

  // Closing the editing tab hands editing back without a click.
  await page.close();
  await expect(bar(tab2)).toHaveCount(0, { timeout: 20000 });
});

// Screenshots for the thread when OPEN_TWICE_SHOTS names a folder (and a variant prefix).
const SHOTS = process.env.OPEN_TWICE_SHOTS ?? "";
const PREFIX = process.env.OPEN_TWICE_PREFIX ?? "en-dark";
const EN = (process.env.OPEN_TWICE_LANG ?? "en") === "en";
async function shot(page: Page, name: string) {
  if (SHOTS) await page.waitForTimeout(600);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${PREFIX}-${name}.png` });
}

test("desktop app and browser: the browser takes over, the desktop follows and can take it back", async ({ page, context, sb }) => {
  if (SHOTS) {
    const [lang, theme] = [process.env.OPEN_TWICE_LANG ?? "en", process.env.OPEN_TWICE_THEME ?? "dark"];
    await context.addInitScript(([th]) => { localStorage.setItem("themeMode", th); }, [theme]);
    void lang;
  }
  sb.signInAsPro();
  const { installFakeTauri } = await import("./fakeTauri");
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
  const pill = page.getByTestId("sync-pill");
  await pill.click();
  const panel = page.getByTestId("sync-panel");
  await panel.getByPlaceholder("Email").fill("tester@example.com");
  await panel.getByPlaceholder("Password").fill("secret123");
  await panel.getByRole("button", { name: "Sign in and turn on" }).click();
  await expect(pill).toHaveAttribute("data-state", "synced", { timeout: 15000 });
  await page.keyboard.press("Escape");
  const lang = process.env.OPEN_TWICE_LANG ?? "en";
  if (lang === "ar") {
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("menuitem", { name: /Language/ }).hover();
    await page.getByText("العربية", { exact: true }).click();
    await page.keyboard.press("Escape");
  }

  // Open the same project in the browser: it edits, the desktop app steps back.
  const web = await context.newPage();
  if (lang !== "en") await web.addInitScript((l) => localStorage.setItem("evenstory_lang", l), lang);
  await open(web);
  await expect(bar(page)).toHaveAttribute("data-state", "viewing", { timeout: 15000 });
  if (EN) await expect(bar(page)).toContainText("Chrome");
  await expect(bar(web)).toHaveCount(0, { timeout: 15000 });
  await page.evaluate(() => document.querySelectorAll('[data-testid="sync-toast"]').forEach((e) => e.remove()));
  await shot(page, "01-desktop-viewing");
  await web.getByTestId("sync-pill").click();
  await expect(web.getByTestId("open-now")).toBeVisible();
  if (EN) await expect(web.getByTestId("open-now")).toContainText(/desktop app/i);
  // The web panel names the linked desktop folder (its name only, never the path).
  await expect(web.getByTestId("sync-row-desktop")).toContainText(EN ? /Linked to the folder “[^/”]+”/ : /./);
  await shot(web, "02-web-editing-panel");
  await web.keyboard.press("Escape");

  // The browser's saves reach the desktop app.
  await typeAtEnd(web, " Written in the browser.");
  await web.keyboard.press("Control+s");
  await expect(editor(page)).toContainText("Written in the browser.", { timeout: 20000 });

  // The desktop app takes it back; the browser saves first and steps back.
  await typeAtEnd(web, " Saved on hand over.");
  // "taking-over" can come and go between two looks, so note every state the bar goes through.
  await page.evaluate(() => {
    const seen: string[] = ((window as any).__barStates = []);
    new MutationObserver(() => {
      const state = document.querySelector('[data-testid="open-here-bar"]')?.getAttribute("data-state");
      if (state && seen[seen.length - 1] !== state) seen.push(state);
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-state"] });
  });
  await bar(page).getByTestId("open-here-claim").click();
  await expect.poll(() => page.evaluate(() => (window as any).__barStates)).toContain("taking-over");
  await expect(bar(web)).toHaveAttribute("data-state", "viewing", { timeout: 10000 });
  await expect(bar(page)).toHaveCount(0, { timeout: 20000 });
  await expect(editor(page)).toContainText("Saved on hand over.");
  if (EN) await expect(bar(web)).toContainText(/desktop app/i);
  await shot(web, "04-web-viewing");
});

// Opening the confirmation email signs in two tabs at once. Only one starter project.
test("two tabs opened at once on a new account make one project", async ({ page, context, sb }) => {
  sb.signInAsFree();
  // Each tab's first look finds no project, and waits for the other tab's first look.
  const looked = new Set<Page>();
  await context.route("**/rest/v1/projects?**", async (route) => {
    const from = route.request().frame().page();
    if (route.request().method() !== "GET" || looked.has(from)) return route.fallback();
    looked.add(from);
    await expect.poll(() => looked.size, { timeout: 15_000 }).toBe(2);
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" });
  });
  const tab2 = await context.newPage();
  await Promise.all([open(page), open(tab2)]);
  expect(looked.size).toBe(2);
  expect(sb.tables.projects).toHaveLength(1);
});
