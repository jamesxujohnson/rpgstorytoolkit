// The RPG Story Toolkit MCP tools: pure functions over a Project, shared by the
// desktop (local vault) server and the web (account) server. No Tauri / Supabase /
// React / DOM imports here: the same code runs in Node and on Vercel's edge runtime.
//
// Each tool reads or edits a copy of the project the way the app would: record links
// are chips that follow renames, record IDs are normalised and unique, a renamed
// record's linked text updates everywhere, and deleting something also removes the
// pins / timeline entries / condition references that pointed at it.
import type {
  Collection, CollectionField, CollectionRow, Dataset, DatasetEntry, DatasetFieldDef, DatasetResult, Document, EntityLink, Id, Project,
} from "../types";
import { colVaultSegments } from "../platform/slugify";
import {
  deriveTextAndLinks, ensureChips, linkPhrase, markdownToRich, parseRich, recordKey, recordLabel, recordRef, relabelChips,
  replaceInRich, richHasChips, richToMarkdown, serializeRich, unlinkRecord, type RecordRef, type RefResolver,
} from "./richText";

export type ToolPlatform = "desktop" | "web";

export interface ToolContext {
  platform: ToolPlatform;
}

export interface ToolResult {
  text: string;
  // Set by tools that changed the project: the edited copy + a one-line summary.
  project?: Project;
  summary?: string;
}

export class ToolError extends Error {}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnly: boolean;
  destructive?: boolean;
  run: (p: Project, args: any, ctx: ToolContext) => ToolResult;
}

// ── Lookup helpers ───────────────────────────────────────────────────────────

const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();
const folderStr = (fp?: string[]) => (fp ?? []).join("/");
const pathOf = (fp: string[] | undefined, leaf: string) => [...(fp ?? []), leaf].join("/");

const parseFolder = (v: unknown): string[] => {
  if (Array.isArray(v)) return v.map((s) => String(s).trim()).filter(Boolean);
  return String(v ?? "").split("/").map((s) => s.trim()).filter(Boolean);
};

