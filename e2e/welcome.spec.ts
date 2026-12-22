import { test, expect, editor } from "./fixtures";

// The first-run welcome: a brand-new guest answers three questions and lands in
// their own project (src/WelcomeFlow.tsx, src/platform/starterProject.ts).
test.beforeEach(async ({ context }) => {
  // fixtures.ts marks the first-run questions as answered; undo that once.
  await context.addInitScript(() => {
    if (sessionStorage.getItem("__welcome_init")) return;
    sessionStorage.setItem("__welcome_init", "1");
    localStorage.removeItem("evenstory_persona_asked");
  });
});

test("a new guest builds their own world and lands in it", async ({ page, sb }) => {
  await page.goto("/");
  await expect(page.getByTestId("welcome-flow")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("welcome-kind-rpg").click();
  await page.getByTestId("welcome-world").fill("Ashenreach");
  await page.getByTestId("welcome-premise").fill("A drowned kingdom where the tide gods have gone silent.");
  await page.getByRole("radio", { name: "Dark fantasy" }).click();
  await page.getByRole("radio", { name: "Godot" }).click();
  await page.getByTestId("welcome-next").click();
  await page.getByTestId("welcome-character").fill("Mara Vell");
  await page.getByTestId("welcome-place").fill("Saltmere");
  await page.getByTestId("welcome-create").click();
  await expect(page.getByTestId("welcome-building")).toBeVisible();
  await expect(page.getByTestId("welcome-flow")).toHaveCount(0, { timeout: 10_000 });

  // Their chapter, with both names linked, and the first-steps card.
  await expect(editor(page)).toContainText("The story begins in Saltmere, with Mara Vell.");
  await expect(page.locator("[data-entity-link]")).toHaveCount(2);
  await expect(page.getByTestId("first-steps")).toContainText("2 of 6");
  await expect(page.getByTestId("coach-tip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("guest-chip")).toBeVisible();

  // "See your game files" and "Connect your AI" open what they name and tick off.
  await page.locator('[data-step="files"] button').click();
  await expect(page.getByTestId("engine-files")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("engine-files")).toHaveCount(0);
  await page.locator('[data-step="ai"] button').click();
  await expect(page.locator(".aim-panel")).toBeVisible();
  await expect(page.getByTestId("first-steps")).toContainText("4 of 6");
  await page.keyboard.press("Escape");

  // Saved as the project: an RPG's tables, the example is gone.
  await expect.poll(() => sb.savedProject()?.name).toBe("Ashenreach");
  const saved = sb.savedProject();
  expect(saved.collections.map((c: any) => c.name)).toEqual(["Characters", "Locations", "Items", "Quests"]);
  // The Godot chip set the engine files up for Godot.
  expect(saved.engineFormats).toMatchObject({ engine: "godot", data: ["json", "godot"] });
  expect(saved.documents.map((d: any) => d.title)).toEqual(["Act 1", "World notes"]);
  expect(saved.datasets.map((d: any) => d.name)).toEqual(["Dialogue"]);
  expect(saved.documents[1].content).toContain("Engine: Godot");

  // The starter docs don't use up the guest's 3 free documents.
  const newDoc = page.getByTitle("New document").first();
  for (let i = 0; i < 3; i++) await newDoc.click({ force: true });
  await expect(page.getByText("You'll need to create a free account", { exact: false })).toHaveCount(0);
});

test("just looking around keeps the example, and Start over can replace it", async ({ page, sb }) => {
  await page.goto("/");
  await page.getByTestId("welcome-kind-explore").click();
  await expect(page.getByTestId("welcome-flow")).toHaveCount(0);
  await expect(page.getByText("The Road to Emberfall").first()).toBeVisible();

  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByTestId("file-start-over").click();
  await page.getByTestId("start-over-blank").click();
  await page.getByTestId("start-over-go").click();
  await expect(page.getByTestId("start-over")).toHaveCount(0);
  await expect(page.getByText("The Road to Emberfall")).toHaveCount(0);
  await expect.poll(() => sb.savedProject()?.documents?.length).toBe(1);
  expect(sb.savedProject().collections.map((c: any) => c.rows.length)).toEqual([0, 0]);
});

// The step puts the cursor in its first box a moment after it opens. Someone who is already
// in another box by then must stay there, or their words land in the wrong one.
test("the welcome doesn't pull the cursor out of a box you're already in", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("welcome-kind-rpg").click();
  await page.getByTestId("welcome-world").fill("Ashenreach");
  await page.getByTestId("welcome-next").evaluate(async (next: HTMLElement) => {
    next.click();
    const find = () => document.querySelector<HTMLInputElement>('[data-testid="welcome-place"]');
    while (!find()) await new Promise((r) => setTimeout(r, 0));
    find()!.focus();
  });
  await page.waitForTimeout(200);
  await expect(page.getByTestId("welcome-place")).toBeFocused();
});
