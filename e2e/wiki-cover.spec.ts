import type { Page } from "@playwright/test";
import { test, expect, openApp, saveNow } from "./fixtures";
import type { FakeSupabase } from "./fakeSupabase";

// PNG bytes drawn in the page: an 8-frame strip with gaps (a sprite sheet) or a wide picture.
async function png(page: Page, kind: "strip" | "wide"): Promise<Buffer> {
  const b64 = await page.evaluate((k) => {
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    if (k === "strip") {
      c.width = 128; c.height = 16;
      for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${i * 40},70%,50%)`; g.fillRect(i * 16 + 3, 2 + (i % 2), 10, 12); }
    } else {
      c.width = 900; c.height = 360;
      const gr = g.createLinearGradient(0, 0, 0, 360); gr.addColorStop(0, "#2b3d6b"); gr.addColorStop(1, "#d98a5b");
      g.fillStyle = gr; g.fillRect(0, 0, 900, 360);
    }
    return c.toDataURL("image/png").split(",")[1];
  }, kind);
  return Buffer.from(b64, "base64");
}

async function seedAssets(page: Page, sb: FakeSupabase) {
  await saveNow(page);
  const strip = await png(page, "strip");
  const wide = await png(page, "wide");
  const row = sb.tables.projects[0] as any;
  const chars = row.data.collections.find((c: any) => c.name === "Characters");
  const aria = chars.rows.find((r: any) => r.values.id === "ARIA");
  const mk = (id: string, name: string, bytes: Buffer, mime = "image/png") => {
    const p = `${sb.user!.id}/${row.data.id}/${chars.id}/${aria.id}/${id}_${name}`;
    sb.storage.set(`assets/${p}`, bytes);
    return { id, name, mime, size: bytes.length, path: p, createdAt: new Date().toISOString() };
  };
  aria.assets = [
    mk("a1", "aria_run.png", strip),
    ...[1, 2, 3, 4].map((i) => mk(`w${i}`, `walk${i}.png`, strip)),
    mk("v1", "valley.png", wide),
    mk("s1", "theme.ogg", Buffer.from("OggS"), "audio/ogg"),
  ];
  row.updated_at = sb.now();
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
}

test("the wiki cover is picked from every asset in a picker, sprites as their first frame", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAssets(page, sb);

  await page.getByRole("button", { name: "File", exact: true }).click();
  await expect(page.getByTestId("wiki-status-menu")).toHaveAttribute("data-status", "none");
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();

  // The dialog only holds a small slot; the assets live in the picker.
  await expect(page.getByTestId("cover-tile")).toHaveCount(0);
  await page.getByTestId("cover-choose").click();
  const picker = page.getByTestId("cover-picker");
  await expect(picker).toBeVisible();
  // walk1-4 collapse into one item; the audio file is there but can't be picked.
  await expect(picker.getByTestId("cover-tile")).toHaveCount(4);
  await expect(picker.locator('[data-name="theme.ogg"]')).toHaveAttribute("aria-disabled", "true");

  // Search, pick the sprite sheet: its first frame, shown whole ("Fit").
  await picker.getByTestId("cover-search").fill("run");
  await expect(picker.getByTestId("cover-tile")).toHaveCount(1);
  await picker.getByTestId("cover-tile").click();
  await expect(picker.getByText("first frame")).toBeVisible();
  await picker.getByTestId("cover-use").click();
  await expect(picker).toBeHidden();
  await expect(page.getByTestId("cover-slot")).toBeVisible();
  await expect(page.getByTestId("cover-fit-fit")).toHaveAttribute("aria-checked", "true");

  // Change to the wide picture: it fills the banner.
  await page.getByTestId("cover-change").click();
  await picker.getByTestId("cover-search").fill("valley");
  await picker.getByTestId("cover-tile").dblclick();
  await expect(page.getByTestId("cover-fit-fill")).toHaveAttribute("aria-checked", "true");

  // Back to the sprite, then publish.
  await page.getByTestId("cover-change").click();
  await picker.getByTestId("cover-search").fill("aria_run");
  await picker.getByTestId("cover-tile").dblclick();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect.poll(() => sb.tables.public_wikis[0]?.published).toBe(true);
  const look = sb.tables.public_wikis[0].settings.appearance;
  expect(look.coverPath).toContain("aria_run.png");
  expect(look.coverFit).toBe("fit");
  expect(look.coverCrop).toEqual({ x: 0, y: 0, w: 0.125, h: 1 });

  // The top bar now says the wiki is live, with a link to it.
  const pill = page.getByTestId("wiki-status-pill");
  await expect(pill).toHaveAttribute("data-status", "live");
  await pill.click();
  await expect(page.getByRole("menuitem", { name: "View the wiki" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Visitors see the first frame, drawn whole on the theme colour.
  await page.goto(`/${sb.tables.public_wikis[0].slug}`);
  const hero = page.locator(".pw-hero.cover-fit .pw-hero-cover canvas");
  await expect(hero).toBeVisible();
  await expect.poll(() => hero.evaluate((c: HTMLCanvasElement) => `${c.width}x${c.height}`)).toBe("16x16");
});

test("an unpublished wiki says so in the top bar", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByTestId("wiki-status-pill")).toHaveAttribute("data-status", "live");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Unpublish/ }).click();
  await page.getByRole("button", { name: /Unpublish/ }).last().click();
  await expect(page.getByTestId("wiki-status-pill")).toHaveAttribute("data-status", "off");
  await expect(page.getByTestId("wiki-status-pill")).toContainText("Wiki off");
});

test("the publish dialog keeps its Publish button on screen, and Esc closes one layer at a time", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAssets(page, sb);
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("menuitem", { name: /Publish as a wiki/ }).click();
  const publish = page.getByRole("button", { name: "Publish", exact: true });
  await expect(publish).toBeInViewport({ ratio: 1 });

  await page.getByTestId("cover-choose").click();
  await expect(page.getByTestId("cover-picker")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cover-picker")).toHaveCount(0);
  await expect(publish).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(publish).toHaveCount(0);
});
