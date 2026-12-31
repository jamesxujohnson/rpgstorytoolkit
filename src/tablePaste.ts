// Pasting rows copied from Google Sheets, Excel, Numbers or LibreOffice into a table, and
// the IDs new records get. Pure: it only works out a plan (new columns, new rows, changed
// cells) that App.tsx applies, so all the rules live here and are easy to test.
//
// Two ways to read a paste:
// - "header": the first row names the columns (it has ID or Name in it). Columns are matched
//   by label, missing ones are added, and a row whose ID is already in the table updates that
//   record. Everything else becomes a new record.
// - "cells": no header, so cells fill in from the focused one, like in a spreadsheet, and rows
//   past the end become new records.
// Either way an empty pasted cell never clears anything, and an existing record keeps its ID.
import type { CollectionField, CollectionRow } from "./types";
import { normalizeRecordId } from "./recordId";

/** Splits clipboard text (tabs and newlines, quoted cells may hold both) into rows. Files use
 *  it with their own separator (importFiles.ts). */
export function parseClipboardTable(text: string, sep = "\t"): string[][] {
  const src = text.replace(/\r\n?/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  const endCell = () => { row.push(cell); cell = ""; };
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' && (cell === "" || (sep !== "\t" && !cell.trim()))) {
      // A quoted cell only counts when its closing quote is followed by a separator, newline or the
      // end; otherwise it is ordinary text that happens to start with a quote.
      let j = i + 1;
      let out = "";
      let closed = false;
      while (j < src.length) {
        if (src[j] !== '"') out += src[j++];
        else if (src[j + 1] === '"') { out += '"'; j += 2; }
        else { closed = true; j++; break; }
      }
      if (closed && (j >= src.length || src[j] === sep || src[j] === "\n")) {
        cell = out;
        i = j;
        if (i >= src.length) break;
        if (src[i] === sep) endCell();
        else { endCell(); rows.push(row); row = []; }
        i++;
        continue;
      }
    }
    if (ch === sep) endCell();
    else if (ch === "\n") { endCell(); rows.push(row); row = []; }
    else cell += ch;
    i++;
  }
  if (cell !== "" || row.length) { endCell(); rows.push(row); }
  while (rows.length && rows[rows.length - 1].every((c) => !c.trim())) rows.pop();
  return rows;
}

export type PasteTarget = "id" | "name" | "single" | "multiline" | "none";

/**
 * Whether a paste is a block of cells (true) or ordinary text for the box it lands in.
 * `html` is the clipboard's HTML: spreadsheets and web tables put a <table> there.
 */
export function isTablePaste(grid: string[][], html: string, target: PasteTarget): boolean {
  const rows = grid.length;
  const cols = Math.max(0, ...grid.map((r) => r.length));
  if (rows === 0 || (rows === 1 && cols < 2)) return false;
  if (/<table[\s>]/i.test(html)) return true;
  // No cell focused: only text that clearly is a table.
  if (target === "none") return cols > 1;
  if (cols > 1) return target === "multiline" ? rows > 1 && grid.every((r) => r.length === cols) : true;
  // A plain list of lines: names (or IDs), one per record. Anywhere else it is just text.
  return target === "name" || target === "id";
}

const TRUE_WORDS = new Set(["true", "yes", "y", "x", "1", "on", "✓", "✔", "☑", "wahr", "ja", "verdadero", "sí", "si", "verdadeiro", "sim", "vrai", "oui", "真", "是", "はい", "सही", "हाँ", "نعم", "صحيح"]);
const FALSE_WORDS = new Set(["false", "no", "n", "0", "off", "✗", "✘", "☐", "falsch", "nein", "falso", "não", "nao", "faux", "non", "假", "否", "偽", "いいえ", "गलत", "नहीं", "لا", "خطأ"]);

export function readNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\u00a0\u202f ]/g, "").replace(/^\u2212/, "-");
  if (!s) return null;
  if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  else if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^[+-]?\d+,\d+$/.test(s)) s = s.replace(",", ".");
  s = s.replace(/%$/, "");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function readBool(raw: string): "true" | "false" | null {
  const s = raw.trim().toLowerCase();
  return TRUE_WORDS.has(s) ? "true" : FALSE_WORDS.has(s) ? "false" : null;
}

/** The value a pasted cell becomes in a column; null = it doesn't fit the column's type. */
function readCell(raw: string, type: CollectionField["type"]): string | number | null {
  if (type === "number") return readNumber(raw);
  if (type === "bool") return readBool(raw);
  const s = raw.replace(/\u00a0/g, " ").trim();
  return type === "text" ? s : s.replace(/\s*\n\s*/g, " ");
}

