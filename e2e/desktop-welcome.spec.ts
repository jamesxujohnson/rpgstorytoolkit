import { test, expect } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";

// The desktop app (Tauri) with a fake backend: `__TAURI_INTERNALS__.invoke` answers the
// app's file commands from an in-memory disk, and the folder picker always picks /home/me.
// Checks that a new desktop project gets the welcome and that the example's files are
// swapped for the visitor's own world in the project folder.
test("desktop: a new project starts with the welcome and becomes the visitor's world", async ({ page }) => {
  await installFakeTauri(page);
  await page.addInitScript(() => {
    localStorage.removeItem("evenstory_persona_asked");
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await expect(page.getByTestId("welcome-flow")).toBeVisible({ timeout: 20000 });
  await page.getByTestId("welcome-kind-strategy").click();
  await page.getByTestId("welcome-world").fill("Ashenreach");
  await page.getByTestId("welcome-premise").fill("A drowned kingdom wakes.");
  await page.getByTestId("welcome-next").click();
  await page.getByTestId("welcome-character").fill("Mara Vell");
  await page.getByTestId("welcome-place").fill("Saltmere");
  await page.getByTestId("welcome-create").click();
  await expect(page.getByTestId("first-steps")).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => "/home/me/Ashenreach/tables/units.json" in (window as any).__fs.files), { timeout: 10000 }).toBe(true);
  const after = await page.evaluate(() => ({ files: Object.keys((window as any).__fs.files).sort(), trash: (window as any).__fs.trash }));
  expect(after.files).toEqual(expect.arrayContaining([
    "/home/me/Ashenreach/documents/act_1.md",
    "/home/me/Ashenreach/tables/units.json",
    "/home/me/Ashenreach/conditions/dialogue.json",
  ]));
  // The example's Getting started / Emberfall / tables went to the Trash, nothing else did.
  expect(after.files.filter((f: string) => /getting_started|emberfall|items/.test(f))).toEqual([]);
  expect(after.trash).toHaveLength(5);
  await expect(page.getByTestId("first-steps")).not.toContainText(/account/i);
  await expect(page.getByTestId("first-steps")).toContainText("of 5");
  const proj = await page.evaluate(() => JSON.parse((window as any).__fs.files["/home/me/Ashenreach/.evenstory/project.json"] || "null"));
  expect(proj?.name).toBe("Ashenreach");
  expect(proj?.collections.map((c: any) => c.name)).toEqual(["Characters", "Locations", "Factions", "Units"]);
});
