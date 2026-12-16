import path from "node:path";
import type { Page } from "@playwright/test";
import { test, expect, openApp, saveNow } from "./fixtures";
import type { FakeSupabase } from "./fakeSupabase";

// Draws an 8-frame walk strip (64×8, transparent gaps between frames) in the page and
// returns its PNG bytes, so the sprite test needs no binary fixture.
async function makeStrip(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 128; c.height = 16;
    const g = c.getContext("2d")!;
    for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${i * 40},70%,50%)`; g.fillRect(i * 16 + 3, 2 + (i % 2), 10, 12); }
    return c.toDataURL("image/png").split(",")[1];
  });
  return Buffer.from(b64, "base64");
}

// Give ARIA a sprite strip and a portrait straight in the stored project, then reload.
async function seedAriaAssets(page: Page, sb: FakeSupabase, extra: string[] = []) {
  await saveNow(page);
  const strip = await makeStrip(page);
  const row = sb.tables.projects[0] as any;
  const chars = row.data.collections.find((c: any) => c.name === "Characters");
  const aria = chars.rows.find((r: any) => r.values.id === "ARIA");
  const mk = (id: string, name: string, bytes: Buffer) => {
    const p = `${sb.user!.id}/${row.data.id}/${chars.id}/${aria.id}/${id}_${name}`;
    sb.storage.set(`assets/${p}`, bytes);
    return { id, name, mime: "image/png", size: bytes.length, path: p, createdAt: new Date().toISOString() };
  };
  aria.assets = [mk("a1", "aria_run.png", strip), ...extra.map((n, i) => mk(`x${i}`, n, strip))];
  row.updated_at = sb.now();
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
}

test("files are added from the table's Assets cell", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await page.getByText("Characters", { exact: true }).first().click();
  await page.getByTestId("asset-cell").nth(2).click(); // VESK
  const pop = page.getByTestId("asset-popover");
  await expect(pop).toBeVisible();
  const chooser = page.waitForEvent("filechooser");
  await pop.getByTestId("asset-drop").click();
  await (await chooser).setFiles(path.join(process.cwd(), "public/og-image.png"));
  await expect(pop.getByTestId("asset-tile")).toHaveCount(1);
  await saveNow(page);
  const vesk = () => sb.savedProject().collections.flatMap((c: any) => c.rows).find((r: any) => r.values.id === "VESK");
  await expect.poll(() => (vesk().assets ?? []).map((a: any) => a.name)).toEqual(["og-image.png"]);
});

test("a sprite strip is detected, plays, and keeps its preview speed", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAriaAssets(page, sb);

  // Table → Assets view (the asset browser) → the strip.
  await page.getByText("Characters", { exact: true }).first().click();
  await page.getByTestId("table-view-assets").click();
  const browser = page.getByTestId("asset-browser");
  await expect(browser.getByTestId("asset-kind-sprite")).toContainText("1");
  await browser.getByTestId("asset-tile").first().click();

  const canvas = page.getByTestId("asset-viewer-canvas");
  await expect(canvas).toHaveAttribute("data-frames", "8");
  await expect(page.getByTestId("asset-detected")).toContainText("8");
  const f1 = await canvas.getAttribute("data-frame");
  await expect.poll(async () => canvas.getAttribute("data-frame")).not.toBe(f1); // playing

  await page.getByTestId("asset-fps").fill("20");
  await page.getByTestId("asset-not-sprite").click();
  await expect(canvas).toHaveAttribute("data-frames", "1");
  await page.getByTestId("asset-not-sprite").click();
  await expect(canvas).toHaveAttribute("data-frames", "8");
  await page.keyboard.press("Escape");
  await saveNow(page);
  const aria = () => sb.savedProject().collections.flatMap((c: any) => c.rows).find((r: any) => r.values.id === "ARIA");
  await expect.poll(() => aria().assets[0].sprite).toEqual({ fps: 20 });
});

test("the asset browser filters by name", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAriaAssets(page, sb);
  await page.getByTestId("side-asset-table").first().click();
  const browser = page.getByTestId("asset-browser");
  await expect(browser.getByTestId("asset-group")).toHaveCount(1);
  await expect(browser.getByTestId("asset-empty-record")).toHaveCount(2);
  await browser.getByTestId("asset-browser-filter").fill("nothing-here");
  await expect(browser.getByTestId("asset-group")).toHaveCount(0);
  await browser.getByTestId("asset-browser-filter").fill("run");
  await expect(browser.getByTestId("asset-tile")).toHaveCount(1);
  await browser.getByTestId("asset-layout-list").click();
  await expect(browser.getByTestId("asset-tile")).toHaveCount(1);
  await page.getByTestId("table-view-records").click();
  await expect(page.locator('input[value="ARIA"]')).toBeVisible();
});

test("clicking an Assets table row opens it without expanding; only the chevron expands", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAriaAssets(page, sb);
  const tableRow = page.getByTestId("side-asset-table").first();
  await tableRow.click();
  await expect(page.getByTestId("asset-browser")).toBeVisible();
  // Only the Assets tree marks the open table; its Database row stays unmarked.
  await expect(page.locator(".treeRow.is-current")).toHaveCount(1);
  await expect(tableRow).toHaveClass(/is-current/);
  await expect(page.getByTestId("side-asset-record")).toHaveCount(0);
  await tableRow.locator(".sb-chev-btn").click();
  await expect(page.getByTestId("side-asset-record")).toHaveCount(1);
  await tableRow.click();
  await expect(page.getByTestId("side-asset-record")).toHaveCount(1);
  await tableRow.locator(".sb-chev-btn").click();
  await expect(page.getByTestId("side-asset-record")).toHaveCount(0);
});

test("sidebar: rename with F2, duplicate, quick open and the icon rail", async ({ page, sb }) => {
  await openApp(page);
  const row = page.locator(".treeRow").filter({ hasText: "Getting started" }).first();
  await row.click();
  await page.keyboard.press("F2");
  const input = page.getByTestId("sidebar-rename");
  await input.fill("Read me first");
  await input.press("Enter");
  await expect(page.locator(".treeRow").filter({ hasText: "Read me first" })).toHaveCount(1);

  await page.locator(".treeRow").filter({ hasText: "Read me first" }).click({ button: "right" });
  await page.getByTestId("menu-duplicate").click();
  await expect(page.locator(".treeRow").filter({ hasText: "Read me first (copy)" })).toHaveCount(1);
  await page.locator(".treeRow").filter({ hasText: "The Road" }).click({ button: "right" });
  await expect(page.getByTestId("tree-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tree-menu")).toHaveCount(0);

  await page.keyboard.press("Control+k");
  await page.getByTestId("quick-open").locator("input").fill("charac");
  await page.keyboard.press("Enter");
  await expect(page.locator('input[value="ARIA"]')).toBeVisible();

  await page.getByTestId("side-head-docs").getByRole("button").first().click();
  await expect(page.locator(".treeRow").filter({ hasText: "The Road" })).toHaveCount(0);
  await page.getByTestId("side-head-docs").getByRole("button").first().click();

  await page.getByRole("button", { name: "View", exact: true }).click();
  await page.getByTestId("view-sidebar-style").click();
  await expect(page.getByTestId("sidebar-rail")).toBeVisible();
  await page.getByTestId("rail-db").click();
  await expect(page.locator(".treeRow").filter({ hasText: "Locations" })).toBeVisible();
  await expect(page.locator(".treeRow").filter({ hasText: "The Road" })).toHaveCount(0);

  await saveNow(page);
  await expect.poll(() => sb.savedProject().documents.map((d: any) => d.title)).toEqual(expect.arrayContaining(["Read me first", "Read me first (copy)"]));
});

test("numbered files that aren't an animation can be split apart and joined again", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await seedAriaAssets(page, sb, ["S_0.png", "S_1.png", "S_2.png"]);
  await page.getByText("Characters", { exact: true }).first().click();
  await page.getByTestId("table-view-assets").click();
  const browser = page.getByTestId("asset-browser");
  await expect(browser.getByTestId("asset-tile")).toHaveCount(2); // the strip + one animation
  await browser.getByTestId("asset-tile").nth(1).click();
  await expect(page.getByTestId("asset-viewer-canvas")).toHaveAttribute("data-frames", "3");

  await page.getByTestId("asset-not-animation").click();
  await expect(page.getByTestId("asset-play-as-animation")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(browser.getByTestId("asset-tile")).toHaveCount(4);
  await saveNow(page);
  const aria = () => sb.savedProject().collections.flatMap((c: any) => c.rows).find((r: any) => r.values.id === "ARIA");
  await expect.poll(() => aria().assets.filter((a: any) => a.sprite?.notSprite).length).toBe(3);

  await browser.getByTestId("asset-tile").nth(2).click();
  await page.getByTestId("asset-play-as-animation").click();
  await expect(page.getByTestId("asset-viewer-canvas")).toHaveAttribute("data-frames", "3");
  await page.keyboard.press("Escape");
  await expect(browser.getByTestId("asset-tile")).toHaveCount(2);
});

// A tiny animated glTF binary (a box with a "Bounce" clip), built here so the test needs no fixture file.
function makeBoxGlb(): Buffer {
  const pos = [-1, 0, -1, 1, 0, -1, 1, 2, -1, -1, 2, -1, -1, 0, 1, 1, 0, 1, 1, 2, 1, -1, 2, 1];
  const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5];
  const times = [0, 0.5, 1];
  const moves = [0, 0, 0, 0, 1, 0, 0, 0, 0];
  const parts = [Buffer.from(new Float32Array(pos).buffer), Buffer.from(new Uint16Array(idx).buffer), Buffer.from(new Float32Array(times).buffer), Buffer.from(new Float32Array(moves).buffer)];
  const offs: number[] = [];
  let o = 0;
  for (const p of parts) { offs.push(o); o += Math.ceil(p.length / 4) * 4; }
  const bin = Buffer.alloc(o);
  parts.forEach((p, i) => p.copy(bin, offs[i]));
  const gltf = {
    asset: { version: "2.0" },
    scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: "Box" }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    animations: [{ name: "Bounce", channels: [{ sampler: 0, target: { node: 0, path: "translation" } }], samplers: [{ input: 2, output: 3 }] }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: parts.map((p, i) => ({ buffer: 0, byteOffset: offs[i], byteLength: p.length })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: "VEC3", min: [-1, 0, -1], max: [1, 2, 1] },
      { bufferView: 1, componentType: 5123, count: idx.length, type: "SCALAR" },
      { bufferView: 2, componentType: 5126, count: 3, type: "SCALAR", min: [0], max: [1] },
      { bufferView: 3, componentType: 5126, count: 3, type: "VEC3" },
    ],
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunk = (type: number, data: Buffer) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
  return Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]);
}

test("a 3D model gets a preview with orbit tools, stats and its animation", async ({ page, sb }) => {
  sb.signInAsPro();
  await openApp(page);
  await saveNow(page);
  const row = sb.tables.projects[0] as any;
  const chars = row.data.collections.find((c: any) => c.name === "Characters");
  const aria = chars.rows.find((r: any) => r.values.id === "ARIA");
  const mk = (id: string, name: string, bytes: Buffer) => {
    const p = `${sb.user!.id}/${row.data.id}/${chars.id}/${aria.id}/${id}_${name}`;
    sb.storage.set(`assets/${p}`, bytes);
    return { id, name, mime: "application/octet-stream", size: bytes.length, path: p, createdAt: new Date().toISOString() };
  };
  aria.assets = [mk("m1", "crate.glb", makeBoxGlb()), mk("m2", "statue.blend", Buffer.from("BLENDER"))];
  row.updated_at = sb.now();
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });

  await page.getByText("Characters", { exact: true }).first().click();
  await page.getByTestId("table-view-assets").click();
  const browser = page.getByTestId("asset-browser");
  await expect(browser.getByTestId("asset-kind-model")).toContainText("1");
  await browser.getByTestId("asset-kind-model").click();
  await expect(browser.getByTestId("asset-tile")).toHaveCount(1);
  await browser.getByTestId("asset-tile").first().click();

  const stage = page.getByTestId("model-stage");
  await expect(stage).toHaveAttribute("data-status", "ready", { timeout: 30_000 });
  await expect(page.getByTestId("m3-stats")).toContainText("12"); // triangles
  await expect(page.getByTestId("m3-clips")).toContainText("Bounce");
  await expect(page.getByTestId("m3-transport")).toBeVisible();
  // Display toggles say whether they're on; the keyboard shortcut does the same.
  await expect(page.getByTestId("m3-wire")).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("m3-wire").click();
  await expect(page.getByTestId("m3-wire")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("w");
  await expect(page.getByTestId("m3-wire")).toHaveAttribute("aria-pressed", "false");
  await page.getByTestId("m3-view-front").click();
  await expect(page.getByTestId("m3-view-front")).toHaveAttribute("aria-pressed", "true");

  // A Blender file can't be previewed: the viewer says how to get one that can.
  await page.keyboard.press("Escape");
  await browser.getByTestId("asset-kind-all").click();
  await browser.getByTestId("asset-tile").filter({ hasText: "statue.blend" }).click();
  await expect(page.getByTestId("m3-unsupported")).toBeVisible();
});

test("sidebar: quick clicks on a folder chevron only toggle, double-click on the name renames", async ({ page }) => {
  await openApp(page);
  const folder = page.locator(".treeRow").filter({ has: page.locator(".sb-folder-name") }).first();
  await folder.locator(".sb-chev-sm").dblclick();
  await expect(page.getByTestId("sidebar-rename")).toHaveCount(0);
  await folder.locator(".sb-count").dblclick();
  await expect(page.getByTestId("sidebar-rename")).toHaveCount(0);
  await folder.locator(".sb-folder-name").dblclick();
  await expect(page.getByTestId("sidebar-rename")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("sidebar-rename")).toHaveCount(0);
});