export function normalizeRecordId(raw: string): string {
  return String(raw ?? "")
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

function findTable(p: Project, ref: unknown): Collection {
  const r = norm(ref);
  if (!r) throw new ToolError("Name a table.");
  const hit =
    p.collections.find((c) => c.id === ref) ??
    p.collections.find((c) => norm(c.name) === r) ??
    p.collections.find((c) => norm(pathOf(c.folderPath, c.name)) === r);
  if (!hit) throw new ToolError(`No table called "${ref}". Tables: ${p.collections.map((c) => c.name).join(", ") || "none"}.`);
  return hit;
}

function findRowIn(col: Collection, key: string): CollectionRow | undefined {
  const k = norm(key);
  return (
    col.rows.find((r) => norm(r.values["id"]) === k) ??
    col.rows.find((r) => r.id === key) ??
    col.rows.find((r) => norm(r.values["id"]) === norm(normalizeRecordId(key))) ??
    col.rows.find((r) => norm(r.values["name"]) === k)
  );
}

// "Table#ID", "#ID" or "ID" (searched across tables; must be unique).
export function makeResolver(p: Project): RefResolver {
  return (ref: string) => {
    const s = String(ref ?? "").trim();
    const hash = s.lastIndexOf("#");
    const tablePart = hash >= 0 ? s.slice(0, hash).trim() : "";
    const key = hash >= 0 ? s.slice(hash + 1).trim() : s;
    if (!key) return `Record link "${s}" has no record ID.`;
    if (tablePart) {
      let col: Collection;
      try { col = findTable(p, tablePart); } catch (e) { return (e as Error).message; }
      const row = findRowIn(col, key);
      return row ? { collection: col, row } : `No record "${key}" in table ${col.name}.`;
    }
    const hits: RecordRef[] = [];
    for (const col of p.collections) {
      const row = findRowIn(col, key);
      if (row) hits.push({ collection: col, row });
    }
    if (hits.length === 1) return hits[0];
    if (!hits.length) return `No record "${key}" in any table.`;
    return `"${key}" matches records in ${hits.map((h) => h.collection.name).join(", ")}; write it as Table#${key}.`;
  };
}

function findRecord(p: Project, ref: unknown, table?: unknown): RecordRef {
  const resolve = makeResolver(p);
  const s = String(ref ?? "");
  const hit = resolve(table && !s.includes("#") ? `${findTable(p, table).name}#${s}` : s);
  if (typeof hit === "string") throw new ToolError(hit);
  return hit;
}

function findDoc(p: Project, ref: unknown): Document {
  const r = norm(ref);
  if (!r) throw new ToolError("Name a document.");
  const byId = p.documents.find((d) => d.id === ref);
  if (byId) return byId;
  const byPath = p.documents.filter((d) => norm(pathOf(d.folderPath, d.title)) === r);
  if (byPath.length === 1) return byPath[0];
  const byTitle = p.documents.filter((d) => norm(d.title) === r);
  if (byTitle.length === 1) return byTitle[0];
  if (byTitle.length > 1) throw new ToolError(`Several documents are called "${ref}": ${byTitle.map((d) => pathOf(d.folderPath, d.title)).join("; ")}. Use the folder path or id.`);
  throw new ToolError(`No document called "${ref}".`);
}

function findCondition(p: Project, ref: unknown): Dataset {
  const r = norm(ref);
  const hit = (p.datasets ?? []).find((d) => d.id === ref) ?? (p.datasets ?? []).find((d) => norm(d.name) === r);
  if (!hit) throw new ToolError(`No condition called "${ref}". Conditions: ${(p.datasets ?? []).map((d) => d.name).join(", ") || "none"}.`);
  return hit;
}

function findField(col: Collection, key: string): CollectionField | undefined {
  const k = norm(key);
  return col.schema.find((f) => f.id === key) ?? col.schema.find((f) => norm(f.label) === k) ?? col.schema.find((f) => norm(f.id) === k);
}

const labelResolver = (p: Project) => (cid: Id, eid: Id) => {
  const row = p.collections.find((c) => c.id === cid)?.rows.find((r) => r.id === eid);
  return row ? recordLabel(row) : null;
};
const colorResolver = (p: Project) => (cid: Id) => p.collections.find((c) => c.id === cid)?.color;
const refResolver = (p: Project) => (cid: Id, eid: Id) => {
  const col = p.collections.find((c) => c.id === cid);
  const row = col?.rows.find((r) => r.id === eid);
  return col && row ? recordRef(col, row) : null;
};

// ── Rich text bridges ────────────────────────────────────────────────────────

type RichHolder = { id: Id; content: string; richContent?: string; links: EntityLink[] };

function holderState(p: Project, h: RichHolder): any {
  const state = parseRich(h.richContent, h.content);
  return ensureChips(state, h.content, h.links, labelResolver(p), colorResolver(p));
}

function holderMarkdown(p: Project, h: RichHolder): string {
  if (!h.richContent && !h.links.length) return h.content;
  return richToMarkdown(holderState(p, h), refResolver(p));
}

function fromMarkdown(p: Project, id: Id, md: string, singleLine = false): { content: string; richContent: string; links: EntityLink[]; hasLinks: boolean } {
  const { state, errors } = markdownToRich(md, makeResolver(p), colorResolver(p), { singleLine });
  if (errors.length) throw new ToolError(`Some record links don't resolve, nothing was changed:\n- ${[...new Set(errors)].join("\n- ")}`);
  const { content, links } = deriveTextAndLinks(state, id);
  return { content, richContent: serializeRich(state), links, hasLinks: links.length > 0 };
}

const docHolder = (d: Document): RichHolder => ({ id: d.id, content: d.content ?? "", richContent: d.richContent, links: d.entityLinks ?? [] });
const descHolder = (r: CollectionRow): RichHolder => ({ id: r.id, content: String(r.values["description"] ?? ""), richContent: r.descriptionRich, links: r.descriptionLinks ?? [] });

// Plain values hide record links; show a String cell with links as Markdown.
function cellMarkdown(p: Project, row: CollectionRow, field: CollectionField): string | number {
  const v = row.values[field.id];
  const cell = row.cellLinks?.[field.id];
  if (cell && cell.links?.length) {
    return holderMarkdown(p, { id: `${row.id}:${field.id}`, content: String(v ?? ""), richContent: cell.richValue, links: cell.links });
  }
  if (field.type === "bool") return String(v) === "true" ? "true" : "false";
  return v ?? "";
}

function coerceCell(field: CollectionField, v: unknown): string | number {
  if (field.type === "number") {
    const n = Number(v);
    if (v === "" || v == null) return 0;
    if (!Number.isFinite(n)) throw new ToolError(`${field.label} is a number field; "${v}" isn't a number.`);
    return n;
  }
  if (field.type === "bool") {
    const s = norm(v);
    if (["true", "yes", "1", "y"].includes(s) || v === true) return "true";
    if (["false", "no", "0", "n", ""].includes(s) || v === false) return "false";
    throw new ToolError(`${field.label} is true/false; got "${v}".`);
  }
  return String(v ?? "");
}

// After records were renamed (ID or Name) or recoloured: sync label chips everywhere.
function relabelEverywhere(p: Project): void {
  const labelOf = labelResolver(p);
  const colorOf = colorResolver(p);
  const redo = (h: RichHolder): { content: string; richContent: string; links: EntityLink[] } | null => {
    if (!h.richContent) return null;
    const state = parseRich(h.richContent, h.content);
    if (!richHasChips(state) || !relabelChips(state, labelOf, colorOf)) return null;
    const { content, links } = deriveTextAndLinks(state, h.id);
    return { content, richContent: serializeRich(state), links };
  };
  p.documents = p.documents.map((d) => {
    const r = redo(docHolder(d));
    return r ? { ...d, content: r.content, richContent: r.richContent, entityLinks: r.links } : d;
  });
  for (const c of p.collections) {
    c.rows = c.rows.map((row) => {
      let out = row;
      const r = redo(descHolder(row));
      if (r) out = { ...out, descriptionRich: r.richContent, descriptionLinks: r.links, values: { ...out.values, description: r.content } };
      if (out.cellLinks) {
        for (const [fid, cell] of Object.entries(out.cellLinks)) {
          const rc = redo({ id: `${row.id}:${fid}`, content: String(out.values[fid] ?? ""), richContent: cell.richValue, links: cell.links });
          if (rc) out = { ...out, values: { ...out.values, [fid]: rc.content }, cellLinks: { ...out.cellLinks, [fid]: { richValue: rc.richContent, links: rc.links } } };
        }
      }
      return out;
    });
  }
  p.datasets = (p.datasets ?? []).map((ds) => ({
    ...ds,
    entries: ds.entries.map((e) => {
      if (e.result.kind !== "text" || !e.result.richValue) return e;
      const r = redo({ id: e.id, content: e.result.value, richContent: e.result.richValue, links: e.result.links ?? [] });
      return r ? { ...e, result: { ...e.result, value: r.content, richValue: r.richContent, links: r.links } } : e;
    }),
  }));
}

// ── Formatting output ────────────────────────────────────────────────────────

const words = (s: string) => (String(s ?? "").match(/\S+/g) ?? []).length;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const json = (v: unknown) => JSON.stringify(v, null, 2);

function recordObject(p: Project, col: Collection, row: CollectionRow, opts?: { full?: boolean }): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const f of col.schema) {
    if (f.id === "description") {
      if (col.descriptionEnabled === false) continue;
      const md = holderMarkdown(p, descHolder(row));
      o[f.label] = opts?.full ? md : clip(md, 300);
    } else {
      o[f.label] = cellMarkdown(p, row, f);
    }
  }
  if (row.assets?.length) o._files = row.assets.map((a) => a.name);
  return o;
}

function conditionEntryObject(p: Project, ds: Dataset, e: DatasetEntry): Record<string, unknown> {
  const o: Record<string, unknown> = { entry: e.id };
  if (e.subjectCollectionId && e.subjectEntityId) {
    o.subject = refResolver(p)(e.subjectCollectionId, e.subjectEntityId) ?? "(deleted record)";
  }
  for (const def of ds.fieldDefs) {
    const raw = e.fields?.[def.id];
    if (def.type === "record") {
      const col = p.collections.find((c) => c.id === def.collectionId);
      const row = col?.rows.find((r) => r.id === raw);
      o[def.label] = col && row ? recordRef(col, row) : raw ?? "";
    } else if (def.type === "bool") o[def.label] = String(raw) === "true";
    else o[def.label] = raw ?? "";
  }
  const r = e.result;
  if (r.kind === "text") {
    o.text = r.richValue && r.links?.length ? holderMarkdown(p, { id: e.id, content: r.value, richContent: r.richValue, links: r.links }) : r.value;
  } else if (r.kind === "value") {
    o.value = r.value;
    o.valueType = r.valueType;
  } else {
    const col = p.collections.find((c) => c.id === r.collectionId);
    const row = col?.rows.find((x) => x.id === r.entityId);
    const f = col?.schema.find((x) => x.id === r.fieldId);
    o.set = { record: col && row ? recordRef(col, row) : "(deleted record)", field: f?.label ?? r.fieldId, value: r.value };
  }
  return o;
}

