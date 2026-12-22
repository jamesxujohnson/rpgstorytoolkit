import { test, expect, openApp, saveNow } from "./fixtures";

// Open beside: one pane by default; a second pane opens next to it on demand.
const pane = (page: any, i: number) => page.getByTestId("pane-" + i);

test("open a second document beside the first, edit both, then close it", async ({ page, sb }) => {
  await openApp(page);
  await page.getByText("The Road to Emberfall").first().click();
  await expect(pane(page, 1)).toHaveCount(0);

  // Right-click → Open beside
  await page.getByText("Getting started").first().click({ button: "right" });
  await page.getByTestId("ctx-open-beside").click();
  await expect(pane(page, 1)).toBeVisible();
  await expect(pane(page, 0).getByTestId("pane-bar-0")).toContainText("The Road to Emberfall");
  await expect(pane(page, 1).getByTestId("pane-bar-1")).toContainText("Getting started");

  // Type in the second pane: it becomes the focused pane and saves its own document.
  const ed2 = pane(page, 1).locator('[contenteditable="true"]').first();
  await ed2.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Written beside.");
  await expect(pane(page, 1)).toHaveClass(/is-focus/);
  await saveNow(page);
  await expect.poll(() => sb.savedProject().documents.find((d: any) => d.title === "Getting started")?.content ?? "").toContain("Written beside.");
  const chapter = sb.savedProject().documents.find((d: any) => d.title === "The Road to Emberfall");
  expect(chapter.content).not.toContain("Written beside.");

  // Close the pane: back to one.
  await page.getByTestId("pane-close-0").click();
  await expect(pane(page, 1)).toHaveCount(0);
  await expect(page.getByTestId("pane-bar-0")).toContainText("Getting started");
});

test("Alt+click a link chip opens its record beside the text; Alt+click a table too", async ({ page }) => {
  await openApp(page);
  await page.getByText("The Road to Emberfall").first().click();
  const chip = pane(page, 0).locator("[data-entity-link]").first();
  const chipText = (await chip.textContent())?.trim() ?? "";
  await chip.click({ modifiers: ["Alt"] });
  await expect(pane(page, 1)).toBeVisible();
  await expect(pane(page, 1)).toHaveAttribute("data-pane-kind", "page2");
  await expect(pane(page, 1).getByText("Properties", { exact: false }).first()).toBeVisible();
  await expect(page.locator(".linkPopover"), "Alt+click doesn't open the link editor").toHaveCount(0);
  expect(chipText.length).toBeGreaterThan(0);

  // Alt+click a table in the sidebar: it replaces the record beside the chapter.
  await page.getByText("Characters", { exact: true }).first().click({ modifiers: ["Alt"] });
  await expect(pane(page, 1)).toHaveAttribute("data-pane-kind", "data");
  await expect(pane(page, 0).getByTestId("pane-bar-0")).toContainText("The Road to Emberfall");

  // Swap sides, then close with the keyboard shortcut.
  await page.getByTestId("pane-swap-1").click();
  await expect(pane(page, 0)).toHaveAttribute("data-pane-kind", "data");
  await page.keyboard.press("Control+Backslash");
  await expect(pane(page, 1)).toHaveCount(0);
});

test("the World map opens beside a document from the Tools menu (web)", async ({ page, sb }) => {
  await sb.signInAsPro();
  await openApp(page);
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByTestId("tools-beside-worldmap").click();
  await expect(pane(page, 1)).toHaveAttribute("data-pane-kind", "tool");
  await page.getByTestId("pane-close-1").click();
  await expect(pane(page, 1)).toHaveCount(0);
});

