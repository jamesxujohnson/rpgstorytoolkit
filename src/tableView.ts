// Pure helpers for the table view's find box and column sort. View only: nothing here
// changes the saved row order, so engine files (tables/*.json) are never affected.
import type { CollectionField, CollectionRow } from "./types";

export type TableSort = { fieldId: string; dir: "asc" | "desc" };
export type TableViewState = { query: string; sort: TableSort | null };

export const EMPTY_TABLE_VIEW: TableViewState = { query: "", sort: null };

/** Lower case, accents stripped, so "eléa" finds "Elea" and the other way round. */
export function foldText(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function cellText(row: CollectionRow, field: CollectionField): string {
  if (field.type === "bool") return "";
  const v = row.values[field.id];
  return v === undefined || v === null ? "" : String(v);
}

/** True when every word of the query appears in some visible value of the row. */
export function rowMatches(row: CollectionRow, fields: CollectionField[], query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = foldText(fields.map((f) => cellText(row, f)).join("\n"));
  return words.every((w) => hay.includes(w));
}

function compareValues(a: string | number | undefined, b: string | number | undefined, type: CollectionField["type"]): number {
  const emptyA = a === undefined || a === null || a === "";
  const emptyB = b === undefined || b === null || b === "";
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1;
  if (type === "number") {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  }
  if (type === "bool") {
    const ba = String(a) === "true" ? 1 : 0;
    const bb = String(b) === "true" ? 1 : 0;
    return bb - ba; // ticked first
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

/**
 * The rows to show: filtered by the find box, then sorted by one column (stable, so rows
 * that tie keep their saved order; empty values always go last, whichever direction).
 */
export function visibleRows(rows: CollectionRow[], fields: CollectionField[], view: TableViewState): CollectionRow[] {
  let out = view.query.trim() ? rows.filter((r) => rowMatches(r, fields, view.query)) : rows;
  const sort = view.sort;
  const field = sort ? fields.find((f) => f.id === sort.fieldId) : undefined;
  if (sort && field) {
    const sign = sort.dir === "desc" ? -1 : 1;
    out = out
      .map((r, i) => ({ r, i }))
      .sort((x, y) => {
        const a = x.r.values[field.id];
        const b = y.r.values[field.id];
        const ea = a === undefined || a === null || a === "";
        const eb = b === undefined || b === null || b === "";
        if (ea || eb) return ea === eb ? x.i - y.i : ea ? 1 : -1;
        return sign * compareValues(a, b, field.type) || x.i - y.i;
      })
      .map((x) => x.r);
  }
  return out;
}

/** Rows can be dragged into a new order only when the view shows them all, in saved order. */
export function canReorder(view: TableViewState): boolean {
  return !view.query.trim() && !view.sort;
}

/** Preset table colours offered in the colour popover (the custom picker covers the rest). */
export const TABLE_COLOR_PRESETS = [
  "#e5484d", "#f76b15", "#ffc53d", "#46a758", "#12a594", "#0090ff",
  "#3e63dd", "#8e4ec6", "#d6409f", "#a18072", "#8b8d98", "#5b5bd6",
];
