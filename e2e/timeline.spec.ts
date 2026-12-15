import type { Page } from "@playwright/test";
import { test, expect, openApp, saveNow } from "./fixtures";

type Named = { id: string; title?: string; name?: string };

async function openTimeline(page: Page) {
  await openApp(page);
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("menuitem", { name: /Timeline/ }).click();
  await expect(page.getByText("Section 1")).toBeVisible();
}

test("timeline sections: add a document and a record from the + menu, remove a section", async ({ page, sb }) => {
  await openTimeline(page);
  const third = page.locator(".timelineSlot").nth(2);

  // + → Document… → searchable picker
  await third.hover();
  await third.getByRole("button", { name: "Add to this section" }).click();
  await page.getByRole("menuitem", { name: "Document…" }).click();
  await page.getByPlaceholder("Search documents…").fill("Ember");
  await page.keyboard.press("Enter");
  await expect(third.getByText("The Road to Emberfall")).toBeVisible();

  // + → Record… → pick Aria from the Characters filter
  await third.hover();
  await third.getByRole("button", { name: "Add to this section" }).click();
  await page.getByRole("menuitem", { name: "Record…" }).click();
  await page.locator(".wm-chip", { hasText: "Characters" }).click();
  await page.locator(".wm-option", { hasText: "Aria" }).click();
  await expect(third.locator(".tl-rec", { hasText: "Aria" })).toBeVisible();

  // The empty state of another section opens the document picker too; Esc closes it.
  await page.locator(".timelineSlot").nth(3).getByRole("button", { name: "Add or drop a document" }).click();
  await expect(page.getByPlaceholder("Search documents…")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByPlaceholder("Search documents…")).toHaveCount(0);

  // ⋯ → Remove this section (confirm): five sections become four.
  const fifth = page.locator(".timelineSlot").nth(4);
  await fifth.hover();
  await fifth.getByRole("button", { name: "Section options" }).click();
  await page.getByRole("menuitem", { name: "Remove this section" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".timelineSlot")).toHaveCount(4);

  await saveNow(page);
  await expect.poll(() => (sb.savedProject().timelineLabels ?? []).length).toBe(1);
  const p = sb.savedProject();
  const chapter = p.documents.find((d: Named) => d.title === "The Road to Emberfall");
  expect(chapter.timelinePos).toBe(2);
  const chars = p.collections.find((c: Named) => c.name === "Characters");
  expect(p.timelineLabels[0]).toEqual(expect.objectContaining({ position: 2, collectionId: chars.id }));
});

test("timeline line: pick a document, then click the line to place it", async ({ page, sb }) => {
  await openTimeline(page);
  await page.getByRole("button", { name: "Line", exact: true }).click();
  await page.getByRole("button", { name: "Add document" }).click();
  await page.getByPlaceholder("Search documents…").fill("Getting");
  await page.keyboard.press("Enter");
  const bar = page.locator(".tl-placing");
  await expect(bar).toContainText("Getting started");
  await expect(bar).toContainText("Click the line where it goes");

  const lanes = page.locator(".tl-linebar").locator("xpath=following-sibling::div[1]");
  const box = (await lanes.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 30);
  await page.mouse.click(box.x + box.width / 2, box.y + 30);
  await expect(bar).toHaveCount(0);
  await expect(page.getByText("Getting started").last()).toBeVisible();

  await saveNow(page);
  await expect.poll(() => sb.savedProject().timelineLine?.docs?.length ?? 0).toBe(1);
  const start = sb.savedProject().timelineLine.docs[0].start;
  expect(start).toBeGreaterThan(30);
  expect(start).toBeLessThan(70);
});
