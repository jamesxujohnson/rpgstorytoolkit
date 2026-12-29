import type { Page } from "@playwright/test";
import { test, expect, openApp, editor, saveNow } from "./fixtures";

// The search box (Ctrl+K) finds words inside documents, records and condition lines, and
// opening a result goes to that exact place.
const box = (page: Page) => page.getByTestId("quick-open");
const search = async (page: Page, q: string) => {
  await page.keyboard.press("Control+k");
  await box(page).getByRole("combobox").fill(q);
};
const hits = (page: Page) => box(page).locator(".is-hit");

test("a word in a long document opens at that passage, ready to type", async ({ page, sb }) => {
  await openApp(page);
  await saveNow(page);
  const row = sb.tables.projects[0] as any;
  const doc = row.data.documents.find((d: any) => d.title === "The Road to Emberfall");
  const para = (text: string) => ({ type: "paragraph", version: 1, direction: "ltr", format: "", indent: 0, children: [{ type: "text", version: 1, text, format: 0, style: "", mode: "normal", detail: 0 }] });
  const paras = Array.from({ length: 80 }, (_, i) => (i === 60 ? "She buried the brass astrolabe under the third oak." : `Paragraph ${i} of a long road.`));
  doc.content = paras.join("\n\n");
  doc.entityLinks = [];
  doc.richContent = JSON.stringify({ root: { type: "root", version: 1, direction: "ltr", format: "", indent: 0, children: paras.map(para) } });
  row.updated_at = sb.now();
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible();

  await search(page, "ASTROLABE");
  await expect(hits(page)).toHaveCount(1);
  await expect(hits(page).locator("mark")).toHaveText("astrolabe");
  await expect(hits(page)).toContainText("The Road to Emberfall");
  await page.keyboard.press("Enter");

  await expect(page.getByTestId("find-flash")).toBeAttached();
  await expect(editor(page).getByText("brass astrolabe")).toBeInViewport();
  await page.keyboard.type(" and compass");
  await saveNow(page);
  await expect.poll(() => JSON.stringify(sb.savedProject())).toContain("the brass astrolabe and compass under");

  // Ctrl+K again starts from the same search.
  await page.keyboard.press("Control+k");
  await expect(box(page).getByRole("combobox")).toHaveValue("ASTROLABE");
  await expect(hits(page)).toHaveCount(1);
});

test("dialogue lines and record text are found too", async ({ page }) => {
  await openApp(page);
  await page.getByText("Dialogue", { exact: true }).first().click();
  const text = (await page.locator(".cv-line [contenteditable]").last().innerText()).trim();
  const words = text.split(" ").slice(0, 4).join(" ");
  // A filter that hides the line is cleared when the line is opened.
  await page.locator(".cv-search input").fill("zzz");
  await expect(page.locator(".cv-line")).toHaveCount(0);
  await search(page, words);
  await hits(page).filter({ hasText: "Dialogue" }).click();
  await expect(page.locator(".cv-line").filter({ hasText: words })).toBeInViewport();

  await page.getByText("Characters", { exact: true }).first().click();
  const role = await page.locator('[data-cell="role"]').first().innerText();
  await search(page, role.trim());
  await hits(page).filter({ hasText: "Characters" }).first().click();
  await expect(page.locator('[data-rec] [data-cell="role"]')).toContainText(role.trim());
  await expect(page.locator('[data-rec] [data-cell="role"]')).toBeInViewport();
});

test("Ctrl+Shift+F searches for the selected text, and many results fold up", async ({ page }) => {
  await openApp(page);
  await page.getByText("The Road to Emberfall").first().click();
  await editor(page).getByText("Aria").first().dblclick();
  await page.keyboard.press("Control+Shift+f");
  await expect(box(page).getByRole("combobox")).toHaveValue("Aria");
  await expect(box(page).getByTestId("qo-text-head")).toBeVisible();
  // Names first, then the text; opening something by name clears the search.
  await expect(box(page).getByRole("option").first()).toContainText("Record");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+k");
  await expect(box(page).getByRole("combobox")).toHaveValue("");
  await expect(hits(page)).toHaveCount(0);
});
