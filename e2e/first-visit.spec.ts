import { test, expect, openApp } from "./fixtures";

// What a first visit costs and how it looks: only the visitor's language and the
// screens in use are fetched, and the welcome fits on a laptop.

test("a first visit fetches the editor and one language, not every screen", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("evenstory_lang", "ja"));
  const js: string[] = [];
  let bytes = 0;
  page.on("response", async (r) => {
    const name = r.url().match(/\/assets\/(.+\.js)$/)?.[1];
    if (!name) return;
    js.push(name);
    bytes += (await r.body().catch(() => Buffer.alloc(0))).length;
  });
  await page.goto("/");
  await expect(page.locator('[contenteditable="true"]').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "ファイル", exact: true })).toBeVisible();

  expect(js.filter((n) => /^ja-/.test(n))).toHaveLength(1);
  expect(js.filter((n) => /^(zh|es|de|pt|hi|ar)-/.test(n))).toEqual([]);
  expect(js.filter((n) => /^(WorldMap|Timeline|HelpCenter|PublicWiki|AffiliatesPage|model3dEngine|jszip)/.test(n))).toEqual([]);
  // Uncompressed. It was 2,900 KB before the app was split up (Jan 2027).
  expect(bytes / 1024).toBeLessThan(1900);

  // The other screens follow once the app is idle, so they open at once and work offline.
  await expect.poll(() => js.some((n) => n.startsWith("WorldMap")), { timeout: 20_000 }).toBe(true);
  expect(js.filter((n) => /^(AffiliatesPage|model3dEngine)/.test(n))).toEqual([]);
});

test("a screen that can't be fetched says so and can be tried again", async ({ page }) => {
  let blocked = true;
  const asked: string[] = [];
  await page.route(/\/assets\/HelpCenter-.*\.js/, (r) => {
    asked.push(new URL(r.request().url()).search);
    return blocked ? r.fulfill({ status: 404, body: "" }) : r.continue();
  });
  await openApp(page);
  await page.keyboard.press("F1");
  const failed = page.getByTestId("load-failed");
  await expect(failed).toBeVisible();
  // The rest of the app carries on.
  await failed.getByRole("button", { name: "Close" }).click();
  await expect(failed).toHaveCount(0);
  await expect(page.getByText("Getting started").first()).toBeVisible();

  blocked = false;
  await page.keyboard.press("F1");
  await expect(page.getByTestId("help-center")).toBeVisible();
  // A new address each time: older browsers never ask twice for one that failed.
  expect(new Set(asked).size).toBe(asked.length);
  expect(asked.at(-1)).toMatch(/^\?again=\d/);
});

for (const [name, width, height] of [["a laptop", 1366, 650], ["a small window", 1100, 520]] as const) {
  test(`the welcome can be read and finished on ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(() => localStorage.removeItem("evenstory_persona_asked"));
    await page.goto("/");
    const flow = page.getByTestId("welcome-flow");
    await expect(flow).toBeVisible({ timeout: 30_000 });
    // It covers the example from the first frame.
    expect(await flow.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");

    const clearOfLogo = async () => {
      await page.waitForTimeout(900); // the fields finish sliding in
      const logo = (await page.locator(".wf-top").boundingBox())!;
      const first = (await page.locator(".wf-eyebrow").boundingBox())!;
      expect(first.y).toBeGreaterThanOrEqual(logo.y + logo.height);
    };
    await clearOfLogo();
    await page.getByTestId("welcome-kind-rpg").click();
    await expect(page.getByTestId("welcome-world")).toBeVisible();
    await clearOfLogo();
    if (height >= 650) await expect(page.getByTestId("welcome-next")).toBeInViewport({ ratio: 1 });
    await page.getByTestId("welcome-next").click();
    await expect(page.getByTestId("welcome-character")).toBeVisible();
    await clearOfLogo();
    if (height >= 650) await expect(page.getByTestId("welcome-create")).toBeInViewport({ ratio: 1 });
  });
}
