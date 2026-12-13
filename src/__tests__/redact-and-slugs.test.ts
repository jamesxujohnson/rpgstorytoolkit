import { describe, expect, it } from "vitest";
import { REDACT_CHAR, REDACT_FORMAT, redactForWiki } from "../wiki/redact";
import { parseTitlePath, toSlug } from "../platform/slugify";

const text = (t: string, format = 0) => ({ type: "text", text: t, format, detail: 0, mode: "normal", style: "", version: 1 });
const state = (...children: unknown[]) =>
  JSON.stringify({ root: { type: "root", version: 1, children: [{ type: "paragraph", version: 1, children }] } });

describe("redacted text never reaches the public wiki", () => {
  it("masks the secret and keeps the rest", () => {
    const rich = state(text("The king is "), text("secretly a dragon", REDACT_FORMAT), text(" and rules well."));
    const content = "The king is secretly a dragon and rules well.";
    const out = redactForWiki(rich, content, []);
    expect(out.redactedCount).toBe(1);
    expect(out.content).not.toContain("dragon");
    expect(out.richContent).not.toContain("dragon");
    expect(out.content).toContain(REDACT_CHAR);
    expect(out.content.startsWith("The king is ")).toBe(true);
    expect(out.content.endsWith(" and rules well.")).toBe(true);
  });

  it("leaves a document without redactions alone", () => {
    const rich = state(text("Nothing hidden here."));
    const out = redactForWiki(rich, "Nothing hidden here.", []);
    expect(out.redactedCount).toBe(0);
    expect(out.content).toBe("Nothing hidden here.");
  });

  it("moves a link that comes after a redaction to its new place", () => {
    const rich = state(text("abc", REDACT_FORMAT), text(" then Aria"));
    const content = "abc then Aria";
    const link = { id: "l1", docId: "d", collectionId: "c", entityId: "e", start: 9, end: 13 };
    const out = redactForWiki(rich, content, [link]);
    const l = out.entityLinks[0];
    expect(out.content.slice(l.start, l.end)).toBe("Aria");
  });
});

describe("vault file names", () => {
  it("keeps the ASCII rule for Latin names", () => {
    expect(toSlug("The Road to Emberfall")).toBe("the_road_to_emberfall");
    expect(toSlug("  Café  Noir! ")).toBe("caf_noir");
  });
  it("keeps non-Latin names distinct instead of all becoming 'untitled'", () => {
    expect(toSlug("角色")).toBe("角色");
    expect(toSlug("地点")).not.toBe(toSlug("角色"));
    expect(toSlug("")).toBe("untitled");
  });
  it("parses Folder: Title shortcuts", () => {
    expect(parseTitlePath("Story: Chapter 1")).toEqual({ folderPath: ["Story"], name: "Chapter 1" });
    expect(parseTitlePath("Chapter 1")).toEqual({ folderPath: [], name: "Chapter 1" });
  });
});
