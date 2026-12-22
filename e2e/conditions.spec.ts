import type { Page } from "@playwright/test";
import { test, expect, openApp, saveNow } from "./fixtures";
import type { FakeSupabase } from "./fakeSupabase";

type Entry = { result: { value: string }; subjectEntityId?: string; fields: Record<string, number> };
type Cond = { id: string; entries: Entry[]; fieldDefs: unknown[] };

// The conditions editor (Dialogue is one): Script view lines, keyboard flow, Grid view, fields.
const dialogue = (sb: FakeSupabase): Cond => sb.savedProject().datasets.find((d: Cond) => d.id === "dialogue");
const line = (page: Page, text: string) =>
  page.locator(".cv-line").filter({ hasText: text }).locator('[contenteditable="true"]');

test.beforeEach(async ({ page }) => {
  await openApp(page);
  await page.getByText("Dialogue", { exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Script" })).toBeVisible();
});

test("Enter in a line starts the next one under the same speaker", async ({ page, sb }) => {
  const first = await page.locator(".cv-line [contenteditable]").first().innerText();
  await line(page, first).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Keep your voice down.");
  // An empty line removed again with Backspace.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Backspace");
  await saveNow(page);

  const d = dialogue(sb);
  expect(d.entries).toHaveLength(3);
  const [a, added, b] = d.entries;
  expect(added.result.value).toBe("Keep your voice down.");
  expect(added.subjectEntityId).toBe(a.subjectEntityId);
  expect(added.fields).toEqual(a.fields);
  expect(b.result.value).not.toBe("");
});

test("New block takes the next number, and the grid edits a field", async ({ page, sb }) => {
  await page.getByRole("button", { name: "New block" }).first().click();
  await page.keyboard.type("A new interaction.");
  await page.locator(".cv-block-editor-foot").getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Grid" }).click();
  await expect(page.locator("table.cv-grid tbody tr")).toHaveCount(3);
  const firstStage = page.locator("table.cv-grid tbody tr").first().getByLabel("Stage");
  await firstStage.fill("4");
  await saveNow(page);

  const d = dialogue(sb);
  expect(d.entries).toHaveLength(3);
  expect(d.entries[0].fields.STAGE).toBe(4);
  expect(d.entries[2].result.value).toBe("A new interaction.");
  expect(d.entries[2].fields.INTERACTION).toBe(d.entries[1].fields.INTERACTION + 1);
});

test("search filters lines, and fields are edited in their popover", async ({ page, sb }) => {
  await expect(page.locator(".cv-line")).toHaveCount(2);
  await page.getByPlaceholder("Search lines…").fill("zzz-nothing");
  await expect(page.getByText("No lines match.")).toBeVisible();
  await page.getByPlaceholder("Search lines…").fill("");
  await expect(page.locator(".cv-line")).toHaveCount(2);

  await page.getByRole("button", { name: /^Fields/ }).click();
  await page.getByRole("button", { name: "Add field" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "JSON" }).click();
  await expect(page.locator(".cv-drawer pre")).toContainText('"fields"');
  await saveNow(page);
  expect(dialogue(sb).fieldDefs).toHaveLength(3);
});

test("the speaker filter and Group by are menus", async ({ page }) => {
  await openApp(page);
  await page.getByText("Dialogue", { exact: true }).click();
  await expect(page.getByText("We should reach the gate").first()).toBeVisible();
  await page.getByTestId("cond-speaker-filter").click();
  await page.getByRole("menuitemradio", { name: "Theron" }).click();
  await expect(page.getByTestId("cond-speaker-filter")).toContainText("Theron");
  await expect(page.getByText("We should reach the gate")).toHaveCount(0);
  // Keyboard: open, up to "All speakers", Enter.
  await page.getByTestId("cond-speaker-filter").press("Enter");
  await expect(page.getByRole("menuitemradio", { name: "Theron" })).toBeFocused();
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByText("We should reach the gate").first()).toBeVisible();
  await page.getByTestId("cond-group-by").click();
  await page.getByRole("menuitemradio").first().click();
  await expect(page.getByTestId("cond-group-by")).toHaveAttribute("aria-label", /: No/);
});
