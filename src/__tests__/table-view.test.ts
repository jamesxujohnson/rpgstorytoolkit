import { describe, expect, it } from "vitest";
import { canReorder, foldText, rowMatches, visibleRows } from "../tableView";
import type { CollectionField, CollectionRow } from "../types";

const fields: CollectionField[] = [
  { id: "id", label: "ID", type: "string" },
  { id: "name", label: "Name", type: "string" },
  { id: "level", label: "Level", type: "number" },
  { id: "boss", label: "Boss", type: "bool" },
];
const row = (id: string, name: string, level: number | string, boss = "false"): CollectionRow => ({ id: `r_${id}`, values: { id, name, level, boss } });
const rows = [row("ELEA", "Éléa", 10), row("ORC_2", "Orc", 2, "true"), row("ORC_10", "Orc chief", ""), row("ZED", "Zed", 9)];

describe("table view", () => {
  it("folds case and accents", () => {
    expect(foldText("Éléa")).toBe("elea");
  });
  it("finds rows by every word, in any visible column", () => {
    expect(rowMatches(rows[0], fields, "elea")).toBe(true);
    expect(visibleRows(rows, fields, { query: "orc chief", sort: null }).map((r) => r.values.id)).toEqual(["ORC_10"]);
    expect(visibleRows(rows, fields, { query: "true", sort: null })).toHaveLength(0); // bool cells aren't searched
  });
  it("sorts numbers as numbers, keeps empties last and ties stable", () => {
    const asc = visibleRows(rows, fields, { query: "", sort: { fieldId: "level", dir: "asc" } });
    expect(asc.map((r) => r.values.id)).toEqual(["ORC_2", "ZED", "ELEA", "ORC_10"]);
    const desc = visibleRows(rows, fields, { query: "", sort: { fieldId: "level", dir: "desc" } });
    expect(desc.map((r) => r.values.id)).toEqual(["ELEA", "ZED", "ORC_2", "ORC_10"]);
    const ids = visibleRows(rows, fields, { query: "", sort: { fieldId: "id", dir: "asc" } });
    expect(ids.map((r) => r.values.id)).toEqual(["ELEA", "ORC_2", "ORC_10", "ZED"]);
  });
  it("never changes the input order and only allows dragging when unfiltered and unsorted", () => {
    const before = rows.map((r) => r.id);
    visibleRows(rows, fields, { query: "", sort: { fieldId: "name", dir: "desc" } });
    expect(rows.map((r) => r.id)).toEqual(before);
    expect(canReorder({ query: "", sort: null })).toBe(true);
    expect(canReorder({ query: " x", sort: null })).toBe(false);
    expect(canReorder({ query: "", sort: { fieldId: "id", dir: "asc" } })).toBe(false);
  });
});
