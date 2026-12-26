import { test, expect, openApp, saveNow } from "./fixtures";

// The world map's "New map" screen and its File menu.
const openMap = async (page: any) => {
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitem", { name: /World map/i }).click();
};
const useRecord = async (page: any, name: string) => {
  await page.getByRole("button", { name: /Use a record|Another record/ }).click();
  await page.getByPlaceholder("Search records…").fill(name);
  await page.keyboard.press("Enter");
};

test("a map can start from a blank background, and the File menu switches between maps", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await openMap(page);

  // Nothing chosen yet, then a background but no name.
  const create = page.getByTestId("map-setup-create");
  await expect(create).toBeDisabled();
  await page.getByTestId("map-blank-sea").click();
  await expect(create).toBeDisabled();
  await page.getByRole("textbox", { name: "Map name" }).fill("The Drowned Coast");
  await create.click();

  const file = page.getByTestId("map-title").locator("xpath=../..").getByRole("button", { name: "File", exact: true });
  await expect(page.getByTestId("map-title")).toContainText("The Drowned Coast");
  await expect.poll(() => sb.savedProject().view?.worldMapName).toBe("The Drowned Coast");
  const first = sb.savedProject();
  const row = first.collections.find((c: any) => c.name === "Map").rows[0];
  expect(row.values.name).toBe("The Drowned Coast");
  expect(row.assets).toHaveLength(1);
  expect(row.assets[0].name).toBe("blank_map_sea.jpg");
  expect(first.view.worldMapImagePath).toBe(row.assets[0].path);

  // A second map, tied to a record this time.
  await file.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Save now" }).last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu", { name: "File" })).toHaveCount(0);
  await expect(file).toBeFocused();
  await file.click();
  await page.getByRole("menuitem", { name: "Make new map" }).click();
  await page.getByRole("button", { name: "Make new map" }).click();
  await expect(page.getByTestId("map-setup")).toBeVisible();
  await expect(page.getByTestId("map-setup").getByRole("button", { name: "The Drowned Coast" })).toBeVisible();
  await useRecord(page, "Emberfall");
  await expect(page.getByTestId("map-record")).toContainText("Emberfall");
  await page.getByTestId("map-blank-parchment").click();
  await create.click();
  await expect(page.getByTestId("map-title")).toContainText("Emberfall");
  await expect.poll(() => sb.savedProject().worldMaps?.length ?? 0).toBeGreaterThan(0);

  // And back to the first one.
  await file.click();
  await page.getByRole("menuitem", { name: /Load map/ }).hover();
  await page.getByRole("menuitem", { name: "The Drowned Coast" }).click();
  await expect(page.getByTestId("map-title")).toContainText("The Drowned Coast");
});

test("typing a name after picking a record makes a new map and leaves the record alone", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await openMap(page);
  await useRecord(page, "Emberfall");
  await page.getByTestId("map-record").getByRole("button", { name: "Type a name instead" }).click();
  await page.getByRole("textbox", { name: "Map name" }).fill("Old Roads");
  await page.getByTestId("map-blank-grid").click();
  await page.getByTestId("map-setup-create").click();
  await expect(page.getByTestId("map-title")).toContainText("Old Roads");
  await expect.poll(() => sb.savedProject().view?.worldMapName).toBe("Old Roads");
  const p = sb.savedProject();
  const emberfall = p.collections.flatMap((c: any) => c.rows).find((r: any) => r.values.name === "Emberfall");
  expect(emberfall.assets ?? []).toHaveLength(0);
  expect(p.collections.find((c: any) => c.name === "Map").rows[0].assets).toHaveLength(1);
});

test("the map's name can be typed or taken from a record", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await openMap(page);
  await page.getByTestId("map-blank-grid").click();
  await page.getByRole("textbox", { name: "Map name" }).fill("Draft");
  await page.keyboard.press("Enter");
  const title = page.getByTestId("map-title");
  await expect(title).toContainText("Draft");

  await title.click();
  const pop = page.getByRole("dialog", { name: "Edit world name" });
  await expect(pop.getByTestId("map-record")).toContainText("Draft"); // the map's own record
  await pop.getByRole("button", { name: "Another record…" }).click();
  await page.getByPlaceholder("Search records…").fill("Emberfall");
  await page.keyboard.press("Enter");
  await pop.getByRole("button", { name: "Save" }).click();
  await expect(title).toContainText("Emberfall");
  await saveNow(page);
  await expect.poll(() => sb.savedProject().view?.worldMapName).toBe("Emberfall");
});
