import { test, expect } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";
import type { Page } from "@playwright/test";

// The desktop app publishes its wiki through the project's web copy (same account as
// sync, Pro). Offline it says so instead of failing, and Redact etc. keep working.

async function openDesktopExample(page: Page) {
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
}

const fileMenu = (page: Page) => page.getByRole("button", { name: "File", exact: true });

test("desktop: publish a wiki from a synced project", async ({ page, sb }) => {
  sb.signInAsPro();
  await openDesktopExample(page);

  // Not signed in yet: publishing asks to sign in first.
  await fileMenu(page).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByPlaceholder("Email").fill("tester@example.com");
  await page.getByPlaceholder("Password").fill("secret123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByPlaceholder("Password")).toBeHidden();

  // Signed in, not linked yet: offer to sync, then open the publish dialog.
  await fileMenu(page).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await expect(page.getByText(/published from this project's web copy/)).toBeVisible();
  await page.getByRole("button", { name: "Sync to web", exact: true }).click();
  await expect.poll(() => sb.tables.projects.length, { timeout: 15000 }).toBe(1);
  await page.getByRole("button", { name: "Publish", exact: true }).click({ timeout: 15000 });

  await expect.poll(() => sb.tables.public_wikis.length, { timeout: 15000 }).toBe(1);
  const wiki = sb.tables.public_wikis[0] as any;
  expect(wiki.project_row_id).toBe(sb.tables.projects[0].id);
  expect(wiki.published).toBe(true);
  expect((wiki.snapshot?.documents ?? []).length).toBeGreaterThan(0);

  // Now published: the File menu has the settings, and the top bar says the wiki is live.
  await fileMenu(page).click();
  await expect(page.getByRole("menuitem", { name: /Wiki settings/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("wiki-status-pill")).toHaveAttribute("data-status", /live|pending/);

  // An edit reaches the public wiki with the next sync (auto-sync after saving).
  await page.locator('[contenteditable="true"]').first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Desktop edit reaches the wiki.");
  await page.keyboard.press("Control+s");
  await expect.poll(() => JSON.stringify((sb.tables.public_wikis[0] as any).snapshot), { timeout: 20000 }).toContain("Desktop edit reaches the wiki.");
});

test("desktop: offline, wiki settings explain what still works", async ({ page, context }) => {
  await openDesktopExample(page);
  await context.setOffline(true);
  await fileMenu(page).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await expect(page.getByText(/You're offline\. Publishing and wiki settings need a connection/)).toBeVisible();
  await context.setOffline(false);
});
