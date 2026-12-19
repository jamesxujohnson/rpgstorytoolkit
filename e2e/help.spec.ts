import { test, expect, openApp } from "./fixtures";

// Help → Help center: feature guides and engine setup guides, searchable, with a
// button that opens the feature; the Engine files dialog links to its setup guide.

test("Help menu opens the help center; search finds an engine guide", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("help-menu").click();
  await page.getByTestId("help-open-center").click();
  const hc = page.getByTestId("help-center");
  await expect(hc).toBeVisible();
  await expect(hc.getByTestId("help-start")).toContainText("How can we help?");

  // A feature guide, then its button opens the feature.
  await hc.getByTestId("help-card-timeline").click();
  await expect(hc.getByTestId("help-article-timeline")).toContainText("Sections");
  await hc.getByTestId("help-action").click();
  await expect(hc).toHaveCount(0);
  await expect(page.getByText("Section 1")).toBeVisible();

  // F1 opens it again; search + Enter opens the top match.
  await page.keyboard.press("F1");
  await expect(hc).toBeVisible();
  await hc.getByTestId("help-search").fill("datatable");
  await page.keyboard.press("Enter");
  await expect(hc.getByTestId("help-article-unreal")).toContainText("Get Data Table Row");
  await hc.getByTestId("help-search").fill("zzzz nothing");
  await expect(hc).toContainText("Nothing matches");
  await page.keyboard.press("Escape"); // clears the search
  await expect(hc.getByTestId("help-nav-godot")).toBeVisible();
  await page.keyboard.press("Escape"); // closes
  await expect(hc).toHaveCount(0);
});

test("Engine files links to the setup guide for the picked engine", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const dlg = page.getByTestId("engine-files");
  await dlg.getByTestId("ef-engine-godot").click();
  await dlg.getByTestId("ef-guide-godot").click();
  await expect(dlg).toHaveCount(0);
  const article = page.getByTestId("help-article-godot");
  await expect(article).toContainText("RpgstTable");
  await expect(article.locator(".hc-code").first()).toContainText('get_record("ARIA")');
});