const emptyValue = (type: CollectionField["type"]): string | number => (type === "number" ? 0 : type === "bool" ? "false" : "");

function guessType(cells: string[]): CollectionField["type"] {
  const filled = cells.map((c) => c.trim()).filter(Boolean);
  if (!filled.length) return "string";
  // Leading zeros ("007") are codes, not numbers.
  if (filled.every((c) => readNumber(c) !== null && !/^[+-]?0\d/.test(c))) return "number";
  if (filled.every((c) => /^(true|false|wahr|falsch|verdadero|verdadeiro|falso|vrai|faux)$/i.test(c))) return "bool";
  return filled.some((c) => c.includes("\n") || c.length > 120) ? "text" : "string";
}

/** An ID for a new record: from its name, else "<TABLE>_<n>"; never one that's taken. */
export function newRecordId(name: string, tableName: string, rowCount: number, used: Set<string>): string {
  const prefix = normalizeRecordId(tableName) || "RECORD";
  let base = normalizeRecordId(name) || `${prefix}_${rowCount + 1}`;
  if (/^[0-9]/.test(base)) base = `${prefix}_${base}`;
  return uniqueId(base, used);
}

function uniqueId(base: string, used: Set<string>): string {
  let id = base;
  for (let n = 1; used.has(id); n++) id = `${base}_${n}`;
  return id;
}

export type CellChange = { rowId: string; fieldId: string; value: string | number };

export type PastePlan = {
  mode: "header" | "cells";
  newFields: CollectionField[];
  newRows: CollectionRow[];
  changes: CellChange[];
  addedRows: number; // records that are new to the user: newRows plus just-added empty ones it filled
  changedRows: number; // existing records that get at least one new value
  unread: number; // cells that didn't fit their column (a word in a number column)
  droppedColumns: number; // pasted columns past the table's last one
};

export type PasteInput = {
  grid: string[][];
  tableName: string;
  schema: CollectionField[];
  rows: CollectionRow[];
  visibleFieldIds: string[]; // columns on screen, in order
  visibleRowIds: string[]; // rows on screen, in order (after find / sort)
  anchor: { rowId: string; fieldId: string } | null; // the focused cell; null = add at the end
  freshRowIds: Set<string>; // records added a moment ago that still have their automatic ID
  makeRowId: (n: number) => string;
};

const labelKey = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/[\s_-]+/g, " ");
const fieldIdFor = (label: string) => label.trim().toLowerCase().replace(/\s+/g, "_");
const sameText = (a: unknown, b: unknown) => String(a ?? "").replace(/\s+/g, " ").trim() === String(b ?? "").replace(/\s+/g, " ").trim();

function readHeader(grid: string[][], schema: CollectionField[]): (CollectionField | null)[] | null {
  if (grid.length < 2) return null;
  const head = grid[0].map((c) => c.trim());
  const filled = head.filter(Boolean);
  const byKey = new Map<string, CollectionField>();
  for (const f of schema) { byKey.set(labelKey(f.id), f); }
  for (const f of schema) { byKey.set(labelKey(f.label), f); }
  const seen = new Set<string>();
  const cols = head.map((h) => {
    const f = h ? byKey.get(labelKey(h)) ?? null : null;
    if (!f || seen.has(f.id)) return null;
    seen.add(f.id);
    return f;
  });
  if (!cols.some((f) => f && (f.id === "id" || f.id === "name"))) return null;
  // Names of columns are short and don't repeat; otherwise this is a row of data.
  if (filled.some((h) => h.length > 60 || h.includes("\n")) || new Set(filled.map(labelKey)).size !== filled.length) return null;
  return cols;
}

