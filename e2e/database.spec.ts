import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("a table shows its records and a new row can be added", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  for (const id of ["ARIA", "THERON", "VESK"]) await expect(page.locator(`input[value="${id}"]`)).toBeVisible();
  await page.getByRole("button", { name: "Row", exact: true }).click();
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
