import { test, expect } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";
import type { Page } from "@playwright/test";

// The sync pill + "Where this project lives" panel (src/SyncPanel.tsx) and the review
// screen for items edited in two places (src/SyncReview.tsx). Desktop app against the
// in-memory disk and the fake Supabase.

async function openDesktopExample(page: Page) {
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
}

const pill = (page: Page) => page.getByTestId("sync-pill");

test("desktop: turn sync on from the pill, then review an item edited in two places", async ({ page, sb }) => {
  sb.signInAsPro();
  await openDesktopExample(page);

  // Not linked: the pill says it's only on this computer; the panel turns sync on.
  await expect(pill(page)).toHaveAttribute("data-state", "local");
  await pill(page).click();
  const panel = page.getByTestId("sync-panel");
  await expect(panel.getByText("Keep this project on the web too")).toBeVisible();
  await panel.getByPlaceholder("Email").fill("tester@example.com");
  await panel.getByPlaceholder("Password").fill("secret123");
  await panel.getByRole("button", { name: "Sign in and turn on" }).click();

  // Signed in + Pro: sync turns on by itself, in the background (no splash).
  await expect.poll(() => sb.tables.projects.length, { timeout: 15000 }).toBe(1);
  await expect(pill(page)).toHaveAttribute("data-state", "synced", { timeout: 15000 });
  await expect(page.getByTestId("sync-toast")).toContainText("now synced");
  await expect(page.getByText("Getting started").first()).toBeVisible();

  // The open panel now shows where the project lives.
  if (!(await panel.isVisible())) await pill(page).click();
  await expect(page.getByTestId("sync-row-web")).toBeVisible();
  await expect(page.getByTestId("sync-row-engine")).toContainText("JSON");
  await expect(panel.getByText("Sync turned on")).toBeVisible();
  await page.keyboard.press("Escape");

  // The same document is edited on the web and here.
  const row = sb.tables.projects[0] as { data: { documents: { title: string }[] }; updated_at: string };
  const webDoc = row.data.documents.find((d) => d.title === "Getting started")!;
  webDoc.title = "Getting started on the web";
  row.updated_at = sb.now();

  await page.getByText("Getting started").first().click();
  await page.locator('[contenteditable="true"]').first().click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type(" Edited on this computer.");
  await page.keyboard.press("Control+s");

  // The next sync merges and keeps both; the pill asks for a review.
  await pill(page).click();
  await page.getByTestId("sync-now").click();
  await expect(pill(page)).toHaveAttribute("data-state", "review", { timeout: 30000 });
  await expect(pill(page)).toContainText("1 to review");

  if (!(await panel.isVisible())) await pill(page).click();
  await page.getByTestId("sync-review-note").getByRole("button", { name: "Review" }).click();
  const review = page.getByTestId("sync-review");
  await expect(review).toBeVisible();
  await expect(review.getByTestId("sync-review-other")).toContainText("Getting started on the web");
  await review.getByTestId("sync-review-other").click();
  await review.getByTestId("sync-review-apply").click();
  await expect(review).toBeHidden();

  // One document left, with the web's title; nothing left to review.
  await expect(pill(page)).not.toHaveAttribute("data-state", "review");
  await expect(page.getByText("Getting started on the web").first()).toBeVisible();
  await expect(page.getByText(/\(web copy\)/)).toHaveCount(0);
});