export function planPaste(input: PasteInput): PastePlan {
  const { grid, schema, rows, anchor, freshRowIds, tableName } = input;
  const plan: PastePlan = { mode: "cells", newFields: [], newRows: [], changes: [], addedRows: 0, changedRows: 0, unread: 0, droppedColumns: 0 };
  const header = readHeader(grid, schema);
  const width = Math.max(0, ...grid.map((r) => r.length));

  // Which column each pasted column goes to.
  let columns: (CollectionField | null)[];
  let body = grid;
  if (header) {
    plan.mode = "header";
    body = grid.slice(1);
    const taken = new Set(schema.map((f) => f.id));
    columns = Array.from({ length: width }, (_, i) => {
      const known = header[i] ?? null;
      const label = (grid[0][i] ?? "").trim();
      if (known || !label) return known;
      const id = uniqueField(fieldIdFor(label), taken);
      taken.add(id);
      const field: CollectionField = { id, label, type: guessType(body.map((r) => r[i] ?? "")) };
      plan.newFields.push(field);
      return field;
    });
  } else {
    const shown = input.visibleFieldIds.map((id) => schema.find((f) => f.id === id)).filter((f): f is CollectionField => !!f);
    const wanted = anchor ? anchor.fieldId : "name";
    const start = Math.max(0, shown.findIndex((f) => f.id === wanted));
    columns = Array.from({ length: width }, (_, i) => shown[start + i] ?? null);
    plan.droppedColumns = columns.filter((c, i) => !c && body.some((r) => (r[i] ?? "").trim())).length;
  }
  body = body.filter((r) => r.some((c) => c.trim()));

  const allFields = [...schema, ...plan.newFields];
  const idCol = columns.findIndex((f) => f?.id === "id");
  const nameCol = columns.findIndex((f) => f?.id === "name");
  const used = new Set(rows.map((r) => normalizeRecordId(String(r.values["id"] ?? ""))).filter(Boolean));
  const byId = new Map(rows.map((r) => [normalizeRecordId(String(r.values["id"] ?? "")), r]));
  const touched = new Set<string>();
  const isBlank = (r: CollectionRow) =>
    freshRowIds.has(r.id) && !(r.assets?.length) && !r.descriptionRich &&
    schema.every((f) => f.id === "id" || f.type === "bool" || !r.values[f.id]);

  // Rows on screen from the focused one down. With a header the paste is a list of records,
  // so the only row it may fill is a brand-new empty one.
  const from = anchor ? input.visibleRowIds.indexOf(anchor.rowId) : -1;
  let targets = from < 0 ? [] : input.visibleRowIds.slice(from).map((id) => rows.find((r) => r.id === id)).filter((r): r is CollectionRow => !!r);
  if (header) targets = targets.filter(isBlank);
  let next = 0;

  for (const cells of body) {
    const pastedId = idCol >= 0 ? normalizeRecordId(cells[idCol] ?? "") : "";
    const pastedName = nameCol >= 0 ? (cells[nameCol] ?? "").trim() : "";
    const known = header && pastedId ? byId.get(pastedId) : undefined;
    const row = known && !touched.has(known.id) ? known : targets[next];
    if (row && row === targets[next]) next++;

    if (row) {
      touched.add(row.id);
      const wasBlank = isBlank(row);
      let changed = false;
      const set = (fieldId: string, value: string | number) => { plan.changes.push({ rowId: row.id, fieldId, value }); changed = true; };
      columns.forEach((f, i) => {
        const raw = cells[i] ?? "";
        if (!f || f.id === "id" || !raw.trim()) return;
        const value = readCell(raw, f.type);
        if (value === null) { plan.unread++; return; }
        if (!sameText(row.values[f.id], value)) set(f.id, value);
      });
      // Only a record that was just added takes a new ID: your game looks the others up by theirs.
      if (freshRowIds.has(row.id) && !row.assets?.length && (pastedId || pastedName)) {
        const own = normalizeRecordId(String(row.values["id"] ?? ""));
        used.delete(own);
        const id = pastedId ? uniqueId(pastedId, used) : newRecordId(pastedName, tableName, rows.length, used);
        used.add(id);
        if (id !== own) set("id", id);
      }
      if (changed && wasBlank) plan.addedRows++;
      else if (changed) plan.changedRows++;
      continue;
    }

    const values: Record<string, string | number> = {};
    for (const f of allFields) values[f.id] = emptyValue(f.type);
    columns.forEach((f, i) => {
      const raw = cells[i] ?? "";
      if (!f || f.id === "id" || !raw.trim()) return;
      const value = readCell(raw, f.type);
      if (value === null) plan.unread++;
      else values[f.id] = value;
    });
    const count = rows.length + plan.newRows.length;
    const id = pastedId ? uniqueId(pastedId, used) : newRecordId(String(values["name"] ?? ""), tableName, count, used);
    used.add(id);
    values["id"] = id;
    plan.addedRows++;
    plan.newRows.push({ id: input.makeRowId(count + 1), values });
  }
  return plan;
}

function uniqueField(base: string, taken: Set<string>): string {
  const b = base || "column";
  let id = b;
  for (let n = 2; taken.has(id); n++) id = `${b}_${n}`;
  return id;
}

export const planIsEmpty = (p: PastePlan) => !p.newRows.length && !p.changes.length && !p.newFields.length;
