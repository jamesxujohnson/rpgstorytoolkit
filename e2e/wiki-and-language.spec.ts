import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("publishing a wiki shows the project to visitors, without redacted text", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);

  // A page with a secret in it.
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("The king is secretly a dragon");
  // Select the last word in one keystroke, check the browser has it, then redact. Under
  // load a brand-new page sometimes drops its selection a moment after it is made (a
  // known glitch, also on main, noted in focus.md), so the select + redact step retries.
  await saveNow(page);
  await expect(async () => {
    await editor(page).click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Control+Shift+ArrowLeft");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString()), { timeout: 2000 }).toBe("dragon");
    await page.keyboard.press("Control+Shift+X"); // Redact
    await expect(editor(page).locator("mark")).toHaveText("dragon", { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await saveNow(page);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(() => sb.tables.public_wikis[0]?.published).toBe(true);
  const slug = sb.tables.public_wikis[0].slug;
  const snapshot = JSON.stringify(sb.tables.public_wikis[0].snapshot);
  expect(snapshot, "the page itself was published").toContain("The king is secretly");
  expect(snapshot, "but not the redacted word").not.toContain("dragon");

  await page.goto(`/${slug}`);
  await expect(page.getByRole("heading", { name: "My Story" }).first()).toBeVisible();
  await expect(page.getByText("The Road to Emberfall").first()).toBeVisible();
  await page.getByRole("link", { name: "Characters" }).first().click();
  await expect(page.getByText("Theron").first()).toBeVisible();
});

test("switching the app to Arabic turns it right-to-left", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Language/ }).hover();
  await page.getByText("العربية", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("button", { name: "File", exact: true })).toHaveCount(0); // labels translated
});

test("pages ticked for the wiki get Redact and Spoiler before the first publish", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);

  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("A twist");
  const redact = page.getByRole("button", { name: "Redact", exact: true });
  await expect(redact, "no wiki planned yet, so no wiki buttons").toHaveCount(0);

  // Open the publish dialog (every page is ticked by default) and close it without publishing.
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await expect(redact).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Spoiler", exact: true })).toHaveCount(1);
  expect(sb.tables.public_wikis?.[0]?.published ?? false, "nothing went live").toBe(false);
});
