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
