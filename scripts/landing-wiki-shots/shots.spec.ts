/* eslint-disable @typescript-eslint/no-explicit-any */
// Takes screenshots of the real public wiki in each layout (Classic, Magazine,
// Book) and each landing-page language, for the "Public Wiki" section of
// rpgstorytoolkit.com. Run: see README.md in this folder.
import { test } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { FakeSupabase } from "../../e2e/fakeSupabase";
import { createSeedProject } from "../../src/platform/seedProject";
import { seedTextFor } from "../../src/platform/seedText";
import { buildWikiSnapshot } from "../../src/wiki/wikiSnapshot";

const IMAGES = process.env.WIKI_SHOT_IMAGES || "/tmp/wiki-shot-images";
const OUT = process.env.WIKI_SHOT_OUT || "/tmp/wiki-shots";
const LANGS = (process.env.WIKI_SHOT_LANGS || "en,zh,es,de,pt,hi,ar,ja").split(",");

// Layout -> look. Palettes echo the landing page's dark theme, with Book in light parchment.
// Each layout is shown on the page it suits best: Classic on a record page
// (infobox, like a reference wiki), Magazine on the home page (cover and
// picture tiles), Book on the story chapter (one centred column).
const LOOKS = {
  classic: { layout: "classic", palette: "default", mode: "dark", font: "modern", records: "cards", page: "record" },
  magazine: { layout: "magazine", palette: "midnight", mode: "dark", font: "classic", records: "gallery", page: "home" },
  book: { layout: "book", palette: "parchment", mode: "light", font: "storybook", records: "list", page: "chapter" },
} as const;

// Record ID -> picture made by prepare_images.py.
const PICTURES: Record<string, string> = { ARIA: "aria", THERON: "theron", VESK: "vesk", EMBERFALL: "emberfall", GLOOMWOOD: "gloomwood", EMBER_BLADE: "blade" };

function wikiProject(lang: string) {
  const p: any = createSeedProject(undefined, "developer", lang);
  const T = seedTextFor(lang);
  p.name = T.records.EMBERFALL[0];
  for (const c of p.collections) {
    for (const r of c.rows) {
      const pic = PICTURES[r.values?.id];
      if (!pic) continue;
      const id = `asset-${pic}`;
      r.assets = [{ id, name: `${pic}.png`, path: `demo/${pic}.png`, mime: "image/png", size: 1000 }];
      r.profileAssetId = id;
    }
  }
  const chapter = p.documents.find((d: any) => d.title === T.docs.chapter);
  return { p, T, chapter };
}

for (const lang of LANGS) {
  for (const [layout, look] of Object.entries(LOOKS)) {
    test(`${lang} ${layout}`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 1080, height: 720 }, deviceScaleFactor: 1, colorScheme: look.mode });
      const sb = new FakeSupabase();
      await sb.install(context);
      await context.addInitScript((l) => {
        localStorage.setItem("evenstory_lang", l);
        localStorage.setItem("rpgst_consent", "denied");
      }, lang);
      for (const pic of Object.values(PICTURES)) sb.storage.set(`assets/demo/${pic}.png`, readFileSync(path.join(IMAGES, `${pic}.png`)));
      sb.storage.set("assets/demo/cover.png", readFileSync(path.join(IMAGES, "cover.png")));

      const { p, T, chapter } = wikiProject(lang);
      const snapshot = buildWikiSnapshot(p, [chapter.id], p.collections.map((c: any) => c.id));
      sb.tables.public_wikis.push({
        id: "w1", slug: "emberfall", published: true, updated_at: "2026-12-13T10:00:00Z", snapshot,
        settings: {
          homeDocumentId: chapter.id,
          seoDescription: T.records.EMBERFALL[2],
          appearance: { layout: look.layout, palette: look.palette, mode: look.mode, font: look.font, records: look.records, coverPath: "demo/cover.png", coverFocus: 70 },
        },
      });

      const page = await context.newPage();
      const chars = p.collections.find((c: any) => c.rows.some((r: any) => r.values?.id === "ARIA"));
      const aria = chars.rows.find((r: any) => r.values?.id === "ARIA");
      await page.goto(look.page === "record" ? `/emberfall/collection/${chars.id}?entity=${aria.id}`
        : look.page === "chapter" ? `/emberfall/page/${chapter.id}` : "/emberfall");
      await page.waitForSelector(".pw", { timeout: 30_000 });
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
      await page.waitForTimeout(400);
      mkdirSync(OUT, { recursive: true });
      await page.screenshot({ path: path.join(OUT, `${lang}-${layout}.png`) });
      await context.close();
    });
  }
}
