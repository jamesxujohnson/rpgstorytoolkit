import { test, expect, openApp, saveNow } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";

// File → Engine files…: which engine formats a project writes. JSON + Markdown by
// default; picking an engine ticks what suits it; the preview lists the folders.

test("web: pick an engine, save the formats with the project, download the ZIP", async ({ page, sb }) => {
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const dlg = page.getByTestId("engine-files");
  await expect(dlg).toBeVisible();
  await expect(dlg.getByTestId("ef-json").locator("input")).toBeChecked();
  await expect(dlg.getByTestId("ef-md").locator("input")).toBeChecked();
  await expect(dlg.getByTestId("ef-csv").locator("input")).not.toBeChecked();
  await expect(dlg.getByTestId("ef-save")).toBeDisabled();

  // Unreal suggests CSV; the preview shows the new folder.
  await dlg.getByTestId("ef-engine-unreal").click();
  await expect(dlg.getByTestId("ef-csv").locator("input")).toBeChecked();
  await expect(dlg.locator(".ef-tree")).toContainText("csv/");
  // Ink by hand: it warns that links become plain text.
  await dlg.getByTestId("ef-ink").click();
  await expect(dlg.getByTestId("ef-ink")).toContainText("Links become plain text");

  const download = page.waitForEvent("download");
  await dlg.getByTestId("ef-download").click();
  expect((await download).suggestedFilename()).toMatch(/-engine-files\.zip$/);

  await dlg.getByTestId("ef-save").click();
  await expect(dlg).toHaveCount(0);
  await saveNow(page);
  const saved = sb.savedProject();
  expect(saved.engineFormats).toMatchObject({ data: ["json", "csv"], dialogue: ["ink"], documents: ["md"], engine: "unreal" });

  // Still there after a reload.
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  await expect(page.getByTestId("ef-csv").locator("input")).toBeChecked();
  await expect(page.getByTestId("ef-ink").locator("input")).toBeChecked();
});

test("desktop: a vault inside a Godot project gets Godot resources in their own folder", async ({ page }) => {
  await installFakeTauri(page);
  await page.addInitScript(() => { (window as any).__fs.files["/home/me/project.godot"] = ""; });
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
  const vault = await page.evaluate(() => Object.keys((window as any).__fs.files).find((k) => k.endsWith("/.evenstory/project.json"))!.replace("/.evenstory/project.json", ""));

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const dlg = page.getByTestId("engine-files");
  await expect(dlg).toContainText("Godot project found");
  await expect(dlg.getByTestId("ef-godot").locator("input")).toBeChecked();
  await expect(dlg.locator(".ef-tree")).toContainText("godot/");
  await dlg.getByTestId("ef-save").click();
  await saveNow(page);
  await expect.poll(() => page.evaluate((v) => `${v}/godot/tables/characters.tres` in (window as any).__fs.files, vault), { timeout: 10000 }).toBe(true);
  const files = await page.evaluate(() => Object.keys((window as any).__fs.files));
  expect(files).toContain(`${vault}/godot/rpgst_table.gd`);
  expect(files).toContain(`${vault}/tables/characters.json`);
});

test("desktop: tables go into RPG Maker's own database and edits made there come back", async ({ page }) => {
  await installFakeTauri(page);
  await page.addInitScript(() => {
    const fs = (window as any).__fs.files;
    fs["/home/me/game.rmmzproject"] = "RPGMZ 1.8.0";
    const blank = (id: number) => ({ id, animationId: 0, consumable: true, damage: { critical: false, elementId: 0, formula: "0", type: 0, variance: 20 }, description: "", effects: [], hitType: 0, iconIndex: 0, itypeId: 1, name: "", note: "", occasion: 0, price: 0, repeats: 1, scope: 0, speed: 0, successRate: 100, tpGain: 0 });
    fs["/home/me/data/Items.json"] = JSON.stringify([null, { ...blank(1), name: "Potion", price: 50 }, blank(2)]);
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const dlg = page.getByTestId("engine-files");
  await expect(dlg).toContainText("RPG Maker MZ project found");
  const rm = dlg.getByTestId("ef-rmdb");
  // Suggested from the table names: Characters -> Actors, Items -> Items.
  await expect(rm.getByTestId("ef-rm-Items")).toHaveValue("Items");
  await expect(rm.getByTestId("ef-rm-Characters")).toHaveValue("Actors");
  await rm.getByTestId("ef-rm-Characters").selectOption("");
  await expect(dlg.locator(".ef-side")).toContainText("Items.json");
  await dlg.getByTestId("ef-save").click();
  await saveNow(page);

  const readItems = () => page.evaluate(() => JSON.parse((window as any).__fs.files["/home/me/data/Items.json"]));
  await expect.poll(async () => (await readItems()).length, { timeout: 10000 }).toBe(4);
  const items = await readItems();
  expect(items[1]).toMatchObject({ name: "Potion", price: 50, note: "" }); // the game's own item, untouched
  expect(items[2]).toMatchObject({ id: 2, name: "Ember Blade", note: expect.stringContaining("<rpgst:EMBER_BLADE>") });
  expect(items[3]).toMatchObject({ id: 3, name: "Traveler's Cloak" });

  // Rename it in RPG Maker, then come back to the app.
  await page.evaluate(() => {
    const fs = (window as any).__fs.files;
    const data = JSON.parse(fs["/home/me/data/Items.json"]);
    data[2].name = "Emberfall Blade";
    fs["/home/me/data/Items.json"] = JSON.stringify(data);
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByTestId("rm-report")).toContainText("Ember");
  await expect(page.getByTestId("rm-report")).toContainText("updated from RPG Maker");
  // The record took the new name, and the next save keeps the database in step.
  await saveNow(page);
  await expect.poll(() => page.evaluate(() => {
    const fs = (window as any).__fs.files;
    const key = Object.keys(fs).find((k) => k.endsWith("/.evenstory/project.json"))!;
    return JSON.stringify(JSON.parse(fs[key]).collections).includes("Emberfall Blade");
  }), { timeout: 10000 }).toBe(true);
  expect((await readItems())[2].name).toBe("Emberfall Blade");

  // The game's own Potion isn't in RPGST yet: the dialog offers to bring it in.
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const imp = page.getByTestId("engine-files").getByTestId("ef-rm-import");
  await expect(imp).toContainText("1");
  await imp.getByRole("button").click();
  await expect.poll(async () => (await readItems())[1].note, { timeout: 10000 }).toContain("<rpgst:POTION>");
  expect((await readItems())[1]).toMatchObject({ name: "Potion", price: 50 });
  await saveNow(page);
  await expect.poll(() => page.evaluate(() => {
    const fs = (window as any).__fs.files;
    const key = Object.keys(fs).find((k) => k.endsWith("/.evenstory/project.json"))!;
    return JSON.stringify(JSON.parse(fs[key]).collections).includes("POTION");
  }), { timeout: 10000 }).toBe(true);
});
