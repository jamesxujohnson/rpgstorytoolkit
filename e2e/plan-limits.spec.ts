import { test, expect, openApp } from "./fixtures";
import path from "node:path";
import type { Page } from "@playwright/test";

// Free vs Pro limits on the web: the free plan's 3 documents (the example's own
// documents don't count), one project, 3 uploaded images, and the upgrade path
// (plan picker → create-checkout with the chosen plan).

const newDocButton = (page: Page) => page.getByTitle(/new document|free plan is limited|free account to add more/i).first();
const ownDocs = (sb: any) => sb.savedProject()?.documents?.length ?? 0;

async function addDocs(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await newDocButton(page).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
}

test("guest: 3 own documents on top of the example, then a create-account prompt", async ({ page }) => {
  await openApp(page);
  await addDocs(page, 3); // the two example docs don't use up the free slots
  await expect(page.getByText(/Untitled 5/).first()).toBeVisible();
  await newDocButton(page).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText(/Create a free account to keep writing/);
  await expect(dlg.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.getByText(/Untitled 6/)).toHaveCount(0);
});

test("free account: the 4th own document offers Pro, and the plan picker starts checkout for the chosen plan", async ({ page, sb }) => {
  sb.signInAsFree();
  const bodies: any[] = [];
  page.on("request", (r) => { if (r.url().includes("/functions/v1/create-checkout")) bodies.push(r.postDataJSON?.() ?? r.postData()); });
  await openApp(page);
  await addDocs(page, 3);
  await newDocButton(page).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText("The free plan includes up to 3 documents");
  await dlg.getByRole("button", { name: "Upgrade to Pro" }).click();

  const picker = page.getByRole("dialog", { name: "Choose your Pro plan" });
  await expect(picker).toBeVisible();
  await expect(picker.getByRole("button", { name: /Yearly/ })).toHaveAttribute("aria-pressed", "true");
  await expect(picker).toContainText("$50 / year");
  await expect(picker).toContainText("$5 / month");
  await picker.getByRole("button", { name: "Continue to checkout" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toEqual({ plan: "yearly" });
  // The fake backend returns no checkout URL, so the app says checkout failed.
  await expect(page.getByText("Failed to start checkout.")).toBeVisible();
  await page.getByRole("button", { name: "OK" }).click();

  // Monthly from any other upgrade entry point.
  await newDocButton(page).click();
  await page.getByRole("dialog").getByRole("button", { name: "Upgrade to Pro" }).click();
  await page.getByRole("button", { name: /Monthly/ }).click();
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies[1]).toEqual({ plan: "monthly" });
});

test("free account: renaming new documents to an example title doesn't get round the limit", async ({ page, sb }) => {
  sb.signInAsFree();
  await openApp(page);
  await addDocs(page, 3);
  await page.keyboard.press("Control+s");
  await expect.poll(() => ownDocs(sb)).toBe(5);
  // Give every new document the tutorial's title, as if renamed, and reload.
  const row = sb.tables.projects[0];
  row.data.documents = row.data.documents.map((d: any) => (/^Untitled/.test(d.title) ? { ...d, title: "Getting started" } : d));
  row.updated_at = sb.now();
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await newDocButton(page).click();
  await expect(page.getByRole("dialog")).toContainText("The free plan includes up to 3 documents");
});

test("free account: a second project is Pro", async ({ page, sb }) => {
  sb.signInAsFree();
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /New project/ }).click();
  const dlg = page.getByRole("dialog");
  await expect(dlg).toContainText("Multiple projects are part of Pro");
  await expect(dlg.getByRole("button", { name: "Upgrade to Pro" })).toBeVisible();
});

test("Pro account: no document limit", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await addDocs(page, 5);
  await expect(page.getByText(/Untitled 7/).first()).toBeVisible();
});

async function uploadToVesk(page: Page) {
  await page.getByTestId("asset-cell").nth(2).click(); // VESK
  const pop = page.getByTestId("asset-popover");
  await expect(pop).toBeVisible();
  const chooser = page.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null);
  await pop.getByTestId("asset-drop").click();
  const fc = await chooser;
  if (fc) await fc.setFiles(path.join(process.cwd(), "public/og-image.png"));
  return pop;
}

test("free account: 3 uploaded images per project, then an upgrade prompt that points at the free desktop app", async ({ page, sb }) => {
  sb.signInAsFree();
  await openApp(page);
  await page.getByText("Characters", { exact: true }).first().click();
  for (let i = 1; i <= 3; i++) {
    const pop = await uploadToVesk(page);
    await expect(pop.getByTestId("asset-tile")).toHaveCount(i);
    await page.keyboard.press("Escape");
  }
  await uploadToVesk(page);
  const dlg = page.getByRole("dialog", { name: "Pro feature" });
  await expect(dlg).toContainText("up to 3 uploaded images per project");
  await expect(dlg).toContainText("desktop app");
  await expect(dlg.getByRole("button", { name: "Upgrade to Pro" })).toBeVisible();
});

test("guest: uploading asks for a free account first", async ({ page }) => {
  await openApp(page);
  await page.getByText("Characters", { exact: true }).first().click();
  await uploadToVesk(page);
  await expect(page.getByRole("dialog", { name: "Create an account" })).toContainText("create a free account to upload assets");
});
