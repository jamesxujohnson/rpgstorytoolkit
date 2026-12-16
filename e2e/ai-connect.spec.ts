import { test, expect, openApp } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";

// Top-bar "Connect your AI" menu: Claude / ChatGPT setup steps in the menu, the full
// dialog one click away. Web connections are Pro; desktop's Claude extension is free.

test("web: guests are asked to make an account before the setup steps", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("ai-connect-btn").click();
  await page.getByRole("menuitem", { name: /Claude/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText(/account/i);
  await expect(page.getByTestId("aim-detail-claude")).toHaveCount(0);
});

test("web: Pro sees the connector address and steps for Claude and ChatGPT", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByTestId("ai-connect-btn").click();
  await expect(page.getByRole("menu")).toContainText("Use RPG Story Toolkit from your AI");
  await page.getByRole("menuitem", { name: /Claude/ }).first().click();
  const claude = page.getByTestId("aim-detail-claude");
  await expect(claude).toContainText("https://app.rpgstorytoolkit.com/mcp");
  await expect(claude).toContainText("Add custom connector");
  await expect(claude.getByRole("button", { name: /Open Claude settings/ })).toBeVisible();
  await expect(claude).not.toContainText("part of Pro");

  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("menuitem", { name: /ChatGPT/ }).first().click();
  await expect(page.getByTestId("aim-detail-chatgpt")).toContainText("Add custom MCP server");

  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  // The last row opens the full dialog (Cursor / Claude Code, connected apps).
  await page.getByTestId("ai-connect-btn").click();
  await page.getByRole("menuitem", { name: /Cursor, Claude Code/ }).click();
  await expect(page.getByRole("dialog", { name: "Connect an AI assistant" })).toBeVisible();
});

test("web: a free account sees the steps with an upgrade note", async ({ page, sb }) => {
  sb.signInAsFree();
  await openApp(page);
  await page.getByTestId("ai-connect-btn").click();
  await page.getByRole("menuitem", { name: /ChatGPT/ }).first().click();
  await expect(page.getByTestId("aim-detail-chatgpt")).toContainText("Connecting to web projects is part of Pro.");
});

test("desktop: Claude is free through the extension; ChatGPT asks to sync first", async ({ page }) => {
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });

  await page.getByTestId("ai-connect-btn").click();
  await expect(page.getByRole("menuitem", { name: /Claude/ }).first()).toContainText("Free");
  await page.getByRole("menuitem", { name: /Claude/ }).first().click();
  await expect(page.getByTestId("aim-detail-claude").getByRole("button", { name: /Download for Claude Desktop/ })).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("menuitem", { name: /ChatGPT/ }).first().click();
  const gpt = page.getByTestId("aim-detail-chatgpt");
  await expect(gpt).toContainText("can't reach files on this computer");
  await expect(gpt.getByRole("button", { name: /Sync to web/ })).toBeVisible();
});
