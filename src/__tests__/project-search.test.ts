import { describe, expect, it } from "vitest";
import { collectTextSources, foldText, markParts, nearestMatch, queryTerms, searchText, snippetAround } from "../projectSearch";
import { rankQuickItems } from "../QuickOpen";
import { seed } from "./helpers";
import type { Project } from "../types";

const sourcesOf = (edit?: (p: Project) => void) => {
  const p = seed();
  edit?.(p);
  return collectTextSources(p, "Untitled");
};

describe("searching inside the project's text", () => {
  it("finds the starter project's lines in the chapter and in the dialogue", () => {
    const p = seed();
    const line = String(p.datasets![0].entries[0].result.value);
    const groups = searchText(collectTextSources(p, "Untitled"), line.toUpperCase());
    expect(groups.map((g) => g.hits[0].source.target.kind).sort()).toEqual(["doc", "line"]);
    for (const g of groups) for (const h of g.hits) expect(h.source.text.slice(h.at, h.at + h.len).toLowerCase()).toBe(line.toLowerCase());
  });

  it("searches record descriptions and text columns, but leaves names and IDs to the name search", () => {
    const src = sourcesOf((p) => {
      p.collections[0].rows[0].values["description"] = "Keeps a brass compass.";
      p.collections[0].rows[0].values["name"] = "Zanzibar";
    });
    const [g] = searchText(src, "brass compass");
    expect(g.hits[0].source.target).toMatchObject({ kind: "record", fieldId: "description" });
    expect(searchText(src, "Zanzibar")).toEqual([]);
  });

  it("ignores accents, case and curly quotes, and keeps offsets in the original text", () => {
    const src = sourcesOf((p) => { p.documents[0].content = "Élodie said it’s DÉJÀ vu."; });
    const [g] = searchText(src, "it's deja");
    const h = g.hits[0];
    expect(h.source.text.slice(h.at, h.at + h.len)).toBe("it’s DÉJÀ");
    for (const s of ["İstanbul", "한국어", "हिन्दी की", "e\u0301", "ﬁn 🗡️"]) expect(foldText(s)).toHaveLength(s.length);
  });

  it("falls back to paragraphs holding every word when the phrase is nowhere", () => {
    const src = sourcesOf((p) => { p.documents[0].content = "The lantern is out.\n\nShe hid the silver key under the old lantern."; });
    const groups = searchText(src, "lantern silver");
    expect(groups).toHaveLength(1);
    expect(groups[0].hits).toHaveLength(1);
    expect(groups[0].hits[0].source.text.slice(groups[0].hits[0].at)).toMatch(/^silver key/);
  });

  it("waits for two letters, except for a character that is a word", () => {
    const src = sourcesOf((p) => { p.documents[0].content = "a 剑 b"; });
    expect(searchText(src, "a")).toEqual([]);
    expect(searchText(src, "剑")).toHaveLength(1);
  });

  it("counts the same word twice in a sentence as one passage", () => {
    const src = sourcesOf((p) => { p.documents[0].content = `Key by key.\nkey ${"x".repeat(90)} key`; });
    expect(searchText(src, "key")[0].hits.map((h) => h.at)).toEqual([0, 12, 107]);
  });

  it("cuts a one-line snippet and marks the match", () => {
    const text = "First line.\n" + "word ".repeat(40) + "the ember glows " + "tail ".repeat(60);
    const at = text.indexOf("ember");
    const s = snippetAround(text, at, 5);
    expect(s.startsWith("…")).toBe(true);
    expect(s.endsWith("…")).toBe(true);
    expect(s).not.toContain("\n");
    expect(markParts(s, queryTerms("Ember")).filter((p) => p.hit).map((p) => p.text)).toEqual(["ember"]);
    expect(markParts("old lantern, silver", queryTerms("silver lantern")).filter((p) => p.hit).map((p) => p.text)).toEqual(["lantern", "silver"]);
  });

  it("finds the passage again when the text has moved", () => {
    expect(nearestMatch("one key, two key, three key", "key", 13)).toBe(13);
    expect(nearestMatch("XX one key", "Key", 4)).toBe(7);
    expect(nearestMatch("nothing here", "key", 0)).toBe(-1);
  });

  it("finds names without their accents", () => {
    const item = { key: "r", group: "record" as const, label: "Élodie", onOpen: () => {} };
    expect(rankQuickItems([item], "elod")).toEqual([item]);
  });
});
