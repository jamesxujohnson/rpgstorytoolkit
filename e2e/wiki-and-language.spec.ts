import { test, expect, openApp, editor, saveNow } from "./fixtures";

test("publishing a wiki shows the project to visitors, without redacted text", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);

  // A page with a secret in it.
  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("The king is secretly a dragon");
  // Select the last word in one keystroke, check the browser has it, then redact. Under
  // load a brand-new page sometimes drops its selection a moment after it is made (a
  // known glitch, also on main, noted in focus.md), so the select + redact step retries.
  await saveNow(page);
  await expect(async () => {
    await editor(page).click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Control+Shift+ArrowLeft");
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString()), { timeout: 2000 }).toBe("dragon");
    await page.keyboard.press("Control+Shift+X"); // Redact
    await expect(editor(page).locator("mark")).toHaveText("dragon", { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await saveNow(page);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(() => sb.tables.public_wikis[0]?.published).toBe(true);
  const slug = sb.tables.public_wikis[0].slug;
  const snapshot = JSON.stringify(sb.tables.public_wikis[0].snapshot);
  expect(snapshot, "the page itself was published").toContain("The king is secretly");
  expect(snapshot, "but not the redacted word").not.toContain("dragon");

  await page.goto(`/${slug}`);
  await expect(page.getByRole("heading", { name: "My Game" }).first()).toBeVisible();
  await expect(page.getByText("The Road to Emberfall").first()).toBeVisible();
  await page.getByRole("link", { name: "Characters" }).first().click();
  await expect(page.getByText("Theron").first()).toBeVisible();
});

test("switching the app to Arabic turns it right-to-left", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Language/ }).hover();
  await page.getByText("العربية", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("button", { name: "File", exact: true })).toHaveCount(0); // labels translated
});

test("pages ticked for the wiki get Redact and Spoiler before the first publish", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);

  await page.getByTitle(/new document/i).first().click();
  await editor(page).click();
  await page.keyboard.type("A twist");
  const redact = page.getByRole("button", { name: "Redact", exact: true });
  await expect(redact, "no wiki planned yet, so no wiki buttons").toHaveCount(0);

  // Open the publish dialog (every page is ticked by default) and close it without publishing.
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await expect(redact).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Spoiler", exact: true })).toHaveCount(1);
  expect(sb.tables.public_wikis?.[0]?.published ?? false, "nothing went live").toBe(false);
});

test("hiding a column in the table and hiding it on the wiki are separate, and both survive a reload", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(() => sb.tables.public_wikis[0]?.published).toBe(true);
  await page.keyboard.press("Escape");

  const openTable = () => page.getByText("Characters", { exact: true }).first().click();
  const head = (name: string) => page.locator("th", { hasText: new RegExp(`^${name}`) });
  type Snap = { collections: { name: string; descriptionEnabled: boolean; rows: { values: Record<string, string> }[] }[] };
  const wikiTable = () => (sb.tables.public_wikis[0].snapshot as Snap).collections.find((c) => c.name === "Characters")!;
  await openTable();

  // Role: redacted on the wiki with the globe; still in the table.
  await head("Role").hover();
  await head("Role").getByTestId("wiki-visibility").click();
  await page.getByRole("menuitemradio", { name: /^Redacted/ }).click();
  await expect(head("Role").getByTestId("wiki-visibility")).toContainText("Redacted");

  // Description: hidden in the table only, and the menu says the wiki still shows it.
  await head("Description").hover();
  await head("Description").getByTestId("column-menu").click();
  await page.getByTestId("column-hide").click();
  await expect(head("Description")).toHaveCount(0);
  await page.getByTestId("table-columns").click();
  await expect(page.getByTestId("table-column-description")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("table-column-description")).toContainText("On the wiki: Shown");
  await page.keyboard.press("Escape");
  await saveNow(page);
  await expect.poll(() => wikiTable().rows[0].values.role).toMatch(/^█+$/);
  expect(wikiTable().rows[0].values.description).not.toBe("");

  // After a reload and another save the wiki setting is still there (it used to be lost).
  await page.reload();
  await openTable();
  await expect(head("Role").getByTestId("wiki-visibility")).toContainText("Redacted");
  await expect(head("Description")).toHaveCount(0);
  await page.getByTestId("table-add-row").click();
  await saveNow(page);
  await expect.poll(() => wikiTable().rows.length).toBe(4);
  expect(wikiTable().rows[0].values.role).toMatch(/^█+$/);

  // The other way round: back in the table, off the wiki.
  await page.getByTestId("table-columns").click();
  await page.getByTestId("table-columns-all").click();
  await page.keyboard.press("Escape");
  await head("Description").hover();
  await head("Description").getByTestId("wiki-visibility").click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(2);
  await page.getByRole("menuitemradio", { name: /^Hidden/ }).click();
  await saveNow(page);
  await expect.poll(() => wikiTable().rows[0].values.description).toBe("");
  await expect(head("Description")).toBeVisible();
});

test("on a phone the wiki pill leaves room for the rest of the top bar", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(() => sb.tables.public_wikis[0]?.published).toBe(true);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.reload();
  const pill = page.getByTestId("wiki-status-pill");
  await expect(pill).toBeVisible();
  const [a, b] = [(await pill.boundingBox())!, (await page.locator(".aim-trigger").boundingBox())!];
  expect(a.x + a.width, "pill ends before the AI button").toBeLessThanOrEqual(b.x);
  expect(b.x + b.width).toBeLessThanOrEqual(390);
});
