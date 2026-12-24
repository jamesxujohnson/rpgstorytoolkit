import type { Page } from "@playwright/test";
import type { FakeSupabase } from "./fakeSupabase";
import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("a table shows its records and a new row can be added", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  for (const id of ["ARIA", "THERON", "VESK"]) await expect(page.locator(`input[value="${id}"]`)).toBeVisible();
  await page.getByTestId("table-add-row").click();
  await saveNow(page);
  const chars = sb.savedProject().collections.find((c: any) => c.name === "Characters");
  expect(chars.rows).toHaveLength(4);
});

test("a record opens as a page and its description is saved", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  await page.locator('input[value="THERON"]').click({ button: "right" });
  await page.getByText("Edit as a page").click();
  await expect(page.getByText("PROPERTIES", { exact: false }).first()).toBeVisible();

  await editor(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" He owes Vesk a debt.");
  await saveNow(page);
  const theron = sb.savedProject().collections.flatMap((c: any) => c.rows).find((r: any) => r.values.id === "THERON");
  expect(theron.values.description).toContain("He owes Vesk a debt.");
});

test("the Dialogue condition opens", async ({ page }) => {
  await openApp(page);
  await page.getByText("Dialogue", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Script" })).toBeVisible();
});

test("the table toolbar finds, sorts, hides columns and sets the colour", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const ids = () => page.locator("tbody tr").evaluateAll((trs) =>
    trs.map((tr) => (tr.querySelector('input[value]') as HTMLInputElement | null)?.value).filter(Boolean));

  // Find: narrows the rows, shows "n of m", and says so when nothing matches.
  const find = page.getByTestId("table-find");
  await find.fill("theron");
  await expect(page.getByTestId("table-find-count")).toHaveText("1 of 3");
  expect(await ids()).toEqual(["THERON"]);
  await find.fill("nobody-here");
  await expect(page.getByTestId("table-no-match")).toBeVisible();
  await find.press("Escape");
  await expect(find).toHaveValue("");
  expect(await ids()).toHaveLength(3);

  // Sort from the column menu (view only), then clear it with the arrow.
  const idHeader = page.locator("th", { hasText: "ID" }).first();
  await idHeader.hover();
  await idHeader.getByTestId("column-menu").click();
  await page.getByRole("menuitemradio", { name: /Z → A/ }).click();
  expect(await ids()).toEqual(["VESK", "THERON", "ARIA"]);
  await page.getByTestId("column-sorted").click();
  await expect(page.getByTestId("column-sorted")).toHaveCount(0);

  // Columns menu hides the Assets column; the colour popover sets the table colour.
  await page.getByTestId("table-columns").click();
  await page.getByTestId("table-column-assets").click();
  await page.keyboard.press("Escape");
  await expect(page.locator("th", { hasText: /^Assets$/ })).toHaveCount(0);
  await page.getByTestId("table-color").click();
  await page.locator('[data-testid="table-color-swatch"][aria-label="#46a758"]').click();

  await saveNow(page);
  type SavedTable = { name: string; assetsEnabled?: boolean; color: string; rows: { values: { id: string } }[] };
  const tables = sb.savedProject().collections as SavedTable[];
  const chars = tables.find((c) => c.name === "Characters")!;
  expect(chars.assetsEnabled).toBe(false);
  expect(chars.color).toBe("#46a758");
  // Sorting is view only: the saved order is untouched.
  expect(chars.rows.map((r) => r.values.id)).toEqual(["ARIA", "THERON", "VESK"]);
});

