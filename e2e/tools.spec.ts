import path from "node:path";
import { test, expect, openApp, saveNow } from "./fixtures";

test("the timeline opens", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitem", { name: /Timeline/ }).click();
  await expect(page.getByText("Section 1")).toBeVisible();
  await page.getByRole("button", { name: "Line", exact: true }).click();
  await page.getByRole("button", { name: "Sections", exact: true }).click();
  await expect(page.getByText("Section 1")).toBeVisible();
});

test("a world map can be made and a document pinned on it", async ({ page, sb }) => {
  sb.signInAsPro(); // guests can't upload map images
  await openApp(page);
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitem", { name: /World map/i }).click();
  await page.getByPlaceholder(/Azeroth/).fill("Eldoria");
  await page.getByRole("button", { name: "Continue" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByText("Click to upload an image").click();
  await (await chooser).setFiles(path.join(process.cwd(), "public/og-image.png"));
  await expect(page.locator("img[src*=og-image]").first()).toBeVisible();

  await page.keyboard.press("d"); // Document pin tool
  await page.getByPlaceholder(/Search documents/).fill("Road");
  await page.keyboard.press("Enter");
  await page.mouse.move(500, 500);
  await page.mouse.click(500, 500);
  await expect(page.getByText("The Road to Emberfall").first()).toBeVisible();

  await saveNow(page);
  // "Saved." can still be on screen from an earlier save, so wait for the pin to land.
  await expect.poll(() => sb.savedProject().worldMapDocPins?.length ?? 0).toBe(1);
  const p = sb.savedProject();
  const chapter = p.documents.find((d: any) => d.title === "The Road to Emberfall");
  expect(p.worldMapDocPins).toEqual([expect.objectContaining({ docId: chapter.id })]);
  const map = p.collections.find((c: any) => c.name === "Map");
  expect(map?.rows.some((r: any) => r.values.name === "Eldoria" || r.values.id?.startsWith("MAP"))).toBe(true);
});
