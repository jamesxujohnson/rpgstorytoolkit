import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("writing in a document is saved and still there after a reload", async ({ page, sb }) => {
  await openApp(page);
  await editor(page).click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" A sentence written by the test.");
  await saveNow(page);
  await expect.poll(() => JSON.stringify(sb.savedProject())).toContain("A sentence written by the test.");

  await page.reload();
  await expect(page.getByText("A sentence written by the test.")).toBeVisible();
});

test("a new document can link text to a record with /", async ({ page, sb }) => {
  await openApp(page);
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("We met ");
  await page.keyboard.type("/");
  await page.keyboard.type("Ari");
  await expect(page.getByText("Aria").first()).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type(" at dawn.");
  await saveNow(page);

  const doc = sb.savedProject().documents.find((d: any) => d.content === "We met Aria at dawn.");
  expect(doc, "the new document was saved with its text").toBeTruthy();
  expect(doc.entityLinks).toHaveLength(1);
  const link = doc.entityLinks[0];
  expect(doc.content.slice(link.start, link.end)).toBe("Aria");
  const aria = sb.savedProject().collections.flatMap((c: any) => c.rows).find((r: any) => r.values.id === "ARIA");
  expect(link.entityId).toBe(aria.id);
});

test("renaming a record updates the linked text in the story", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).click();
  await page.locator('input[value="Aria"]').click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Aria Vale");
  await page.keyboard.press("Enter");

  await page.getByText("The Road to Emberfall").click();
  await expect(editor(page).getByText("Aria Vale").first()).toBeVisible();
  await saveNow(page);
  const chapter = sb.savedProject().documents.find((d: any) => d.title === "The Road to Emberfall");
  expect(chapter.content).toContain("Aria Vale");
  for (const l of chapter.entityLinks) {
    expect(l.end, "link offsets stay inside the text").toBeLessThanOrEqual(chapter.content.length);
  }
});

test("the editor toolbar shows the current block and turns a line into a heading", async ({ page }) => {
  await openApp(page);
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  await editor(page).getByText("This short guide walks").click();
  await expect(toolbar.getByRole("button", { name: "Paragraph" })).toHaveAttribute("aria-pressed", "true");
  await toolbar.getByRole("button", { name: "Heading 2" }).click();
  await expect(toolbar.getByRole("button", { name: "Heading 2" })).toHaveAttribute("aria-pressed", "true");
  await expect(editor(page).locator("h2", { hasText: "This short guide walks" })).toBeVisible();
});

test("typing / before a word links it without repeating the record's other words", async ({ page, sb }) => {
  await openApp(page);
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("She drew the Ember Blade at dawn.");
  // Caret before "Blade", then "/": the search starts with "Blade"; picking "Ember Blade"
  // must swallow the "Ember" before it (it used to read "the Ember Ember Blade").
  for (let i = 0; i < " at dawn.".length + "Blade".length; i++) await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("/");
  await expect(page.locator("[data-slash-menu]").getByText("Ember Blade").first()).toBeVisible();
  await page.keyboard.press("Enter");
  await saveNow(page);

  const doc = sb.savedProject().documents.find((d: any) => d.content?.startsWith("She drew"));
  expect(doc.content).toBe("She drew the Ember Blade at dawn.");
  expect(doc.entityLinks).toHaveLength(1);
  expect(doc.content.slice(doc.entityLinks[0].start, doc.entityLinks[0].end)).toBe("Ember Blade");
});

test("the + on a closed folder opens the new document and unfolds the folder", async ({ page }) => {
  await openApp(page);
  const row = (name: string) => page.locator(".treeRow").filter({ hasText: name });
  const story = page.locator('[data-tree-id="docfolder:Story"]');

  // Folder closed, and a table on screen instead of a document.
  await story.click();
  await expect(row("The Road to Emberfall")).toHaveCount(0);
  await row("Characters").click();
  await expect(row("Characters")).toHaveClass(/is-current/);

  await story.hover();
  await story.getByRole("button", { name: "New document in this folder" }).click();

  const made = row("Untitled 3");
  await expect(made).toHaveClass(/is-current/);
  await expect(made).toHaveClass(/is-selected/);
  await expect(row("Characters")).not.toHaveClass(/is-selected/);
  await expect(row("The Road to Emberfall")).toBeVisible();
  await editor(page).click();
  await page.keyboard.type("Straight into the new page.");
  await expect(editor(page)).toHaveText("Straight into the new page.");
});

test("a new table in a closed folder opens and unfolds the folder", async ({ page }) => {
  await openApp(page);
  const world = page.locator('[data-tree-id="colfolder:World"]');
  await world.click();
  await expect(page.locator(".treeRow").filter({ hasText: "Items" })).toHaveCount(0);
  await world.hover();
  await world.getByRole("button", { name: "New table in this folder" }).click();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Quests");
  await page.keyboard.press("Enter");
  await expect(page.locator(".treeRow").filter({ hasText: "Quests" })).toHaveClass(/is-current/);
  await expect(page.locator(".treeRow").filter({ hasText: "Items" })).toBeVisible();
});
