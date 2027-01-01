import { test, expect, openApp } from "./fixtures";
import { installFakeTauri } from "./fakeTauri";

// Top-bar "Connect your AI" menu: Claude / ChatGPT setup steps in the menu, the full
// dialog one click away. Web: free accounts get an allowance, Pro is unlimited; desktop's Claude extension is free.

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
  await expect(claude).not.toContainText("Free accounts");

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
  await expect(page.getByTestId("aim-detail-chatgpt")).toContainText("Free accounts get 50 AI requests a month.");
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

// "Your assistant is connected": the web MCP endpoint stamps the ai_presence table, the
// desktop server writes ~/.rpgstorytoolkit/assistants/<app>.json; the menu shows them.
test("web: shows that Claude is connected, and when it was last used", async ({ page, sb }) => {
  sb.signInAsPro();
  const now = new Date().toISOString();
  sb.tables.ai_presence = [{ user_id: sb.user.id, apps: {
    cid: { client: "claude-ai", clientId: "cid", startedAt: now, seenAt: now, toolAt: now, tool: "get_overview" },
  } }];
  await openApp(page);
  const btn = page.getByTestId("ai-connect-btn");
  await expect(btn).toContainText("AI connected");
  await btn.click();
  const status = page.getByTestId("aim-status");
  await expect(status).toContainText("Your assistant is connected");
  await expect(status).toContainText("Claude · last used just now");
  await expect(page.getByRole("menuitem", { name: /Claude/ }).first()).toContainText("Connected");
  await expect(page.getByRole("menuitem", { name: /ChatGPT/ }).first()).not.toContainText("Connected");
});

// An app that was connected before doesn't introduce itself again; free accounts see it too.
test("web: an app without a name gets it from the connected apps", async ({ page, sb }) => {
  sb.signInAsFree();
  const now = new Date().toISOString();
  sb.oauthGrants = [{ client: { id: "cid", name: "Claude" }, scopes: ["email"], granted_at: now }];
  sb.tables.ai_presence = [{ user_id: sb.user.id, apps: { cid: { client: "", clientId: "cid", seenAt: now, toolAt: now } } }];
  await openApp(page);
  await page.getByTestId("ai-connect-btn").click();
  await expect(page.getByTestId("aim-status")).toContainText("Claude · last used just now");
});

test("web: an app used a while ago is set up but not live", async ({ page, sb }) => {
  sb.signInAsPro();
  const then = new Date(Date.now() - 3 * 3600_000).toISOString();
  sb.tables.ai_presence = [{ user_id: sb.user.id, apps: { cid: { client: "claude-ai", seenAt: then, toolAt: then } } }];
  await openApp(page);
  const btn = page.getByTestId("ai-connect-btn");
  await expect(btn).toContainText("Connect your AI");
  await btn.click();
  await expect(page.getByTestId("aim-status")).toContainText("Claude is set up");
  await expect(page.getByTestId("aim-status")).toContainText("last used 3 h ago");
});

test("web: nothing connected shows no status", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByTestId("ai-connect-btn").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(page.getByTestId("aim-status")).toHaveCount(0);
});

test("desktop: picks up the local MCP server's connection file", async ({ page }) => {
  await installFakeTauri(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await page.getByTestId("welcome-kind-explore").click({ timeout: 20000 });
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("ai-connect-btn")).toContainText("Connect your AI");

  await page.evaluate(() => {
    const fs = (window as any).__fs;
    const now = new Date().toISOString();
    for (const d of ["/home/me/.rpgstorytoolkit", "/home/me/.rpgstorytoolkit/assistants"]) fs.dirs.add(d);
    fs.files["/home/me/.rpgstorytoolkit/assistants/claude-ai.json"] = JSON.stringify({ client: "claude-ai", startedAt: now, seenAt: now });
  });
  await page.getByTestId("ai-connect-btn").click();
  await expect(page.getByTestId("aim-status")).toContainText("Your assistant is connected");
  await expect(page.getByTestId("aim-status")).toContainText("Claude · connected just now");
  await expect(page.getByTestId("ai-connect-btn")).toContainText("AI connected");
});
