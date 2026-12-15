import { test, expect, openApp, editor, saveNow } from "./fixtures";

// Linking text to records: one record picker everywhere ("/" in documents and condition
// lines, Link / Ctrl+L on a selection), the link preview card, and lists.
const picker = (page: import("@playwright/test").Page) => page.getByTestId("record-picker");
const newDoc = async (page: import("@playwright/test").Page) => {
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
};

test("/ shows every table, Tab switches tables, and a missing record can be created", async ({ page, sb }) => {
  await openApp(page);
  await newDoc(page);
  await page.keyboard.type("The guard ");
  await page.keyboard.type("/");
  await expect(picker(page)).toBeVisible();
  for (const table of ["Characters", "Locations", "Items"]) {
    await expect(picker(page).getByRole("tab", { name: new RegExp(table) })).toBeVisible();
  }
  // Tab moves to the Characters tab: only characters are listed.
  await page.keyboard.press("Tab");
  await expect(picker(page).getByRole("tab", { name: /Characters/ })).toHaveAttribute("aria-selected", "true");
  await expect(picker(page).getByTestId("record-picker-option").filter({ hasText: "Emberfall" })).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");

  // A name nobody has yet: "Create “Mira” in …" makes the record and links it.
  await page.keyboard.type("Mira");
  await expect(picker(page).getByTestId("record-picker-create").first()).toBeVisible();
  await picker(page).getByTestId("record-picker-create").filter({ hasText: "Characters" }).click();
  await page.keyboard.type(" waved.");
  await saveNow(page);

  const p = sb.savedProject();
  const chars = p.collections.find((c: any) => c.name === "Characters");
  const mira = chars.rows.find((r: any) => r.values.name === "Mira");
  expect(mira, "the new record is in Characters").toBeTruthy();
  expect(mira.values.id).toBe("MIRA");
  const doc = p.documents.find((d: any) => d.content === "The guard Mira waved.");
  expect(doc.entityLinks).toHaveLength(1);
  expect(doc.entityLinks[0].entityId).toBe(mira.id);
});

test("select text, press Link, and the picker suggests the record; the chip keeps the words", async ({ page, sb }) => {
  await openApp(page);
  await newDoc(page);
  await page.keyboard.type("She lifted the blade high.");
  // Select "the blade".
  for (let i = 0; i < " high.".length; i++) await page.keyboard.press("ArrowLeft");
  for (let i = 0; i < "the blade".length; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.getByTestId("link-bar").click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page)).toContainText("Suggested");
  // The suggestion is first, so Enter takes it.
  await expect(picker(page).getByTestId("record-picker-option").first()).toContainText("Ember Blade");
  await page.keyboard.press("Enter");
  await expect(picker(page)).toHaveCount(0);
  await saveNow(page);

  const doc = sb.savedProject().documents.find((d: any) => d.content?.startsWith("She lifted"));
  expect(doc.content).toBe("She lifted the blade high.");
  expect(doc.entityLinks).toHaveLength(1);
  expect(doc.content.slice(doc.entityLinks[0].start, doc.entityLinks[0].end)).toBe("the blade");
});

test("clicking a link shows the record's card; Unlink turns it back into text", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("The Road to Emberfall").click();
  await editor(page).locator("[data-entity-link]").filter({ hasText: "Aria" }).first().click();
  const card = page.getByTestId("link-card");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Characters");
  await expect(card).toContainText("ARIA");
  await expect(card.getByTestId("link-card-open")).toBeVisible();
  // Esc closes it, and it stays shut while the caret is still in the link.
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(card).toHaveCount(0);
  await editor(page).locator("[data-entity-link]").filter({ hasText: "Aria" }).first().click();
  await expect(card).toBeVisible();

  const before = sb.savedProject()?.documents.find((d: any) => d.title === "The Road to Emberfall")?.entityLinks.length;
  await card.getByTestId("link-card-unlink").click();
  await expect(card).toHaveCount(0);
  await saveNow(page);
  const doc = sb.savedProject().documents.find((d: any) => d.title === "The Road to Emberfall");
  if (before != null) expect(doc.entityLinks.length).toBe(before - 1);
  expect(doc.content).toContain("Aria");
});

test("a condition line's / searches every table, not just the first records", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Dialogue", { exact: true }).first().click();
  const line = page.locator(".cv-line [contenteditable]").first();
  await line.click();
  await page.keyboard.press("End");
  await page.keyboard.type(" /cloak");
  await expect(picker(page).getByTestId("record-picker-option").first()).toContainText("Traveler");
  await page.keyboard.press("Enter");
  await saveNow(page);
  const d = sb.savedProject().datasets.find((x: any) => x.id === "dialogue");
  const items = sb.savedProject().collections.find((c: any) => c.name === "Items");
  const cloak = items.rows.find((r: any) => r.values.id === "TRAVELERS_CLOAK");
  expect(JSON.stringify(d.entries[0].result)).toContain(cloak.id);
});

test("- and 1. start bullet and numbered lists, and the toolbar shows them", async ({ page, sb }) => {
  await openApp(page);
  await newDoc(page);
  await page.keyboard.type("Packing list");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- rope");
  await page.keyboard.press("Enter");
  await page.keyboard.type("lantern");
  await expect(editor(page).locator("ul li")).toHaveCount(2);
  await expect(page.getByTestId("editor-bullets")).toHaveAttribute("aria-pressed", "true");
  // Enter on an empty item leaves the list.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("1. Wake early");
  await expect(editor(page).locator("ol li")).toHaveCount(1);
  await saveNow(page);
  const doc = sb.savedProject().documents.find((d: any) => d.content?.startsWith("Packing list"));
  expect(doc.content).toBe("Packing list\n\nrope\n\nlantern\n\nWake early");
});
