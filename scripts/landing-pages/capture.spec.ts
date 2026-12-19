import { test, expect, openApp, saveNow } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";
const OUT = "/tmp/pages-shots";
test.use({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });

async function openEF(page: any) {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-engine-files").click();
  const dlg = page.getByTestId("engine-files");
  await expect(dlg).toBeVisible();
  return dlg;
}

for (const eng of ["unity", "unreal"]) {
  test(`web ${eng}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await openApp(page);
    const dlg = await openEF(page);
    await dlg.getByTestId(`ef-engine-${eng}`).click();
    await page.waitForTimeout(500);
    await dlg.screenshot({ path: `${OUT}/ef-${eng}.png` });
  });
}

test("web ink yarn", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openApp(page);
  const dlg = await openEF(page);
  await dlg.getByTestId("ef-ink").click();
  await dlg.getByTestId("ef-yarn").click();
  await page.waitForTimeout(500);
  await dlg.screenshot({ path: `${OUT}/ef-ink.png` });
});

test("web table and dialogue", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await openApp(page);
  await page.getByText("Characters", { exact: true }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/app-table.png` });
  await page.getByText("Dialogue", { exact: true }).first().click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/app-dialogue.png` });
});

test("desktop godot", async ({ page }) => {
  await installFakeTauri(page);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => { (window as any).__fs.files["/home/me/project.godot"] = ""; });
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
  const dlg = await openEF(page);
  await expect(dlg).toContainText("Godot project found");
  await page.waitForTimeout(500);
  await dlg.screenshot({ path: `${OUT}/ef-godot.png` });
});

test("desktop rpgmaker", async ({ page }) => {
  await installFakeTauri(page);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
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
  const dlg = await openEF(page);
  await expect(dlg).toContainText("RPG Maker MZ project found");
  await page.waitForTimeout(500);
  await dlg.screenshot({ path: `${OUT}/ef-rpgmaker.png` });
  await dlg.getByTestId("ef-rmdb").scrollIntoViewIfNeeded();
  await dlg.screenshot({ path: `${OUT}/ef-rpgmaker-2.png` });
});