// ── Mutation helpers ─────────────────────────────────────────────────────────

const clone = (p: Project): Project => structuredClone(p);

function uniqueRecordId(col: Collection, wanted: string, exceptRowId?: Id): string {
  const base = normalizeRecordId(wanted) || `${normalizeRecordId(col.name) || "RECORD"}_${col.rows.length + 1}`;
  const used = new Set(col.rows.filter((r) => r.id !== exceptRowId).map((r) => normalizeRecordId(String(r.values["id"] ?? ""))));
  if (!used.has(base)) return base;
  let n = 1;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

function setDescription(p: Project, row: CollectionRow, md: string): CollectionRow {
  const r = fromMarkdown(p, row.id, md);
  return { ...row, values: { ...row.values, description: r.content }, descriptionRich: r.richContent, descriptionLinks: r.links };
}

function setCell(p: Project, row: CollectionRow, field: CollectionField, v: unknown): CollectionRow {
  const out: CollectionRow = { ...row, values: { ...row.values } };
  if (field.type === "string" && typeof v === "string" && v.includes("](record:")) {
    const r = fromMarkdown(p, `${row.id}:${field.id}`, v, true);
    out.values[field.id] = r.content;
    out.cellLinks = { ...(out.cellLinks ?? {}), [field.id]: { richValue: r.richContent, links: r.links } };
    return out;
  }
  out.values[field.id] = coerceCell(field, v);
  if (out.cellLinks?.[field.id]) {
    const { [field.id]: _drop, ...rest } = out.cellLinks;
    out.cellLinks = Object.keys(rest).length ? rest : undefined;
  }
  return out;
}

function addFolder(list: string[][] | undefined, fp: string[]): string[][] {
  const out = [...(list ?? [])];
  for (let i = 1; i <= fp.length; i++) {
    const part = fp.slice(0, i);
    if (!out.some((f) => f.join("/") === part.join("/"))) out.push(part);
  }
  return out;
}

function parseConditionValue(def: DatasetFieldDef, p: Project, v: unknown): string | number {
  if (def.type === "record") {
    const col = p.collections.find((c) => c.id === def.collectionId);
    if (!col) throw new ToolError(`Field ${def.label} points at a table that no longer exists.`);
    const row = findRowIn(col, String(v ?? "").replace(/^.*#/, ""));
    if (!row) throw new ToolError(`Field ${def.label}: no record "${v}" in ${col.name}.`);
    return row.id;
  }
  if (def.type === "number") {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new ToolError(`Field ${def.label} is a number; got "${v}".`);
    return n;
  }
  if (def.type === "bool") return v === true || ["true", "yes", "1"].includes(norm(v)) ? "true" : "false";
  return String(v ?? "");
}

function buildEntry(p: Project, ds: Dataset, spec: any, base?: DatasetEntry): DatasetEntry {
  const e: DatasetEntry = base ? structuredClone(base) : { id: crypto.randomUUID(), fields: {}, result: { kind: "text", value: "" } };
  if (!base) for (const def of ds.fieldDefs) e.fields[def.id] = def.defaultValue ?? (def.type === "number" ? 1 : def.type === "bool" ? "false" : "");
  if (spec.subject !== undefined) {
    if (spec.subject === null || spec.subject === "") {
      e.subjectCollectionId = undefined;
      e.subjectEntityId = undefined;
    } else {
      const hit = findRecord(p, spec.subject);
      e.subjectCollectionId = hit.collection.id;
      e.subjectEntityId = hit.row.id;
    }
  }
  for (const [k, v] of Object.entries(spec.fields ?? {})) {
    const def = ds.fieldDefs.find((d) => d.id === k) ?? ds.fieldDefs.find((d) => norm(d.label) === norm(k));
    if (!def) throw new ToolError(`Condition ${ds.name} has no field "${k}". Fields: ${ds.fieldDefs.map((d) => d.label).join(", ")}.`);
    e.fields[def.id] = parseConditionValue(def, p, v);
  }
  let result: DatasetResult | null = null;
  if (spec.text !== undefined) {
    const t = String(spec.text);
    if (t.includes("](record:")) {
      const r = fromMarkdown(p, e.id, t, true);
      result = { kind: "text", value: r.content, richValue: r.richContent, links: r.links };
    } else result = { kind: "text", value: t };
  } else if (spec.value !== undefined) {
    const vt = spec.valueType === "number" || spec.valueType === "bool" ? spec.valueType : typeof spec.value === "number" ? "number" : typeof spec.value === "boolean" ? "bool" : "string";
    result = { kind: "value", valueType: vt, value: vt === "number" ? Number(spec.value) : vt === "bool" ? (spec.value === true || norm(spec.value) === "true" ? "true" : "false") : String(spec.value) };
  } else if (spec.set) {
    const hit = findRecord(p, spec.set.record);
    const f = findField(hit.collection, String(spec.set.field ?? ""));
    if (!f) throw new ToolError(`No field "${spec.set.field}" in ${hit.collection.name}.`);
    result = { kind: "column", collectionId: hit.collection.id, entityId: hit.row.id, fieldId: f.id, value: coerceCell(f, spec.set.value) };
  }
  if (result) e.result = result;
  else if (!base) throw new ToolError("Each new entry needs a result: text, value or set.");
  return e;
}

// ── Tools ────────────────────────────────────────────────────────────────────

const LINK_HELP = "Record links are written [visible text](record:Table#RECORD_ID), e.g. [Aria](record:Characters#ARIA). A link whose text is the record's name follows the record when it's renamed. Text between ||double bars|| is redacted: the author sees it, the public wiki shows a black bar instead (hidden lore readers must never see). Text between >!these marks!< is a spoiler: published, but blurred on the wiki until a reader clicks it.";

const projectArg = { project: { type: "string", description: "Project name or id. Only needed when there's more than one; see list_projects." } };
const schema = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties: { ...projectArg, ...props }, required, additionalProperties: false });

export const TOOLS: ToolDef[] = [
  {
    name: "get_overview",
    title: "Project overview",
    readOnly: true,
    description: "Start here. Shows the project's documents (by folder), tables with their fields and record counts, and conditions with their fields. " + LINK_HELP,
    inputSchema: schema({}),
    run: (p) => {
      const out: string[] = [`# ${p.name}`, ""];
      out.push(`## Documents (${p.documents.length})`);
      for (const d of [...p.documents].sort((a, b) => pathOf(a.folderPath, a.title).localeCompare(pathOf(b.folderPath, b.title)))) {
        out.push(`- ${pathOf(d.folderPath, d.title)} (${words(d.content)} words, ${d.entityLinks?.length ?? 0} links)`);
      }
      out.push("", `## Tables (${p.collections.length})`);
      for (const c of p.collections) {
        const fields = c.schema.filter((f) => f.id !== "description" || c.descriptionEnabled !== false).map((f) => `${f.label}:${f.type}`).join(", ");
        out.push(`- ${pathOf(c.folderPath, c.name)}: ${c.rows.length} records. Fields: ${fields}`);
      }
      out.push("", `## Conditions (${(p.datasets ?? []).length})`);
      for (const ds of p.datasets ?? []) {
        const fields = ds.fieldDefs.map((d) => `${d.label}:${d.type === "record" ? `record(${p.collections.find((c) => c.id === d.collectionId)?.name ?? "?"})` : d.type}`).join(", ");
        out.push(`- ${ds.name}: ${ds.entries.length} entries. Fields: ${fields || "none"}`);
      }
      const maps = p.worldMaps?.length ?? 0;
      if (maps) out.push("", `World maps: ${maps} (read only through the app).`);
      out.push("", LINK_HELP);
      return { text: out.join("\n") };
    },
  },
  {
    name: "search",
    title: "Search the project",
    readOnly: true,
    description: "Find text across document titles and text, record fields and descriptions, and condition lines. Case-insensitive. Returns where each hit is, with a snippet.",
    inputSchema: schema({ query: { type: "string" }, limit: { type: "number", description: "Max hits (default 30)." } }, ["query"]),
    run: (p, a) => {
      const q = norm(a.query);
      if (!q) throw new ToolError("Give a search query.");
      const limit = Math.min(Math.max(Number(a.limit) || 30, 1), 200);
      const hits: string[] = [];
      const snip = (s: string) => {
        const i = s.toLowerCase().indexOf(q);
        if (i < 0) return clip(s, 120);
        const from = Math.max(0, i - 60);
        return (from > 0 ? "…" : "") + s.slice(from, i + q.length + 60).replace(/\s+/g, " ") + (i + q.length + 60 < s.length ? "…" : "");
      };
      for (const d of p.documents) {
        if (hits.length >= limit) break;
        const t = pathOf(d.folderPath, d.title);
        if (t.toLowerCase().includes(q) || (d.content ?? "").toLowerCase().includes(q)) hits.push(`[document] ${t}: ${snip(d.content || d.title)}`);
      }
      for (const c of p.collections) {
        for (const r of c.rows) {
          if (hits.length >= limit) break;
          const vals = c.schema.map((f) => `${f.label}: ${r.values[f.id] ?? ""}`).join(" | ");
          if (vals.toLowerCase().includes(q)) hits.push(`[record] ${recordRef(c, r)}: ${snip(vals)}`);
        }
      }
      for (const ds of p.datasets ?? []) {
        for (const e of ds.entries) {
          if (hits.length >= limit) break;
          if (e.result.kind === "text" && e.result.value.toLowerCase().includes(q)) hits.push(`[condition ${ds.name}] entry ${e.id}: ${snip(e.result.value)}`);
        }
      }
      return { text: hits.length ? hits.join("\n") : `Nothing matches "${a.query}".` };
    },
  },
  {
    name: "read_document",
    title: "Read a document",
    readOnly: true,
    description: "Read a document as Markdown (headings, bold, italic, record links). " + LINK_HELP,
    inputSchema: schema({ document: { type: "string", description: "Title, Folder/Title path, or id." } }, ["document"]),
    run: (p, a) => {
      const d = findDoc(p, a.document);
      const md = holderMarkdown(p, docHolder(d));
      return { text: `Document: ${pathOf(d.folderPath, d.title)} (id ${d.id})\n\n${md || "(empty)"}` };
    },
  },
  {
    name: "create_document",
    title: "Create a document",
    readOnly: false,
    description: "Create a new document from Markdown. Each line becomes a paragraph; # / ## / ### make headings. " + LINK_HELP,
    inputSchema: schema({
      title: { type: "string" },
      folder: { type: "string", description: "Folder path like \"Story/Act 1\". Created if missing. Empty = top level." },
      markdown: { type: "string" },
    }, ["title"]),
    run: (p0, a) => {
      const p = clone(p0);
      const title = String(a.title ?? "").trim();
      if (!title) throw new ToolError("Give the document a title.");
      const folderPath = parseFolder(a.folder);
      if (p.documents.some((d) => norm(pathOf(d.folderPath, d.title)) === norm(pathOf(folderPath, title)))) {
        throw new ToolError(`A document "${pathOf(folderPath, title)}" already exists; use update_document.`);
      }
      const id = `doc_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      const r = fromMarkdown(p, id, String(a.markdown ?? ""));
      p.documents.push({ id, title, folderPath, content: r.content, richContent: r.richContent, entityLinks: r.links });
      if (folderPath.length) p.documentFolders = addFolder(p.documentFolders, folderPath);
      return { project: p, summary: `Created document ${pathOf(folderPath, title)}`, text: `Created "${pathOf(folderPath, title)}" (${words(r.content)} words, ${r.links.length} record links).` };
    },
  },
  {
    name: "update_document",
    title: "Edit a document",
    readOnly: false,
    destructive: true,
    description:
      "Edit a document. Prefer `replacements` (find/replace in unlinked text, keeps formatting and links) and `links` (link an exact phrase to a record) for small changes; `markdown` replaces the whole body; `append` adds Markdown at the end. Can also rename or move it. " +
      LINK_HELP,
    inputSchema: schema({
      document: { type: "string", description: "Title, Folder/Title path, or id." },
      title: { type: "string", description: "New title." },
      folder: { type: "string", description: "Move to this folder path (\"\" = top level)." },
      markdown: { type: "string", description: "Replace the whole body with this Markdown." },
      append: { type: "string", description: "Markdown to add at the end." },
      replacements: {
        type: "array",
        items: { type: "object", properties: { find: { type: "string" }, replace: { type: "string" }, matchCase: { type: "boolean" } }, required: ["find", "replace"] },
      },
      links: {
        type: "array",
        description: "Link a phrase that's already in the text to a record.",
        items: { type: "object", properties: { text: { type: "string" }, record: { type: "string", description: "Table#ID" }, occurrence: { type: "number", description: "Which appearance, from 1 (default 1)." } }, required: ["text", "record"] },
      },
    }, ["document"]),
    run: (p0, a) => {
      const p = clone(p0);
      const d = findDoc(p, a.document);
      const notes: string[] = [];
      let state: any;
      if (a.markdown !== undefined) {
        state = markdownToRich(String(a.markdown), makeResolver(p), colorResolver(p));
        if (state.errors.length) throw new ToolError(`Some record links don't resolve, nothing was changed:\n- ${state.errors.join("\n- ")}`);
        state = state.state;
        notes.push("replaced the body");
      } else {
        state = holderState(p, docHolder(d));
      }
      if (a.append) {
        const add = markdownToRich(String(a.append), makeResolver(p), colorResolver(p));
        if (add.errors.length) throw new ToolError(`Some record links don't resolve, nothing was changed:\n- ${add.errors.join("\n- ")}`);
        const blocks = state.root.children;
        const lastEmpty = blocks.length === 1 && blocks[0].type === "paragraph" && !(blocks[0].children ?? []).length;
        state.root.children = [...(lastEmpty ? [] : blocks), ...add.state.root.children];
        notes.push("appended text");
      }
      for (const rp of a.replacements ?? []) {
        const n = replaceInRich(state, String(rp.find), String(rp.replace ?? ""), rp.matchCase !== false);
        if (!n) throw new ToolError(`"${rp.find}" isn't in the document's unlinked text, nothing was changed.`);
        notes.push(`replaced "${clip(String(rp.find), 40)}" ×${n}`);
      }
      for (const l of a.links ?? []) {
        const target = findRecord(p, l.record);
        if (!linkPhrase(state, String(l.text), Math.max(1, Number(l.occurrence) || 1), target, target.collection.color)) {
          throw new ToolError(`Couldn't find "${l.text}" (occurrence ${l.occurrence ?? 1}) as unlinked text in one paragraph, nothing was changed.`);
        }
        notes.push(`linked "${l.text}" to ${recordRef(target.collection, target.row)}`);
      }
      const { content, links } = deriveTextAndLinks(state, d.id);
      let next: Document = { ...d, content, richContent: serializeRich(state), entityLinks: links };
      if (a.title !== undefined && String(a.title).trim()) {
        next.title = String(a.title).trim();
        notes.push(`renamed to "${next.title}"`);
      }
      if (a.folder !== undefined) {
        next.folderPath = parseFolder(a.folder);
        if (next.folderPath.length) p.documentFolders = addFolder(p.documentFolders, next.folderPath);
        notes.push(`moved to "${folderStr(next.folderPath) || "top level"}"`);
      }
      if (a.markdown === undefined && !a.append && !(a.replacements ?? []).length && !(a.links ?? []).length) {
        next = { ...d, title: next.title, folderPath: next.folderPath };
      }
      if (!notes.length) throw new ToolError("Nothing to change: give markdown, append, replacements, links, title or folder.");
      p.documents = p.documents.map((x) => (x.id === d.id ? next : x));
      const name = pathOf(next.folderPath, next.title);
      return { project: p, summary: `Edited document ${name}`, text: `Updated "${name}": ${notes.join(", ")}.` };
    },
  },
  {
    name: "delete_document",
    title: "Delete a document",
    readOnly: false,
    destructive: true,
    description: "Delete a document (and its map pins and timeline bars). Only do this when the user asked.",
    inputSchema: schema({ document: { type: "string" } }, ["document"]),
    run: (p0, a) => {
      const p = clone(p0);
      const d = findDoc(p, a.document);
      p.documents = p.documents.filter((x) => x.id !== d.id);
      p.worldMapDocPins = (p.worldMapDocPins ?? []).filter((x) => x.docId !== d.id);
      p.worldMaps = (p.worldMaps ?? []).map((m) => ({ ...m, docPins: (m.docPins ?? []).filter((x) => x.docId !== d.id) }));
      if (p.timelineLine) p.timelineLine = { ...p.timelineLine, docs: (p.timelineLine.docs ?? []).filter((x) => x.docId !== d.id) };
      return { project: p, summary: `Deleted document ${d.title}`, text: `Deleted "${pathOf(d.folderPath, d.title)}".` };
    },
  },
  {
    name: "get_table",
    title: "Read a table",
    readOnly: true,
    description: "A table's fields and its records (field labels as keys; descriptions shortened, use get_record for the full text). Filter with `query`, page with `offset`/`limit`.",
    inputSchema: schema({
      table: { type: "string" },
      query: { type: "string", description: "Only records with this text in any field." },
      offset: { type: "number" },
      limit: { type: "number", description: "Default 50, max 500." },
    }, ["table"]),
    run: (p, a) => {
      const c = findTable(p, a.table);
      const q = norm(a.query);
      const rows = q ? c.rows.filter((r) => Object.values(r.values).some((v) => norm(v).includes(q))) : c.rows;
      const offset = Math.max(0, Number(a.offset) || 0);
      const limit = Math.min(Math.max(Number(a.limit) || 50, 1), 500);
      const page = rows.slice(offset, offset + limit);
      const head = `Table ${pathOf(c.folderPath, c.name)}: ${rows.length} record(s)${q ? ` matching "${a.query}"` : ""}, showing ${page.length} from ${offset}.\nFields: ${c.schema.map((f) => `${f.label} (${f.type})`).join(", ")}`;
      return { text: `${head}\n\n${json(page.map((r) => recordObject(p, c, r)))}` };
    },
  },
  {
    name: "get_record",
    title: "Read a record",
    readOnly: true,
    description: "One record with every field, its full description as Markdown, its files, and everything that links to it (documents, other records, conditions).",
    inputSchema: schema({ record: { type: "string", description: "Table#ID, or just the ID if it's unique." } }, ["record"]),
    run: (p, a) => {
      const { collection: c, row } = findRecord(p, a.record);
      const obj = recordObject(p, c, row, { full: true });
      const back: string[] = [];
      for (const d of p.documents) {
        const n = (d.entityLinks ?? []).filter((l) => l.collectionId === c.id && l.entityId === row.id).length;
        if (n) back.push(`document ${pathOf(d.folderPath, d.title)} (${n}×)`);
      }
      for (const oc of p.collections) {
        for (const r of oc.rows) {
          const n = (r.descriptionLinks ?? []).filter((l) => l.collectionId === c.id && l.entityId === row.id).length +
            Object.values(r.cellLinks ?? {}).reduce((s, cell) => s + (cell.links ?? []).filter((l) => l.collectionId === c.id && l.entityId === row.id).length, 0);
          if (n) back.push(`record ${recordRef(oc, r)}`);
        }
      }
      for (const ds of p.datasets ?? []) {
        const n = ds.entries.filter((e) =>
          (e.subjectCollectionId === c.id && e.subjectEntityId === row.id) ||
          (e.result.kind === "column" && e.result.entityId === row.id) ||
          (e.result.kind === "text" && (e.result.links ?? []).some((l) => l.entityId === row.id)) ||
          ds.fieldDefs.some((d) => d.type === "record" && e.fields?.[d.id] === row.id)).length;
        if (n) back.push(`condition ${ds.name} (${n} entries)`);
      }
      return { text: `Record ${recordRef(c, row)}\n\n${json(obj)}\n\nLinked from: ${back.length ? back.join("; ") : "nothing"}` };
    },
  },
  {
    name: "upsert_records",
    title: "Add or update records",
    readOnly: false,
    description:
      "Create or update records in one table. Each item: `record` = the existing record's ID to update (leave out to create), `values` = {field label: value}, optional `description` (Markdown). Set values.ID to rename a record's ID; renaming a record's ID or Name updates its linked text everywhere. IDs are made UPPER_SNAKE and unique. String values may contain record links. " +
      LINK_HELP,
    inputSchema: schema({
      table: { type: "string" },
      records: {
        type: "array",
        items: {
          type: "object",
          properties: { record: { type: "string" }, values: { type: "object" }, description: { type: "string" } },
        },
      },
    }, ["table", "records"]),
    run: (p0, a) => {
      const p = clone(p0);
      const c = findTable(p, a.table);
      const items: any[] = Array.isArray(a.records) ? a.records : [];
      if (!items.length) throw new ToolError("Give at least one record.");
      const done: string[] = [];
      let renamed = false;
      const colSlug = colVaultSegments(c.folderPath, c.name).join("/");
      for (const it of items) {
        const values: Record<string, unknown> = { ...(it.values ?? {}) };
        let row: CollectionRow | undefined = it.record ? findRowIn(c, String(it.record)) : undefined;
        if (it.record && !row) throw new ToolError(`No record "${it.record}" in ${c.name}, nothing was changed. Leave out "record" to create one.`);
        const isNew = !row;
        if (!row) {
          const blank: Record<string, string | number> = {};
          for (const f of c.schema) blank[f.id] = f.type === "number" ? 0 : f.type === "bool" ? "false" : "";
          row = { id: `${c.id.toUpperCase()}_${Date.now()}_${c.rows.length + 1}_${Math.random().toString(16).slice(2, 6)}`, values: blank, assets: [] };
        }
        const idKey = Object.keys(values).find((k) => findField(c, k)?.id === "id");
        const nameKey = Object.keys(values).find((k) => findField(c, k)?.id === "name");
        const oldKey = String(row.values["id"] ?? "");
        const oldLabel = recordLabel(row);
        if (idKey !== undefined || isNew) {
          const wanted = idKey !== undefined ? String(values[idKey] ?? "") : String((nameKey && values[nameKey]) || "");
          row = { ...row, values: { ...row.values, id: uniqueRecordId(c, wanted, row.id) } };
          if (idKey !== undefined) delete values[idKey];
        }
        for (const [k, v] of Object.entries(values)) {
          const f = findField(c, k);
          if (!f) throw new ToolError(`Table ${c.name} has no field "${k}", nothing was changed. Fields: ${c.schema.map((x) => x.label).join(", ")}. Add fields with update_table.`);
          if (f.id === "description") row = setDescription(p, row, String(v ?? ""));
          else row = setCell(p, row, f, v);
        }
        if (it.description !== undefined) row = setDescription(p, row, String(it.description));
        const newKey = String(row.values["id"] ?? "");
        if (!isNew && oldKey && newKey !== oldKey) {
          // Same as the app: a record's files live in assets/<table>/<ID>/, so they follow the ID.
          const oldPrefix = `${colSlug}/${oldKey}/`;
          row = { ...row, assets: row.assets?.map((x) => (x.path.startsWith(oldPrefix) ? { ...x, path: `${colSlug}/${newKey}/${x.path.slice(oldPrefix.length)}` } : x)) };
        }
        if (!isNew && recordLabel(row) !== oldLabel) renamed = true;
        const finalRow = row;
        c.rows = isNew ? [...c.rows, finalRow] : c.rows.map((r) => (r.id === finalRow.id ? finalRow : r));
        done.push(`${isNew ? "created" : "updated"} ${newKey}${!isNew && newKey !== oldKey ? ` (was ${oldKey})` : ""}`);
      }
      if (renamed) relabelEverywhere(p);
      return { project: p, summary: `${done.length} record(s) in ${c.name}`, text: `${c.name}: ${done.join("; ")}.${renamed ? " Linked text updated." : ""}` };
    },
  },
  {
    name: "delete_records",
    title: "Delete records",
    readOnly: false,
    destructive: true,
    description: "Delete records from a table. Links to them become plain text and their map pins, timeline pins and condition references are removed. Their files stay on disk. Only do this when the user asked.",
    inputSchema: schema({ table: { type: "string" }, records: { type: "array", items: { type: "string" }, description: "Record IDs." } }, ["table", "records"]),
    run: (p0, a) => {
      const p = clone(p0);
      const c = findTable(p, a.table);
      const ids: Id[] = [];
      for (const key of a.records ?? []) {
        const r = findRowIn(c, String(key));
        if (!r) throw new ToolError(`No record "${key}" in ${c.name}, nothing was deleted.`);
        ids.push(r.id);
      }
      const gone = new Set(ids);
      const keys = c.rows.filter((r) => gone.has(r.id)).map(recordKey);
      c.rows = c.rows.filter((r) => !gone.has(r.id));
      const hit = (x: { collectionId: Id; entityId: Id }) => x.collectionId === c.id && gone.has(x.entityId);
      const unlink = (h: RichHolder) => {
        if (!h.richContent || !h.links.some(hit)) return null;
        const state = parseRich(h.richContent, h.content);
        ids.forEach((id) => unlinkRecord(state, c.id, id));
        const d = deriveTextAndLinks(state, h.id);
        return { content: d.content, richContent: serializeRich(state), links: d.links.filter((l) => !hit(l)) };
      };
      p.documents = p.documents.map((d) => {
        const r = unlink(docHolder(d));
        return r ? { ...d, content: r.content, richContent: r.richContent, entityLinks: r.links } : { ...d, entityLinks: (d.entityLinks ?? []).filter((l) => !hit(l)) };
      });
      for (const oc of p.collections) {
        oc.rows = oc.rows.map((r) => {
          const u = unlink(descHolder(r));
          return u ? { ...r, descriptionRich: u.richContent, descriptionLinks: u.links, values: { ...r.values, description: u.content } } : r;
        });
      }
      p.datasets = (p.datasets ?? []).map((ds) => ({
        ...ds,
        entries: ds.entries
          .filter((e) => !(e.result.kind === "column" && e.result.collectionId === c.id && gone.has(e.result.entityId)))
          .map((e) => (e.subjectCollectionId === c.id && e.subjectEntityId && gone.has(e.subjectEntityId) ? { ...e, subjectCollectionId: undefined, subjectEntityId: undefined } : e)),
      }));
      p.worldMapLabelPins = (p.worldMapLabelPins ?? []).filter((x) => !hit(x));
      p.worldMaps = (p.worldMaps ?? []).map((m) => ({ ...m, labelPins: (m.labelPins ?? []).filter((x) => !hit(x)) }));
      p.timelineLabels = (p.timelineLabels ?? []).filter((x) => !hit(x));
      if (p.timelineLine) p.timelineLine = { ...p.timelineLine, pins: (p.timelineLine.pins ?? []).filter((x) => !hit(x)) };
      return { project: p, summary: `Deleted ${keys.length} record(s) from ${c.name}`, text: `Deleted from ${c.name}: ${keys.join(", ")}.` };
    },
  },
  {
    name: "create_table",
    title: "Create a table",
    readOnly: false,
    description: "Create a table. It always has ID, Name and Description; add more fields with types string (short text), number, bool or text (long notes).",
    inputSchema: schema({
      name: { type: "string" },
      folder: { type: "string", description: "Folder path like \"World\". Empty = top level." },
      fields: { type: "array", items: { type: "object", properties: { label: { type: "string" }, type: { type: "string", enum: ["string", "number", "bool", "text"] } }, required: ["label"] } },
      color: { type: "string", description: "Hex colour, e.g. #4f8cff." },
    }, ["name"]),
    run: (p0, a) => {
      const p = clone(p0);
      const name = String(a.name ?? "").trim();
      if (!name) throw new ToolError("Give the table a name.");
      const folderPath = parseFolder(a.folder);
      if (p.collections.some((c) => norm(c.name) === norm(name))) throw new ToolError(`A table called "${name}" already exists.`);
      const palette = ["#4f8cff", "#22b07d", "#b070ff", "#ff8a3d", "#e05d8a", "#2bb3c0", "#d4a72c", "#8a94a6"];
      const col: Collection = {
        id: `${name.toLowerCase().replace(/\s+/g, "_")}_${Date.now()}`,
        name,
        folderPath,
        kind: "generic",
        assetsEnabled: true,
        color: /^#[0-9a-f]{6}$/i.test(String(a.color ?? "")) ? String(a.color) : palette[p.collections.length % palette.length],
        schema: [
          { id: "id", label: "ID", type: "string" },
          { id: "name", label: "Name", type: "string" },
          { id: "description", label: "Description", type: "text" },
        ],
        rows: [],
      };
      addFields(col, a.fields ?? []);
      p.collections.push(col);
      if (folderPath.length) p.collectionFolders = addFolder(p.collectionFolders, folderPath);
      return { project: p, summary: `Created table ${name}`, text: `Created table ${pathOf(folderPath, name)} with fields ${col.schema.map((f) => `${f.label} (${f.type})`).join(", ")}.` };
    },
  },
  {
    name: "update_table",
    title: "Change a table",
    readOnly: false,
    description: "Add fields to a table, rename fields, or change its colour.",
    inputSchema: schema({
      table: { type: "string" },
      add_fields: { type: "array", items: { type: "object", properties: { label: { type: "string" }, type: { type: "string", enum: ["string", "number", "bool", "text"] } }, required: ["label"] } },
      rename_fields: { type: "array", items: { type: "object", properties: { field: { type: "string" }, label: { type: "string" } }, required: ["field", "label"] } },
      color: { type: "string" },
    }, ["table"]),
    run: (p0, a) => {
      const p = clone(p0);
      const c = findTable(p, a.table);
      const notes: string[] = [];
      if ((a.add_fields ?? []).length) notes.push(`added ${addFields(c, a.add_fields).join(", ")}`);
      for (const rf of a.rename_fields ?? []) {
        const f = findField(c, String(rf.field));
        if (!f) throw new ToolError(`No field "${rf.field}" in ${c.name}.`);
        const label = String(rf.label ?? "").trim();
        if (!label) throw new ToolError("A field needs a label.");
        if (c.schema.some((x) => x !== f && norm(x.label) === norm(label))) throw new ToolError(`${c.name} already has a field "${label}".`);
        notes.push(`renamed ${f.label} to ${label}`);
        f.label = label;
      }
      if (a.color) {
        if (!/^#[0-9a-f]{6}$/i.test(String(a.color))) throw new ToolError("Colour must be a hex like #4f8cff.");
        c.color = String(a.color);
        relabelEverywhere(p);
        notes.push(`colour ${c.color}`);
      }
      if (!notes.length) throw new ToolError("Nothing to change.");
      return { project: p, summary: `Changed table ${c.name}`, text: `${c.name}: ${notes.join("; ")}.` };
    },
  },
  {
    name: "get_condition",
    title: "Read a condition",
    readOnly: true,
    description:
      "A condition's fields and entries (Dialogue is a condition). Each entry: optional subject record (e.g. the speaker), field values, and a result: `text` (a line, may hold record links), `value`, or `set` (a record's field = value). Filter with `query`/`subject`.",
    inputSchema: schema({
      condition: { type: "string" },
      subject: { type: "string", description: "Only entries whose subject is this record (Table#ID)." },
      query: { type: "string", description: "Only entries whose text contains this." },
      offset: { type: "number" },
      limit: { type: "number", description: "Default 100, max 1000." },
    }, ["condition"]),
    run: (p, a) => {
      const ds = findCondition(p, a.condition);
      let entries = ds.entries;
      if (a.subject) {
        const s = findRecord(p, a.subject);
        entries = entries.filter((e) => e.subjectCollectionId === s.collection.id && e.subjectEntityId === s.row.id);
      }
      if (a.query) {
        const q = norm(a.query);
        entries = entries.filter((e) => e.result.kind === "text" && e.result.value.toLowerCase().includes(q));
      }
      const offset = Math.max(0, Number(a.offset) || 0);
      const limit = Math.min(Math.max(Number(a.limit) || 100, 1), 1000);
      const page = entries.slice(offset, offset + limit);
      const fields = ds.fieldDefs.map((d) => `${d.label} (${d.type === "record" ? `record in ${p.collections.find((c) => c.id === d.collectionId)?.name ?? "?"}` : d.type})`).join(", ");
      return { text: `Condition ${ds.name}: ${entries.length} entries, showing ${page.length} from ${offset}.\nFields: ${fields || "none"}\n\n${json(page.map((e) => conditionEntryObject(p, ds, e)))}` };
    },
  },
  {
    name: "edit_condition",
    title: "Edit a condition's entries",
    readOnly: false,
    destructive: true,
    description:
      "Add, change or delete entries in a condition (e.g. dialogue lines). New entries go after the last entry with the same subject and field values, or at the end. Entry spec: { subject?: \"Table#ID\" | null, fields?: {label: value}, text? | value? (+valueType) | set?: {record, field, value} }. Record fields take a record ID. " +
      LINK_HELP,
    inputSchema: schema({
      condition: { type: "string" },
      add: { type: "array", items: { type: "object" } },
      update: { type: "array", items: { type: "object", description: "{ entry: id, ...entry spec }" } },
      delete: { type: "array", items: { type: "string" }, description: "Entry ids." },
    }, ["condition"]),
    run: (p0, a) => {
      const p = clone(p0);
      const ds = findCondition(p, a.condition);
      const notes: string[] = [];
      for (const u of a.update ?? []) {
        const base = ds.entries.find((e) => e.id === u.entry);
        if (!base) throw new ToolError(`No entry "${u.entry}" in ${ds.name}.`);
        const next = buildEntry(p, ds, u, base);
        ds.entries = ds.entries.map((e) => (e.id === base.id ? next : e));
      }
      if ((a.update ?? []).length) notes.push(`updated ${a.update.length}`);
      for (const spec of a.add ?? []) {
        const e = buildEntry(p, ds, spec);
        const sameGroup = (x: DatasetEntry) =>
          x.subjectCollectionId === e.subjectCollectionId && x.subjectEntityId === e.subjectEntityId &&
          ds.fieldDefs.every((d) => String(x.fields?.[d.id] ?? "") === String(e.fields?.[d.id] ?? ""));
        let at = -1;
        ds.entries.forEach((x, i) => { if (sameGroup(x)) at = i; });
        if (at >= 0) ds.entries.splice(at + 1, 0, e);
        else ds.entries.push(e);
      }
      if ((a.add ?? []).length) notes.push(`added ${a.add.length}`);
      if ((a.delete ?? []).length) {
        const del = new Set<string>(a.delete);
        const missing = [...del].filter((id) => !ds.entries.some((e) => e.id === id));
        if (missing.length) throw new ToolError(`No entries ${missing.join(", ")} in ${ds.name}, nothing was changed.`);
        ds.entries = ds.entries.filter((e) => !del.has(e.id));
        notes.push(`deleted ${del.size}`);
      }
      if (!notes.length) throw new ToolError("Nothing to change: give add, update or delete.");
      return { project: p, summary: `Edited condition ${ds.name}`, text: `${ds.name}: ${notes.join(", ")}. ${ds.entries.length} entries now.` };
    },
  },
  {
    name: "create_condition",
    title: "Create a condition",
    readOnly: false,
    description: "Create a condition (a set of fields that index results, like Dialogue's Stage + Interaction). Field types: number, string, bool, or record (with `table`). Max 10 fields.",
    inputSchema: schema({
      name: { type: "string" },
      fields: { type: "array", items: { type: "object", properties: { label: { type: "string" }, type: { type: "string", enum: ["number", "string", "bool", "record"] }, table: { type: "string" } }, required: ["label"] } },
    }, ["name"]),
    run: (p0, a) => {
      const p = clone(p0);
      const name = String(a.name ?? "").trim();
      if (!name) throw new ToolError("Give the condition a name.");
      if ((p.datasets ?? []).some((d) => norm(d.name) === norm(name))) throw new ToolError(`A condition "${name}" already exists.`);
      const used = new Set<string>();
      const fieldDefs: DatasetFieldDef[] = (a.fields ?? []).slice(0, 10).map((f: any) => {
        let id = String(f.label ?? "FIELD").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "FIELD";
        while (used.has(id)) id = `${id}_2`;
        used.add(id);
        const type = ["number", "string", "bool", "record"].includes(f.type) ? f.type : "string";
        const def: DatasetFieldDef = { id, label: String(f.label), type };
        if (type === "record") def.collectionId = findTable(p, f.table).id;
        if (type === "number") def.defaultValue = 1;
        return def;
      });
      const ds: Dataset = { id: `ds_${Date.now()}`, name, fieldDefs, entries: [] };
      p.datasets = [...(p.datasets ?? []), ds];
      return { project: p, summary: `Created condition ${name}`, text: `Created condition ${name} with fields ${fieldDefs.map((f) => f.label).join(", ") || "none"}.` };
    },
  },
];

function addFields(c: Collection, specs: any[]): string[] {
  const added: string[] = [];
  for (const s of specs) {
    const label = String(s.label ?? "").trim();
    if (!label) throw new ToolError("A field needs a label.");
    let id = label.toLowerCase().replace(/\s+/g, "_");
    if (["id", "name", "description"].includes(id) || c.schema.some((f) => norm(f.label) === norm(label))) {
      throw new ToolError(`${c.name} already has a field "${label}".`);
    }
    while (c.schema.some((f) => f.id === id)) id = `${id}_2`;
    const type: CollectionField["type"] = ["number", "bool", "text"].includes(s.type) ? s.type : "string";
    c.schema.push({ id, label, type });
    const def: string | number = type === "number" ? 0 : type === "bool" ? "false" : "";
    c.rows = c.rows.map((r) => ({ ...r, values: { ...r.values, [id]: r.values[id] ?? def } }));
    added.push(`${label} (${type})`);
  }
  return added;
}

export const findTool = (name: string) => TOOLS.find((t) => t.name === name);
