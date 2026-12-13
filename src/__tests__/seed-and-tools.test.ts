import { describe, expect, it } from "vitest";
import { createSeedProject } from "../platform/seedProject";
import { seed, tool } from "./helpers";

const LANGS = ["en", "zh", "es", "de", "pt", "hi", "ar", "ja"];

describe("starter project", () => {
  it.each(LANGS)("builds in %s with link offsets that point at the right words", (lang) => {
    const p = createSeedProject(undefined, "developer", lang);
    expect(p.documents.length).toBeGreaterThanOrEqual(2);
    expect(p.collections.length).toBeGreaterThanOrEqual(3);
    for (const d of p.documents) {
      for (const l of d.entityLinks ?? []) {
        expect(l.start).toBeGreaterThanOrEqual(0);
        expect(l.end).toBeGreaterThan(l.start);
        expect(l.end).toBeLessThanOrEqual(d.content.length);
        const col = p.collections.find((c) => c.id === l.collectionId);
        expect(col, `link in ${d.title} points at a missing table`).toBeTruthy();
        expect(col!.rows.some((r) => r.id === l.entityId), `link in ${d.title} points at a missing record`).toBe(true);
      }
    }
  });
});

describe("AI assistant (MCP) tools", () => {
  it("creates a document that reads back the same, with a working record link", () => {
    const p0 = seed();
    const chars = p0.collections.find((c) => c.rows.some((r) => String(r.values.id) === "ARIA"))!;
    const md = `# Heading\n\nMeet [Aria](record:${chars.name}#ARIA) at the gate.`;
    const r = tool(p0, "create_document", { title: "Test doc", folder: "Story/Act 1", markdown: md });
    const p = r.project!;
    const doc = p.documents.find((d) => d.title === "Test doc")!;
    expect(doc.folderPath).toEqual(["Story", "Act 1"]);
    expect(doc.entityLinks).toHaveLength(1);
    const l = doc.entityLinks[0];
    expect(doc.content.slice(l.start, l.end)).toBe("Aria");
    const back = tool(p, "read_document", { document: "Story/Act 1/Test doc" }).text;
    expect(back).toContain("# Heading");
    expect(back).toContain(`(record:${chars.name}#ARIA)`);
    // The original is untouched (tools work on a copy).
    expect(p0.documents.some((d) => d.title === "Test doc")).toBe(false);
  });

  it("refuses a duplicate document title", () => {
    const p = tool(seed(), "create_document", { title: "Dup" }).project!;
    expect(() => tool(p, "create_document", { title: "Dup" })).toThrow(/already exists/);
  });

  it("renaming a record's ID relabels links and keeps them pointing at it", () => {
    const p0 = seed();
    const chars = p0.collections.find((c) => c.rows.some((r) => String(r.values.id) === "ARIA"))!;
    const aria = chars.rows.find((r) => String(r.values.id) === "ARIA")!;
    const linksBefore = p0.documents.flatMap((d) => d.entityLinks ?? []).filter((l) => l.entityId === aria.id).length;
    expect(linksBefore).toBeGreaterThan(0);
    const p = tool(p0, "upsert_records", { table: chars.name, records: [{ record: "ARIA", values: { ID: "aria queen" } }] }).project!;
    const row = p.collections.find((c) => c.id === chars.id)!.rows.find((r) => r.id === aria.id)!;
    expect(row.values.id).toBe("ARIA_QUEEN");
    const linksAfter = p.documents.flatMap((d) => d.entityLinks ?? []).filter((l) => l.entityId === aria.id).length;
    expect(linksAfter).toBe(linksBefore);
    expect(tool(p, "get_record", { record: "ARIA_QUEEN" }).text).toMatch(/Linked from: document/);
  });

  it("deleting a record removes links to it", () => {
    const p0 = seed();
    const chars = p0.collections.find((c) => c.rows.some((r) => String(r.values.id) === "ARIA"))!;
    const aria = chars.rows.find((r) => String(r.values.id) === "ARIA")!;
    const p = tool(p0, "delete_records", { table: chars.name, records: ["ARIA"] }).project!;
    expect(p.collections.find((c) => c.id === chars.id)!.rows.some((r) => r.id === aria.id)).toBe(false);
    expect(p.documents.flatMap((d) => d.entityLinks ?? []).some((l) => l.entityId === aria.id)).toBe(false);
  });
});
