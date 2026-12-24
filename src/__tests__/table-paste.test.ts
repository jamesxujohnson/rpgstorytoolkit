import { describe, expect, it } from "vitest";
import { isTablePaste, newRecordId, parseClipboardTable, planPaste, readBool, readNumber, type PasteInput } from "../tablePaste";
import type { CollectionField, CollectionRow } from "../types";

const schema: CollectionField[] = [
  { id: "id", label: "ID", type: "string" },
  { id: "name", label: "Name", type: "string" },
  { id: "hp", label: "Max HP", type: "number" },
  { id: "boss", label: "Boss", type: "bool" },
  { id: "description", label: "Description", type: "text" },
];
const rows: CollectionRow[] = [
  { id: "r1", values: { id: "WOLF", name: "Wolf", hp: 12, boss: "false", description: "Grey." } },
  { id: "r2", values: { id: "BOG_WITCH", name: "Bog Witch", hp: 80, boss: "true", description: "" } },
];
const plan = (text: string, over: Partial<PasteInput> = {}) => planPaste({
  grid: parseClipboardTable(text), tableName: "Enemies", schema, rows,
  visibleFieldIds: schema.map((f) => f.id), visibleRowIds: rows.map((r) => r.id),
  anchor: null, freshRowIds: new Set(), makeRowId: (n) => `new${n}`, ...over,
});

describe("reading the clipboard", () => {
  it("splits cells and rows, with Excel's quoting and line endings", () => {
    expect(parseClipboardTable("a\tb\r\nc\td\r\n")).toEqual([["a", "b"], ["c", "d"]]);
    expect(parseClipboardTable('x\t"two\nlines, ""quoted"""\ty\nz\t\t')).toEqual([["x", 'two\nlines, "quoted"', "y"], ["z", "", ""]]);
    expect(parseClipboardTable('"Hey," she said\tb')).toEqual([['"Hey," she said', "b"]]);
    expect(parseClipboardTable("")).toEqual([]);
  });
  it("tells a block of cells from ordinary text", () => {
    const g = parseClipboardTable;
    expect(isTablePaste(g("just a line"), "", "name")).toBe(false);
    expect(isTablePaste(g("just a line"), "<table><td>just a line</td></table>", "name")).toBe(false);
    expect(isTablePaste(g("Mira\nTobin"), "", "name")).toBe(true);
    expect(isTablePaste(g("First line.\nSecond line."), "", "single")).toBe(false);
    expect(isTablePaste(g("First line.\nSecond line."), "", "multiline")).toBe(false);
    expect(isTablePaste(g("First\nSecond"), "<table>", "multiline")).toBe(true);
    expect(isTablePaste(g("if x:\n\treturn y"), "", "multiline")).toBe(false);
    expect(isTablePaste(g("a paragraph\nand another"), "", "none")).toBe(false);
  });
  it("reads numbers and ticks the way spreadsheets write them", () => {
    expect(["1,200", "1.234,5", "3,5", "\u22124", "50%", "2e3", ".5"].map(readNumber)).toEqual([1200, 1234.5, 3.5, -4, 50, 2000, 0.5]);
    expect(["", "12 gold", "abc", "0x10"].map(readNumber)).toEqual([null, null, null, null]);
    expect(["TRUE", "x", "WAHR", "no", "maybe"].map(readBool)).toEqual(["true", "true", "true", "false", null]);
  });
});

describe("pasting with column names", () => {
  it("adds records, matches columns by label and makes the missing ones", () => {
    const p = plan("Name\tmax hp\tWeight\tFlies\nMire Hound\t30\t45.5\tTRUE\nWolf\t1\t2\tFALSE");
    expect(p.mode).toBe("header");
    expect(p.newFields).toEqual([{ id: "weight", label: "Weight", type: "number" }, { id: "flies", label: "Flies", type: "bool" }]);
    expect(p.newRows.map((r) => r.values)).toEqual([
      { id: "MIRE_HOUND", name: "Mire Hound", hp: 30, boss: "false", description: "", weight: 45.5, flies: "true" },
      { id: "WOLF_1", name: "Wolf", hp: 1, boss: "false", description: "", weight: 2, flies: "false" },
    ]);
    expect(p.changes).toEqual([]);
  });
  it("updates the record whose ID is already there, and empty cells clear nothing", () => {
    const p = plan("ID\tName\tMax HP\tDescription\nwolf\tWolf\t15\t\nCROW\tCrow\t3\tLoud.");
    expect(p.changes).toEqual([{ rowId: "r1", fieldId: "hp", value: 15 }]);
    expect([p.changedRows, p.addedRows]).toEqual([1, 1]);
    expect(p.newRows[0].values.id).toBe("CROW");
  });
  it("keeps codes with leading zeros as text", () => {
    expect(plan("Name\tCode\nA\t007\nB\t012").newFields[0].type).toBe("string");
  });
  it("a first row that isn't column names is data", () => {
    expect(plan("Mira\t10\nTobin\t20").mode).toBe("cells");
  });
});

describe("pasting cells", () => {
  it("fills in from the focused cell and adds the rows that don't fit", () => {
    const p = plan("99\tyes\n5\tno", { anchor: { rowId: "r2", fieldId: "hp" } });
    expect(p.changes).toEqual([{ rowId: "r2", fieldId: "hp", value: 99 }]);
    expect(p.newRows).toHaveLength(1);
    expect(p.newRows[0].values).toMatchObject({ id: "ENEMIES_3", hp: 5, boss: "false" });
  });
  it("never changes the ID of a record that was already there", () => {
    const p = plan("NEW_ID\tGrey Wolf", { anchor: { rowId: "r1", fieldId: "id" } });
    expect(p.changes).toEqual([{ rowId: "r1", fieldId: "name", value: "Grey Wolf" }]);
  });
  it("a just-added empty record is filled and takes its ID from the name", () => {
    const fresh: CollectionRow = { id: "r3", values: { id: "ENEMIES_3", name: "", hp: 0, boss: "", description: "" } };
    const p = plan("Crow\nMoth", { rows: [...rows, fresh], visibleRowIds: ["r1", "r2", "r3"], anchor: { rowId: "r3", fieldId: "name" }, freshRowIds: new Set(["r3"]) });
    expect(p.changes).toEqual([{ rowId: "r3", fieldId: "name", value: "Crow" }, { rowId: "r3", fieldId: "id", value: "CROW" }]);
    expect(p.newRows.map((r) => r.values.id)).toEqual(["MOTH"]);
    expect([p.addedRows, p.changedRows]).toEqual([2, 0]);
  });
  it("follows the order on screen and counts what didn't fit", () => {
    const p = plan("lots\tyes\tx\ty", { anchor: { rowId: "r2", fieldId: "hp" }, visibleRowIds: ["r2", "r1"], visibleFieldIds: ["id", "name", "hp", "boss"] });
    expect([p.unread, p.droppedColumns]).toEqual([1, 2]);
    expect(p.changes).toEqual([]);
  });
});

describe("IDs for new records", () => {
  it("come from the name, or the table when the name can't make one", () => {
    const used = new Set(["MIRA", "MIRA_1", "ENEMIES_3"]);
    expect(newRecordId("Mira", "Enemies", 2, used)).toBe("MIRA_2");
    expect(newRecordId("3rd Guard", "Enemies", 2, used)).toBe("ENEMIES_3RD_GUARD");
    expect(newRecordId("花子", "Enemies", 2, used)).toBe("ENEMIES_3_1");
    expect(newRecordId("", "武器", 0, used)).toBe("RECORD_1");
  });
});
