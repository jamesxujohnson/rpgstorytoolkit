import { test, expect, openApp, saveNow } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";
import type { Page } from "@playwright/test";

// File → Import files…: notes become documents, spreadsheets become tables.
const openImport = async (page: Page) => {
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("menu-import-files").click();
};
const file = (name: string, text: string) => ({ name, mimeType: "application/octet-stream", buffer: Buffer.from(text) });
const dialog = (page: Page) => page.getByRole("dialog", { name: "Import files" });

test("notes and a spreadsheet become documents and a table, linked, and Undo takes them out", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await openImport(page);
  await page.getByTestId("imp-input").setInputFiles([
    file("Bog notes.md", "# The bog\n\n[[Bog Witch]] waits by the **water**.\n\n- moss\n- bones"),
    file("Monsters.csv", 'Monster,HP,Notes\nBog Witch,12,"slow, but clever"\nBat,3,\n'),
    file("map.pdf", "x"),
  ]);
  await expect(dialog(page).getByTestId("imp-table")).toContainText("Records added: 2");
  await expect(dialog(page).getByTestId("imp-skipped")).toContainText("map.pdf");
  await page.getByTestId("imp-go").click();
  await expect(page.locator(".se-content, [contenteditable=true]").first()).toContainText("waits by the water");
  await saveNow(page);

  let p = sb.savedProject();
  const table = p.collections.find((c: any) => c.name === "Monsters");
  expect(table.rows.map((r: any) => [r.values.id, r.values.name, r.values.hp, r.values.notes])).toEqual([["BOG_WITCH", "Bog Witch", 12, "slow, but clever"], ["BAT", "Bat", 3, ""]]);
  const doc = p.documents.find((d: any) => d.title === "Bog notes");
  expect(doc.entityLinks).toHaveLength(1);
  expect(doc.entityLinks[0].entityId).toBe(table.rows[0].id);
  expect(doc.content.slice(doc.entityLinks[0].start, doc.entityLinks[0].end)).toBe("Bog Witch");

  await page.getByTestId("toast-action").click();
  await saveNow(page);
  p = sb.savedProject();
  expect(p.collections.some((c: any) => c.name === "Monsters")).toBe(false);
  expect(p.documents.some((d: any) => d.title === "Bog notes")).toBe(false);
});

test("a file with an existing table's name updates it by ID, or goes into a new one", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await saveNow(page);
  const before = sb.savedProject().collections.find((c: any) => c.name === "Characters");
  await openImport(page);
  await page.getByTestId("imp-input").setInputFiles([file("characters.csv", "id;name;role;Age\nARIA;;Captain;31\nKESTREL;Kestrel;Scout;19")]);
  const target = page.getByTestId("imp-target");
  await expect(target).toContainText("Add to Characters");
  await expect(page.getByTestId("imp-table")).toContainText("Updated: 1");
  await target.click();
  await page.getByRole("menuitemradio", { name: "New table" }).click();
  await expect(page.getByTestId("imp-table")).toContainText("Records added: 2");
  await target.click();
  await page.getByRole("menuitemradio", { name: "Add to Characters" }).click();
  await page.getByTestId("imp-go").click();
  await saveNow(page);

  const after = sb.savedProject().collections.find((c: any) => c.name === "Characters");
  const row = (id: string) => after.rows.find((r: any) => r.values.id === id).values;
  expect(after.rows).toHaveLength(before.rows.length + 1);
  expect(row("ARIA")).toMatchObject({ name: before.rows.find((r: any) => r.values.id === "ARIA").values.name, role: "Captain", age: 31 });
  expect(row("KESTREL")).toMatchObject({ role: "Scout", age: 19 });
});

const dragFiles = (page: Page, type: string, selector: string, files: { name: string; type: string; text: string }[]) =>
  page.evaluate(({ type, selector, files }) => {
    const data = new DataTransfer();
    for (const f of files) data.items.add(new File([f.text], f.name, { type: f.type }));
    document.querySelector(selector)!.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data }));
  }, { type, selector, files });

test("files dropped on the window open the import, also over the text, and pictures don't", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  const note = [{ name: "Harbour.txt", type: "text/plain", text: "Salt and rope." }];
  await dragFiles(page, "dragover", "[contenteditable=true]", [{ name: "a.png", type: "image/png", text: "x" }]);
  await expect(page.getByTestId("imp-over")).toHaveCount(0);
  await dragFiles(page, "dragover", "[contenteditable=true]", note);
  await expect(page.getByTestId("imp-over")).toBeVisible();
  await dragFiles(page, "drop", "[contenteditable=true]", note);
  await expect(page.getByTestId("imp-over")).toHaveCount(0);
  await expect(dialog(page)).toContainText("Harbour");
  await page.getByTestId("imp-go").click();
  await saveNow(page);
  expect(sb.savedProject().documents.at(-1)).toMatchObject({ title: "Harbour", content: "Salt and rope." });
});

test("a guest can import as many documents as the free plan holds", async ({ page, sb }) => {
  await openApp(page);
  await openImport(page);
  await page.getByTestId("imp-input").setInputFiles(["One", "Two", "Three", "Four", "Five"].map((n) => file(`${n}.md`, `Page ${n}`)));
  await expect(page.getByTestId("imp-limit")).toContainText("3 of these 5");
  await expect(dialog(page).getByRole("checkbox", { checked: true })).toHaveCount(3);
  await dialog(page).getByRole("checkbox", { name: "Four" }).click();
  await expect(page.getByText("Create a free account").first()).toBeVisible();
  await page.getByRole("button", { name: "Not now" }).click();
  await page.getByTestId("imp-go").click();
  await saveNow(page);
  expect(sb.savedProject().documents.filter((d: any) => /^(One|Two|Three|Four|Five)$/.test(d.title))).toHaveLength(3);
});

test("desktop: imported files land in the project folder and change nothing already there", async ({ page }) => {
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
  // The game's own files: everything the app writes for the engine (not its .evenstory folder).
  const gameFiles = () => page.evaluate(() => Object.fromEntries(Object.entries((window as any).__fs.files as Record<string, string>).filter(([k]) => /\/(documents|tables|conditions)\//.test(k))));
  await page.keyboard.press("Control+s");
  await expect.poll(async () => Object.keys(await gameFiles()).length, { timeout: 10000 }).toBeGreaterThan(4);
  const before = await gameFiles();

  await openImport(page);
  await page.getByTestId("imp-input").setInputFiles([file("Harbour.md", "# Harbour\n\nSalt and rope."), file("Boats.csv", "Name,Crew\nThe Gull,4")]);
  await page.getByTestId("imp-go").click();
  await page.keyboard.press("Control+s");
  await expect.poll(async () => Object.keys(await gameFiles()).filter((k) => !(k in before)).map((k) => k.replace(/^.*\/(documents|tables)\//, "$1/")).sort(), { timeout: 10000 })
    .toEqual(["documents/harbour.md", "tables/boats.json"]);
  const after = await gameFiles();
  for (const [path, text] of Object.entries(before)) expect(after[path]).toBe(text);
});
