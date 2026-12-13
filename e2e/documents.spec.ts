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
