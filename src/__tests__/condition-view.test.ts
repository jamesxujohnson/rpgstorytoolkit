import { describe, it, expect } from "vitest";
import { groupBlocks, groupSections, defaultGroupDepth, entryMatches, nextBlockFields, sameAsAbove } from "../conditionView";
import type { DatasetEntry, DatasetFieldDef } from "../types";

const defs: DatasetFieldDef[] = [
  { id: "ACT", label: "Act", type: "number" },
  { id: "STAGE", label: "Stage", type: "number" },
  { id: "INT", label: "Interaction", type: "number" },
  { id: "DONE", label: "Quest done", type: "bool" },
];
let n = 0;
const e = (who: string, act: number, stage: number, int: number, text: string): DatasetEntry => ({
  id: `e${n++}`, subjectCollectionId: "chars", subjectEntityId: who,
  fields: { ACT: act, STAGE: stage, INT: int, DONE: "false" }, result: { kind: "text", value: text },
});

const entries = [
  e("aria", 1, 1, 1, "The road is long."),
  e("aria", 1, 1, 1, "Stay close."),
  e("theron", 1, 1, 2, "You're late."),
  e("vesk", 1, 2, 1, "Coin first."),
];

describe("conditions editor helpers", () => {
  it("groups consecutive lines with the same speaker and values into blocks", () => {
    const blocks = groupBlocks(entries, defs);
    expect(blocks.map((b) => b.entries.length)).toEqual([2, 1, 1]);
  });

  it("puts blocks under headings made of the first fields", () => {
    const sections = groupSections(groupBlocks(entries, defs), defs, 2);
    expect(sections.map((s) => s.values)).toEqual([[1, 1], [1, 2]]);
    expect(sections.map((s) => s.lines)).toEqual([3, 1]);
    expect(groupSections(groupBlocks(entries, defs), defs, 0)).toHaveLength(1);
  });

  it("chooses heading depth from the number of fields", () => {
    expect(defaultGroupDepth(defs)).toBe(2);
    expect(defaultGroupDepth(defs.slice(0, 2))).toBe(1);
    expect(defaultGroupDepth([])).toBe(0);
  });

  it("filters by text, speaker name and speaker", () => {
    expect(entryMatches(entries[0], "ROAD", "")).toBe(true);
    expect(entryMatches(entries[0], "late", "")).toBe(false);
    expect(entryMatches(entries[0], "aria", "", "Aria")).toBe(true);
    expect(entryMatches(entries[2], "", "chars|aria")).toBe(false);
  });

  it("starts a new block at the next number of the last number field", () => {
    expect(nextBlockFields(defs, entries[3].fields)).toEqual({ ACT: 1, STAGE: 2, INT: 2, DONE: "false" });
    const strOnly: DatasetFieldDef[] = [{ id: "MOOD", label: "Mood", type: "string" }];
    expect(nextBlockFields(strOnly, { MOOD: "calm" })).toEqual({ MOOD: "calm" });
  });

  it("marks grid cells that repeat the row above", () => {
    expect(sameAsAbove(entries[0], entries[1], "subject")).toBe(true);
    expect(sameAsAbove(entries[1], entries[2], "subject")).toBe(false);
    expect(sameAsAbove(entries[1], entries[2], "STAGE")).toBe(true);
    expect(sameAsAbove(undefined, entries[0], "ACT")).toBe(false);
  });
});