test("sidebar picks go to the focused pane, and the sidebar marks only what it shows", async ({ page }) => {
  await openApp(page);
  await page.getByText("The Road to Emberfall").first().click();
  await page.getByText("Characters", { exact: true }).first().click({ modifiers: ["Alt"] });
  await expect(pane(page, 1)).toHaveAttribute("data-pane-kind", "data");

  // Focus the table pane, then pick a document: it replaces the table, and the
  // chapter stays where it was.
  await pane(page, 1).getByTestId("pane-bar-1").click();
  await expect(pane(page, 1)).toHaveClass(/is-focus/);
  await page.locator(".treeRow", { hasText: "Getting started" }).first().click();
  await expect(pane(page, 1).getByTestId("pane-bar-1")).toContainText("Getting started");
  await expect(pane(page, 1)).toHaveClass(/is-focus/);
  await expect(pane(page, 0).getByTestId("pane-bar-0")).toContainText("The Road to Emberfall");
  await expect(page.locator(".treeRow.is-current")).toHaveCount(1);
  await expect(page.locator(".treeRow.is-current")).toContainText("Getting started");

  // Focus the chapter pane and pick a table: the chapter's pane shows the table.
  await pane(page, 0).getByTestId("pane-bar-0").click();
  await expect(page.locator(".treeRow.is-current")).toContainText("The Road to Emberfall");
  await page.locator(".treeRow", { hasText: "Characters" }).first().click();
  await expect(pane(page, 0)).toHaveAttribute("data-pane-kind", "data");
  await expect(pane(page, 1).getByTestId("pane-bar-1")).toContainText("Getting started");
  await expect(page.locator(".treeRow.is-current")).toHaveCount(1);
  await expect(page.locator(".treeRow.is-current")).toContainText("Characters");
});

// View → Open beside…, for every kind of thing in the main pane and beside it.
const pickBeside = async (page: any, query: string, option: string) => {
  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByTestId("view-open-beside").click();
  await page.getByTestId("quick-open").getByRole("combobox").fill(query);
  await page.getByTestId("quick-open").getByRole("option").filter({ hasText: option }).first().click();
};
const sideRow = (page: any, name: string) => page.locator(".treeRow", { hasText: name }).first();
const TARGETS = { document: "The Road to Emberfall", table: "Items", record: "Theron", condition: "Dialogue" };

for (const [mainKind, main] of [["document", "Getting started"], ["table", "Locations"], ["record", "Aria"], ["condition", "Dialogue"]] as const) {
  for (const [kind, target] of Object.entries(TARGETS)) {
    if (mainKind === "condition" && kind === "condition") continue;
    test(`View → Open beside: a ${kind} beside a ${mainKind}`, async ({ page }) => {
      await openApp(page);
      if (mainKind === "record" || mainKind === "condition") {
        await page.keyboard.press("Control+k");
        await page.getByTestId("quick-open").getByRole("combobox").fill(main);
        await page.getByTestId("quick-open").getByRole("option").filter({ hasText: mainKind === "record" ? "Record" : "Condition" }).first().click();
      } else await sideRow(page, main).click();
      await expect(page.getByTestId("pane-bar-0")).toContainText(main);
      await pickBeside(page, target, target);
      await expect(page.getByTestId("pane-bar-1")).toContainText(target);
      await expect(page.getByTestId("pane-bar-0")).toContainText(main);
    });
  }
}

test("two tables side by side: each toolbar works on its own table, and closing keeps the other", async ({ page, sb }) => {
  await openApp(page);
  await sideRow(page, "Locations").click();
  await pickBeside(page, "Items", "Items");
  const count = (i: number) => pane(page, i).locator(".tt-total");
  const [a, b] = [Number(await count(0).textContent()), Number(await count(1).textContent())];

  // + Record in the second table adds to that table only, and focuses its pane.
  await pane(page, 1).getByTestId("table-add-row").click();
  await expect(pane(page, 1)).toHaveClass(/is-focus/);
  await expect(count(1)).toHaveText(String(b + 1));
  await expect(count(0)).toHaveText(String(a));
  await expect(page.locator(".treeRow.is-current")).toContainText("Items");
  await saveNow(page);
  await expect.poll(() => sb.savedProject().collections.find((c: any) => c.name === "Items").rows.length).toBe(b + 1);

  // Picking the table that's already beside focuses it instead of showing it twice.
  await sideRow(page, "Locations").click();
  await expect(pane(page, 0)).toHaveClass(/is-focus/);
  await expect(page.getByTestId("pane-bar-1")).toContainText("Items");

  // A document picked now replaces the focused table; the other table stays.
  await sideRow(page, "Getting started").click();
  await expect(page.getByTestId("pane-bar-0")).toContainText("Getting started");
  await expect(page.getByTestId("pane-bar-1")).toContainText("Items");

  await page.getByTestId("pane-close-0").click();
  await expect(pane(page, 1)).toHaveCount(0);
  await expect(page.getByTestId("pane-bar-0")).toContainText("Items");
});
