// Pure logic of the record picker (the "/" menu and every other place that links text
// to a record): which rows to show for a query and table tab, in what order. No React,
// so Vitest covers it (record-picker.test.ts).

export type PickerRecord = {
  collectionId: string;
  collectionName: string;
  color?: string;
  entityId: string; // internal row id
  displayId?: string; // the user-facing ID
  label: string; // name, ID fallback
  summary?: string; // a short line about the record (first field value / description)
};

export type PickerTable = { id: string; name: string; color?: string };

export type PickerGroup = "suggested" | "recent" | "context" | "table";

export type PickerRow =
  | { kind: "head"; key: string; group: PickerGroup; table?: PickerTable; count?: number }
  | { kind: "rec"; key: string; rec: PickerRecord; match?: [number, number] }
  | { kind: "more"; key: string; table: PickerTable; count: number }
  | { kind: "create"; key: string; table: PickerTable; name: string; suggested: boolean };

export const recKey = (r: { collectionId: string; entityId: string }) => `${r.collectionId}:${r.entityId}`;

export const isSelectable = (r: PickerRow) => r.kind === "rec" || r.kind === "more" || r.kind === "create";

const PER_TABLE = 4; // records per table in the "All" tab before "Show all"
const MAX_RESULTS = 40;
const MAX_TAB = 300;

