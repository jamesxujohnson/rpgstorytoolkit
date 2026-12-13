import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("publishing a wiki shows the project to visitors, without redacted text", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);

  // A page with a secret in it.
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("The king is secretly a dragon");
  for (let i = 0; i < "dragon".length; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("Control+Shift+X"); // Redact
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
