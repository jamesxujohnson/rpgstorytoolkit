import { describe, expect, it } from "vitest";
import { cycleTab, fromLinkItems, pickerRows, recKey, scoreRecord, suggestForText, type PickerRecord } from "../editor/recordPickerLogic";
import { deriveTextAndLinks, markdownToRich, richToMarkdown } from "../mcp/richText";
import { migrateDocToChips } from "../editor/linkEngine";
import { richContentToMarkdown } from "../platform/docMarkdown";

const { records, tables } = fromLinkItems([
  { collectionId: "chars", collectionName: "Characters", entityId: "c1", displayId: "ARIA", label: "Aria", summary: "Warrior" },
  { collectionId: "chars", collectionName: "Characters", entityId: "c2", displayId: "THERON", label: "Theron" },
  { collectionId: "chars", collectionName: "Characters", entityId: "c3", displayId: "VESK", label: "Vesk" },
  { collectionId: "chars", collectionName: "Characters", entityId: "c4", displayId: "MIRA", label: "Mira" },
  { collectionId: "chars", collectionName: "Characters", entityId: "c5", displayId: "OLD_TOM", label: "Old Tom" },
  { collectionId: "locs", collectionName: "Locations", entityId: "l1", displayId: "EMBERFALL", label: "Emberfall" },
  { collectionId: "items", collectionName: "Items", entityId: "i1", displayId: "EMBER_BLADE", label: "Ember Blade" },
]);
const labels = (rows: ReturnType<typeof pickerRows>["rows"]) =>
  rows.map((r) => (r.kind === "rec" ? r.rec.label : r.kind === "head" ? `#${r.group === "table" ? r.table?.name : r.group}` : r.kind === "more" ? `more:${r.table.name}` : `+${r.table.name}`));

describe("record picker", () => {
  it("groups every table with no query, 4 records each and a Show all row", () => {
    const out = pickerRows({ records, tables, query: "", tab: "all" });
    expect(labels(out.rows)).toEqual([
      "#Characters", "Aria", "Theron", "Vesk", "Mira", "more:Characters",
      "#Locations", "Emberfall",
      "#Items", "Ember Blade",
    ]);
    expect(out.counts).toEqual({ chars: 5, locs: 1, items: 1 });
  });

  it("puts suggested, recent and used-here records first, once each", () => {
    const out = pickerRows({ records, tables, query: "", tab: "all", suggest: [recKey(records[6])], recent: [recKey(records[6]), recKey(records[5])], context: [recKey(records[0])] });
    expect(labels(out.rows).slice(0, 7)).toEqual(["#suggested", "Ember Blade", "#recent", "Emberfall", "#context", "Aria", "#Characters"]);
    expect(labels(out.rows).filter((l) => l === "Aria")).toHaveLength(1);
  });

  it("searches across tables, name first, and offers to create a missing record", () => {
    const out = pickerRows({ records, tables, query: "ember", tab: "all", canCreate: true });
    expect(labels(out.rows)).toEqual(["Emberfall", "Ember Blade", "+Locations", "+Characters", "+Items"]);
    expect(out.rows[0].kind === "rec" && out.rows[0].match).toEqual([0, 5]);
    // An exact name: no create rows.
    expect(labels(pickerRows({ records, tables, query: "aria", tab: "all", canCreate: true }).rows)).toEqual(["Aria"]);
    // Table names and summaries match too ("/loc" lists Locations, "warrior" finds Aria).
    expect(labels(pickerRows({ records, tables, query: "loc", tab: "all" }).rows)).toEqual(["Emberfall"]);
    expect(labels(pickerRows({ records, tables, query: "warrior", tab: "all" }).rows)).toEqual(["Aria"]);
  });

  it("suggests the table this text already links to most when creating", () => {
    const out = pickerRows({ records, tables, query: "Lumen", tab: "all", canCreate: true, context: ["items:i1", "items:i1", "chars:c1"] });
    const creates = out.rows.filter((r) => r.kind === "create");
    expect(creates.map((r) => r.kind === "create" && [r.table.name, r.suggested])).toEqual([["Items", true], ["Characters", false], ["Locations", false]]);
  });

  it("a table tab lists only that table, and Tab cycles tabs", () => {
    expect(labels(pickerRows({ records, tables, query: "", tab: "locs" }).rows)).toEqual(["#Locations", "Emberfall"]);
    expect(cycleTab(tables, "all", 1)).toBe("chars");
    expect(cycleTab(tables, "items", 1)).toBe("all");
    expect(cycleTab(tables, "all", -1)).toBe("items");
  });

  it("scores and suggests by words", () => {
    const tom = records.find((r) => r.label === "Old Tom") as PickerRecord;
    expect(scoreRecord(tom, "tom")).toBeGreaterThan(scoreRecord(tom, "characters"));
    expect(scoreRecord(tom, "zzz")).toBe(0);
    expect(suggestForText(records, "the blade")).toEqual(["items:i1"]); // "the" isn't Theron
    expect(suggestForText(records, "the blades")[0]).toBe("items:i1");
    expect(suggestForText(records, "a")).toEqual([]);
  });
});

// Lists: the app's editor, the MCP tools and the vault Markdown must agree on offsets
// (Lexical puts "\n\n" between list items).
describe("lists keep link offsets right", () => {
  const ARIA = { collection: { id: "chars", name: "Characters" }, row: { id: "c1", values: { id: "ARIA", name: "Aria" } } };
  const md = "Before\n\n- one\n- [Aria](record:Characters#ARIA) two\n1. first\n\nAfter";
  const { state } = markdownToRich(md, () => ARIA as never, () => "#f00");

  it("Markdown lines become list blocks and back", () => {
    expect(state.root.children.map((b: { type: string; listType?: string }) => b.listType ?? b.type)).toEqual(["paragraph", "bullet", "number", "paragraph"]);
    expect(richToMarkdown(state, () => "Characters#ARIA")).toBe(md.replace("1. first", "\n1. first"));
  });

  it("MCP and the editor derive the same text and links", () => {
    const mcp = deriveTextAndLinks(state, "d1");
    expect(mcp.content).toBe("Before\n\none\n\nAria two\n\nfirst\n\nAfter");
    expect(mcp.content.slice(mcp.links[0].start, mcp.links[0].end)).toBe("Aria");
    const app = migrateDocToChips({ id: "d1", title: "x", content: "", richContent: JSON.stringify(state), entityLinks: [] } as never, () => "Aria");
    expect(app.content).toBe(mcp.content);
    expect(app.entityLinks.map((l) => [l.start, l.end])).toEqual(mcp.links.map((l) => [l.start, l.end]));
  });

  it("vault Markdown links the right words after lists and a divider", () => {
    const withRule = markdownToRich("- one\n- two\n\n---\n\nSee [Aria](record:Characters#ARIA).", () => ARIA as never, () => "#f00").state;
    const { content, links } = deriveTextAndLinks(withRule, "d2");
    expect(content).toBe("one\n\ntwo\n\n\nSee Aria.");
    const md = richContentToMarkdown(JSON.stringify(withRule), links, () => ({ path: "../tables/characters.json", anchor: "ARIA" }));
    expect(md).toContain("[Aria](../tables/characters.json#ARIA)");
  });
});