const words = (s: string) => s.toLowerCase().split(/[\s_\-()[\].,:;'"’/]+/).filter(Boolean);

/** How well a record matches the query (0 = not at all). Name and ID first, then the
 *  table name ("/loc" lists Locations) and the summary. Several words must all match. */
export function scoreRecord(r: PickerRecord, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const name = r.label.toLowerCase();
  const id = (r.displayId ?? "").toLowerCase();
  const table = r.collectionName.toLowerCase();
  const summary = (r.summary ?? "").toLowerCase();
  if (name === q || id === q) return 100;
  if (name.startsWith(q)) return 80;
  if (id.startsWith(q)) return 70;
  if (words(name).some((w) => w.startsWith(q))) return 60;
  if (name.includes(q)) return 45;
  if (id.includes(q)) return 35;
  const qs = words(q);
  if (qs.length > 1) {
    const hay = `${name} ${id} ${table} ${summary}`;
    if (qs.every((w) => hay.includes(w))) return 25 + (qs.every((w) => name.includes(w)) ? 15 : 0);
  }
  if (table.startsWith(q)) return 12;
  if (summary.includes(q)) return 8;
  return 0;
}

/** Where the query appears in the record's name, for highlighting. */
export function matchRange(label: string, query: string): [number, number] | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const i = label.toLowerCase().indexOf(q);
  return i >= 0 ? [i, i + q.length] : undefined;
}

export type PickerInput = {
  records: PickerRecord[];
  tables: PickerTable[];
  query: string;
  tab: string; // "all" or a table id
  recent?: string[]; // recKey()s, most recent first
  context?: string[]; // records already linked here
  suggest?: string[]; // e.g. records whose names share a word with the selected text
  canCreate?: boolean;
};

export type PickerOutput = { rows: PickerRow[]; counts: Record<string, number>; total: number };

export function pickerRows(input: PickerInput): PickerOutput {
  const { records, tables, tab, canCreate } = input;
  const query = input.query.trim();
  const tableById = new Map(tables.map((t) => [t.id, t]));
  const inTab = (r: PickerRecord) => tab === "all" || r.collectionId === tab;
  const rows: PickerRow[] = [];
  const counts: Record<string, number> = {};

  if (query) {
    const scored = records
      .map((rec) => ({ rec, s: scoreRecord(rec, query) }))
      .filter((x) => x.s > 0);
    for (const x of scored) counts[x.rec.collectionId] = (counts[x.rec.collectionId] ?? 0) + 1;
    const hits = scored.filter((x) => inTab(x.rec));
    // Best first; ties keep table order, then name.
    const order = new Map(tables.map((t, i) => [t.id, i]));
    hits.sort((a, b) => b.s - a.s || (order.get(a.rec.collectionId) ?? 0) - (order.get(b.rec.collectionId) ?? 0) || a.rec.label.localeCompare(b.rec.label));
    for (const { rec } of hits.slice(0, MAX_RESULTS)) rows.push({ kind: "rec", key: recKey(rec), rec, match: matchRange(rec.label, query) });

    const exact = records.some((r) => inTab(r) && (r.label.trim().toLowerCase() === query.toLowerCase()));
    if (canCreate && !exact) {
      const targets = tab === "all" ? tables : tables.filter((t) => t.id === tab);
      // Suggest the table this text links to most (else the best hit's, else the first).
      const ctx = (input.context ?? []).map((k) => k.split(":")[0]);
      const tally = new Map<string, number>();
      for (const c of ctx) tally.set(c, (tally.get(c) ?? 0) + 1);
      const best = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? hits[0]?.rec.collectionId ?? targets[0]?.id;
      const sorted = [...targets].sort((a, b) => (a.id === best ? -1 : b.id === best ? 1 : 0));
      sorted.forEach((t, i) => rows.push({ kind: "create", key: `create:${t.id}`, table: t, name: query, suggested: i === 0 && targets.length > 1 }));
    }
    return { rows, counts, total: scored.length };
  }

  for (const r of records) counts[r.collectionId] = (counts[r.collectionId] ?? 0) + 1;
  const byKey = new Map(records.map((r) => [recKey(r), r]));

  if (tab !== "all") {
    const t = tableById.get(tab);
    const list = records.filter(inTab);
    if (t) rows.push({ kind: "head", key: `head:${t.id}`, group: "table", table: t, count: list.length });
    for (const rec of list.slice(0, MAX_TAB)) rows.push({ kind: "rec", key: recKey(rec), rec });
    return { rows, counts, total: records.length };
  }

  const shown = new Set<string>();
  const addGroup = (group: PickerGroup, keys: string[] | undefined, max: number) => {
    const recs = (keys ?? []).map((k) => byKey.get(k)).filter((r): r is PickerRecord => !!r && !shown.has(recKey(r))).slice(0, max);
    if (!recs.length) return;
    rows.push({ kind: "head", key: `head:${group}`, group });
    for (const rec of recs) { shown.add(recKey(rec)); rows.push({ kind: "rec", key: `${group}:${recKey(rec)}`, rec }); }
  };
  addGroup("suggested", input.suggest, 4);
  addGroup("recent", input.recent, 3);
  addGroup("context", input.context, 3);

  for (const t of tables) {
    const list = records.filter((r) => r.collectionId === t.id && !shown.has(recKey(r)));
    if (!list.length) continue;
    rows.push({ kind: "head", key: `head:${t.id}`, group: "table", table: t, count: counts[t.id] ?? 0 });
    for (const rec of list.slice(0, PER_TABLE)) rows.push({ kind: "rec", key: recKey(rec), rec });
    if (list.length > PER_TABLE) rows.push({ kind: "more", key: `more:${t.id}`, table: t, count: counts[t.id] ?? list.length });
  }
  return { rows, counts, total: records.length };
}

/** Records whose name shares a word (3+ letters) with the selected text, best first:
 *  "the warm blade" suggests "Ember Blade". */
export function suggestForText(records: PickerRecord[], text: string): string[] {
  const ws = words(text).filter((w) => w.length >= 3);
  if (!ws.length) return [];
  return records
    .map((r) => {
      const name = words(r.label);
      const hits = ws.filter((w) => name.some((n) => n === w || (w.length >= 4 && n.startsWith(w)) || (n.length >= 4 && w.startsWith(n))));
      return { k: recKey(r), s: hits.length / Math.max(1, name.length) + hits.length };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.k);
}

/** The next / previous tab id ("all", then each table). */
export function cycleTab(tables: PickerTable[], tab: string, dir: 1 | -1): string {
  const ids = ["all", ...tables.map((t) => t.id)];
  const i = Math.max(0, ids.indexOf(tab));
  return ids[(i + dir + ids.length) % ids.length];
}

// Recently linked records (this browser), most recent first.
const RECENT_KEY = "rpgst_recent_links";
export function readRecentLinks(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { return []; }
}
export function pushRecentLink(key: string): string[] {
  const next = [key, ...readRecentLinks().filter((k) => k !== key)].slice(0, 12);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

/** The editors' link items (SlashEntityItem) as picker records + tables (in first-seen order). */
export type LinkItemLike = {
  collectionId: string; collectionName: string; collectionColor?: string;
  entityId: string; displayId?: string; label: string; summary?: string;
};
export function fromLinkItems(items: LinkItemLike[]): { records: PickerRecord[]; tables: PickerTable[] } {
  const tables: PickerTable[] = [];
  const seen = new Set<string>();
  const records = items.map((it) => {
    if (!seen.has(it.collectionId)) {
      seen.add(it.collectionId);
      tables.push({ id: it.collectionId, name: it.collectionName, color: it.collectionColor });
    }
    return {
      collectionId: it.collectionId, collectionName: it.collectionName, color: it.collectionColor,
      entityId: it.entityId, displayId: it.displayId, label: it.label || it.displayId || it.entityId, summary: it.summary,
    };
  });
  return { records, tables };
}