test("cells are typed into and moved between from the keyboard, and Open shows the record's page", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const cell = (row: number, col: string) => page.locator("tr[data-rowkey]").nth(row).locator(`[data-cell="${col}"]`);
  const nameIn = (row: number) => cell(row, "name").locator("input");
  const roleCol = await page.locator("tr[data-rowkey]").first().locator("[data-cell]").nth(2).getAttribute("data-cell");

  // Type a name, Enter goes to the row below, arrows and Shift+Enter move too.
  await nameIn(0).fill("Aria Vale");
  await nameIn(0).press("Enter");
  await expect(nameIn(1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(nameIn(2)).toBeFocused();
  await page.keyboard.press("Shift+Enter");
  await expect(nameIn(1)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(nameIn(1)).not.toBeFocused();

  // Short text cells (which can hold links) move the same way.
  await cell(0, roleCol!).click();
  await expect(cell(0, roleCol!).locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(" of dawn");
  await page.keyboard.press("Enter");
  await expect(cell(1, roleCol!).locator('[contenteditable="true"]')).toBeFocused();
  await page.keyboard.type("!");

  await saveNow(page);
  const rows = sb.savedProject().collections.find((c: any) => c.name === "Characters").rows;
  expect(rows).toHaveLength(3);
  expect(rows[0].values.name).toBe("Aria Vale");
  expect(rows[0].values[roleCol!]).toBe("Protagonist of dawn");
  expect(rows[1].values[roleCol!]).toBe("Ranger!");

  // Ctrl+Enter opens the record from a cell; Open on a hovered row does it with the mouse.
  await cell(1, roleCol!).click();
  await page.keyboard.press("Control+Enter");
  await expect(page.getByTestId("pane-bar-0")).toContainText("Theron");
  await page.getByTestId("pane-bar-0").locator("button").first().click();
  await page.locator("tr[data-rowkey]").nth(2).hover();
  await page.locator("tr[data-rowkey]").nth(2).getByTestId("row-open").click();
  await expect(page.getByTestId("pane-bar-0")).toContainText("Vesk");
  // Properties move with Enter as well.
  await page.locator('.tc-props [data-cell="id"] input').click();
  await page.keyboard.press("Enter");
  await expect(page.locator(`.tc-props [data-cell="${roleCol}"] [contenteditable="true"]`)).toBeFocused();
});

test("pointing at a row or typing in its name doesn't change the table's width", async ({ page }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const rows = page.locator("tr[data-rowkey]");
  const widths = () => page.locator(".tc-table thead th").evaluateAll((ths) => ths.map((th) => th.getBoundingClientRect().width));
  await page.mouse.move(5, 5);
  await expect(rows).toHaveCount(3);
  const rest = await widths();

  for (let i = 0; i < 3; i++) {
    await rows.nth(i).hover();
    await expect(rows.nth(i).getByTestId("row-open")).toHaveCSS("opacity", "1");
    expect(await widths()).toEqual(rest);
  }
  // The name stops short of the Open button, and gets the whole cell back while you type in it.
  const name = rows.nth(2).locator('[data-cell="name"] input');
  const box = async () => (await name.boundingBox())!.width;
  const hovered = await box();
  await expect(name).toHaveCSS("padding-right", "72px");
  // Only Safari's engine (the Mac app) adds that padding to the column's width, so Chromium can't show the
  // table growing: check that the margin cancels the padding out (72 - 65 = the usual 7).
  await expect(name).toHaveCSS("margin-right", "-65px");
  await name.click();
  await expect(name).toHaveCSS("padding-right", "7px");
  await expect(name).toHaveCSS("margin-right", "0px");
  expect(await box()).toBe(hovered);
  expect(await widths()).toEqual(rest);
});

// What Google Sheets / Excel put on the clipboard: tabs and newlines, plus an HTML table.
async function pasteCells(page: Page, text: string) {
  await page.evaluate((plain) => {
    const data = new DataTransfer();
    data.setData("text/plain", plain);
    data.setData("text/html", "<table><tr><td></td></tr></table>");
    (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}
const savedTable = (sb: FakeSupabase, name: string) => sb.savedProject().collections.find((c: any) => c.name === name);

test("rows pasted from a spreadsheet make records and columns, and Undo takes them back", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const rows = page.locator("tr[data-rowkey]");
  await expect(rows).toHaveCount(3);
  await saveNow(page);
  const before = savedTable(sb, "Characters");

  // No cell focused, first row names the columns: Theron is updated, two are new.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await pasteCells(page, 'ID\tName\tHealth\tNotes\nTHERON\tTheron the Grey\t90\t\n\tBog Witch\t1,200\t"Likes\ntea"\n\tMira\t30\tHums.\n');
  await expect(rows).toHaveCount(5);
  await expect(page.getByTestId("sync-toast")).toContainText("Records added: 2 · Updated: 1");
  await expect(page.getByTestId("sync-toast")).toContainText("New columns: Health, Notes.");
  await saveNow(page);
  let table = savedTable(sb, "Characters");
  expect(table.schema.slice(-2)).toEqual([{ id: "health", label: "Health", type: "number" }, { id: "notes", label: "Notes", type: "text" }]);
  expect(table.rows.slice(3).map((r: any) => [r.values.id, r.values.name, r.values.health, r.values.notes])).toEqual([
    ["BOG_WITCH", "Bog Witch", 1200, "Likes\ntea"], ["MIRA", "Mira", 30, "Hums."],
  ]);
  expect(table.rows[1].values).toMatchObject({ id: "THERON", name: "Theron the Grey", health: 90 });
  // Theron's new name reaches the text that links him.
  expect(sb.savedProject().documents.some((d: any) => d.content.includes("Theron the Grey"))).toBe(true);

  await page.getByTestId("toast-action").click();
  await expect(rows).toHaveCount(3);
  await saveNow(page);
  table = savedTable(sb, "Characters");
  expect(table.schema).toEqual(before.schema);
  expect(table.rows.map((r: any) => r.values)).toEqual(before.rows.map((r: any) => r.values));
});

test("cells pasted into a cell fill in from there; ordinary text still pastes as text", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const nameIn = (row: number) => page.locator("tr[data-rowkey]").nth(row).locator('[data-cell="name"] input');
  await nameIn(2).click();
  await pasteCells(page, "Vesk Two\tSmith\nNew One\tBaker");
  await expect(page.locator("tr[data-rowkey]")).toHaveCount(4);
  await expect(nameIn(2)).toHaveValue("Vesk Two");
  await expect(nameIn(3)).toHaveValue("New One");
  await saveNow(page);
  const saved = savedTable(sb, "Characters").rows;
  const role = Object.keys(saved[0].values).find((k) => /role/i.test(k))!;
  expect(saved.slice(2).map((r: any) => [r.values.id, r.values[role]])).toEqual([["VESK", "Smith"], ["NEW_ONE", "Baker"]]);

  // One value is just text: the browser pastes it into the box as always.
  const handled = await nameIn(0).evaluate((el: HTMLInputElement) => {
    el.focus();
    const data = new DataTransfer();
    data.setData("text/plain", "Lady Aria");
    return !el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  expect(handled).toBe(false);
});

test("a new record is ready to name, takes its ID from the name, and Enter adds the next", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  const rows = page.locator("tr[data-rowkey]");
  await page.getByTestId("table-add-row").click();
  await expect(rows.nth(3).locator('[data-cell="name"] input')).toBeFocused();
  await expect(rows.nth(3).locator('[data-cell="id"] input')).toHaveValue("CHARACTERS_4");
  await page.keyboard.type("Old Tobin");
  await page.keyboard.press("Enter");
  await expect(rows.nth(4).locator('[data-cell="name"] input')).toBeFocused();
  await expect(rows.nth(3).locator('[data-cell="id"] input')).toHaveValue("OLD_TOBIN");
  await page.keyboard.type("Wren");
  await page.keyboard.press("Escape");
  await expect(rows.nth(4).locator('[data-cell="id"] input')).toHaveValue("WREN");

  // An ID typed by hand stays, and renaming a record later never touches its ID.
  await page.getByTestId("table-add-row").click();
  await rows.nth(5).locator('[data-cell="id"] input').fill("BOSS_1");
  await rows.nth(5).locator('[data-cell="name"] input').fill("The Tide");
  await rows.nth(3).locator('[data-cell="name"] input').fill("Tobin");
  await page.keyboard.press("Escape");
  await saveNow(page);
  expect(savedTable(sb, "Characters").rows.slice(3).map((r: any) => [r.values.id, r.values.name])).toEqual([
    ["OLD_TOBIN", "Tobin"], ["WREN", "Wren"], ["BOSS_1", "The Tide"],
  ]);
});
