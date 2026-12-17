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

  // Show menu hides the Assets column; the colour popover sets the table colour.
  await page.getByTestId("table-show").click();
  await page.getByTestId("table-show-assets").click();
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
