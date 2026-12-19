import { test, expect } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";

// The desktop launcher (first screen of the desktop app): project list with search,
// a missing project, remove from recents, opening a project, and the language menu.
test("desktop launcher lists, finds, removes and opens projects", async ({ page }) => {
  await installFakeTauri(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("__ln_seed")) return;
    sessionStorage.setItem("__ln_seed", "1");
    localStorage.setItem("evenstory_recent_vaults", JSON.stringify([
      { path: "/home/me/Lost Saga", name: "Lost Saga", lastOpened: Date.now() - 3 * 86400_000 },
    ]));
  });
  await page.goto("/");
  const launcher = page.getByTestId("launcher");
  await expect(launcher).toBeVisible({ timeout: 20000 });

  // A project whose folder is gone shows as missing and can't be opened.
  const lost = page.getByTestId("launcher-project").filter({ hasText: "Lost Saga" });
  await expect(lost).toContainText("Can't find this project");
  await expect(lost.locator(".ln-row-main")).toBeDisabled();
  await expect(lost).toContainText("3 days ago");

  // Make a real project, then come back to the launcher from the File menu.
  await page.getByTestId("launcher-create").click();
  await expect(page.getByTestId("welcome-flow")).toBeVisible({ timeout: 20000 });
  await page.getByTestId("welcome-blank").click();
  await expect(page.getByRole("button", { name: "File", exact: true })).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Switch project/ }).click();
  const saveFirst = page.getByRole("button", { name: "Save & Continue" });
  if (await saveFirst.isVisible({ timeout: 2000 }).catch(() => false)) await saveFirst.click();
  await expect(launcher).toBeVisible();
  await expect(page.getByTestId("launcher-project")).toHaveCount(2);
  const names = await page.locator(".ln-row-name").allInnerTexts();
  expect(names[1]).toBe("Lost Saga"); // the project just opened comes first
  const made = names[0];

  // Search narrows the list (by name or folder), says when nothing matches, Esc clears.
  const search = page.getByTestId("launcher-search");
  await search.fill("lost");
  await expect(page.getByTestId("launcher-project")).toHaveCount(1);
  await search.fill("zzz-nothing");
  await expect(page.getByTestId("launcher-no-match")).toBeVisible();
  await search.press("Escape");
  await expect(page.getByTestId("launcher-project")).toHaveCount(2);

  // Remove the missing project from recents.
  await lost.hover();
  await lost.getByRole("button", { name: /Remove from recents/ }).click();
  await expect(page.getByTestId("launcher-project")).toHaveCount(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("evenstory_recent_vaults") || "[]"));
  expect(stored.map((v: { name: string }) => v.name)).toEqual([made]);

  // Language menu (no raw dropdown): switching to Arabic turns the launcher right-to-left.
  await page.getByRole("button", { name: "Language" }).click();
  await page.getByRole("menuitemradio", { name: "العربية" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: /اللغة|Language/ }).click();
  await page.getByRole("menuitemradio", { name: "English" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("dir", "rtl");

  // Enter in the search box opens the top match.
  await search.fill(made.slice(0, 3));
  await search.press("Enter");
  await expect(page.getByRole("button", { name: "File", exact: true })).toBeVisible({ timeout: 20000 });
  await expect(launcher).toHaveCount(0);
});
