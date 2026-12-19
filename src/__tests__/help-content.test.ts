import { describe, expect, it } from "vitest";
import {
  HELP_ARTICLES, HELP_CODE, searchHelp, inlinePieces, helpArticleForFormat, helpArticleForEngine,
  type HelpArticleText, type HelpBlock,
} from "../help/helpContent";
import { helpArticlesFor, HELP_LANGS } from "../help/helpText";
import en from "../help/text/en";
import { HELP_UI_TEXT } from "../help/helpMenuText";
import { LANGS } from "../i18n";

const shape = (b: HelpBlock) => ("code" in b ? "code:" + b.code : "steps" in b ? "steps" + b.steps.length : "list" in b ? "list" + b.list.length : Object.keys(b)[0]);

describe("help center content", () => {
  it("has English text for every article, and every code sample exists", () => {
    for (const a of HELP_ARTICLES) {
      const text = en[a.id];
      expect(text, a.id).toBeTruthy();
      expect(text.title.length).toBeGreaterThan(1);
      expect(text.blocks.length).toBeGreaterThan(0);
      for (const b of text.blocks) if ("code" in b) expect(HELP_CODE[b.code], b.code).toBeTruthy();
    }
    expect(Object.keys(en).sort()).toEqual(HELP_ARTICLES.map((a) => a.id).sort());
  });

  it("is translated into every app language, block for block", () => {
    expect(HELP_LANGS.sort()).toEqual(LANGS.map((l) => l.code).sort());
    for (const lang of HELP_LANGS) {
      const texts = helpArticlesFor(lang);
      for (const a of HELP_ARTICLES) {
        const tr: HelpArticleText = texts[a.id];
        expect(tr.blocks.map(shape), `${lang}/${a.id}`).toEqual(en[a.id].blocks.map(shape));
        // Feature guides are really translated, not the English fallback.
        if (lang !== "en" && a.group === "features") expect(tr.summary, `${lang}/${a.id}`).not.toBe(en[a.id].summary);
        // `code` spans and **bold** markers stay balanced.
        for (const b of tr.blocks) {
          const strs = "p" in b ? [b.p] : "tip" in b ? [b.tip] : "steps" in b ? b.steps : "list" in b ? b.list : [];
          for (const s of strs) {
            expect((s.match(/`/g) ?? []).length % 2, `${lang}/${a.id}: ${s}`).toBe(0);
            expect((s.match(/\*\*/g) ?? []).length % 2, `${lang}/${a.id}: ${s}`).toBe(0);
          }
        }
      }
    }
  });

  it("has every menu string in every language", () => {
    const keys = Object.keys(HELP_UI_TEXT.en).sort();
    for (const l of LANGS) expect(Object.keys(HELP_UI_TEXT[l.code] ?? {}).sort(), l.code).toEqual(keys);
  });

  it("searches by every word, titles first, accent-insensitive", () => {
    expect(searchHelp(en, "")).toHaveLength(HELP_ARTICLES.length);
    expect(searchHelp(en, "godot")[0]).toBe("godot");
    expect(searchHelp(en, "DataTable")[0]).toBe("unreal");
    expect(searchHelp(en, "fog war")).toContain("worldmap");
    expect(searchHelp(en, "nothing-like-this")).toEqual([]);
    expect(searchHelp(helpArticlesFor("es"), "línea")).toContain("timeline");
    expect(searchHelp(helpArticlesFor("es"), "linea")).toContain("timeline");
  });

  it("splits inline bold and code", () => {
    expect(inlinePieces("Open **File** then `tables/x.json`.")).toEqual([
      { kind: "text", text: "Open " }, { kind: "bold", text: "File" }, { kind: "text", text: " then " },
      { kind: "code", text: "tables/x.json" }, { kind: "text", text: "." },
    ]);
  });

  it("maps formats and engines to their guides", () => {
    expect(helpArticleForFormat("godot")).toBe("godot");
    expect(helpArticleForFormat("csv")).toBe("unreal");
    expect(helpArticleForFormat("md")).toBe("engine-overview");
    expect(helpArticleForEngine("rpgmaker")).toBe("rpgmaker");
    expect(helpArticleForEngine("other")).toBe("engine-overview");
    expect(helpArticleForEngine(undefined)).toBe("engine-overview");
  });
});
