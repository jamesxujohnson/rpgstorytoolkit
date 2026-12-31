// File → Import files…: turns the files people already have (Markdown, text and Word files,
// CSV, Excel and JSON) into documents and tables. Pure apart from unzipping: it works out what
// each file is; ImportDialog.tsx shows it and App.tsx adds it. Tables go through planPaste
// (tablePaste.ts), so a file follows the same rules as pasted rows.
import JSZip from "jszip";
import type { Collection, CollectionField, Id } from "./types";
import { blocksToRich, deriveTextAndLinks, markdownToRich, type PlainBlock } from "./mcp/richText";
import { toSlug, vaultSegments } from "./platform/slugify";
import { parseClipboardTable, readNumber } from "./tablePaste";

export const IMPORT_ACCEPT = ".md,.markdown,.txt,.docx,.csv,.tsv,.xlsx,.json";
export const MAX_IMPORT_FILES = 300;
const MAX_BYTES = 25 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 5000;

export type DocSource = { md: string } | { blocks: PlainBlock[] };
export type SkipReason = "type" | "empty" | "unreadable" | "big" | "image" | "noList" | "tooMany";
export type ImportItem =
  | { key: string; file: string; kind: "doc"; title: string; folder: string[]; source: DocSource; pictures: number }
  | { key: string; file: string; kind: "table"; name: string; folder: string[]; grid: string[][] }
  | { key: string; file: string; kind: "skip"; reason: SkipReason };

/** A file as the app gets it. `path` may hold folders ("Lore/Gods/Orun.md"). */
export type RawFile = { path: string; size: number; bytes: () => Promise<Uint8Array> };

const extOf = (name: string) => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
// "Folder: Name" means a folder in this app, so a colon in a file's name becomes a dash.
const cleanName = (s: string) => s.replace(/_/g, " ").replace(/\s*:\s*/g, " - ").replace(/\s+/g, " ").trim();
const stem = (name: string) => cleanName(name.replace(/\.[a-z0-9]+$/i, "")) || name;

/** Hidden files and tool folders inside a dropped folder (.obsidian, .git…). */
export const isIgnoredPath = (path: string) =>
  path.split("/").some((p) => p.startsWith(".") || p === "node_modules" || p === "__MACOSX" || p === "Thumbs.db" || p.startsWith("~$"));

/** Reads text saved as UTF-8, UTF-16 or (older Windows files) Windows-1252. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b).replace(/^\uFEFF/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}

// ── Tables ──────────────────────────────────────────────────────────────────

/** The separator a CSV uses: the one that splits its first lines into the same number of cells. */
export function detectSeparator(text: string): string {
  const head = text.slice(0, 20000);
  let best = ",";
  let bestScore = 0;
  for (const sep of [",", ";", "\t", "|"]) {
    const rows = parseClipboardTable(head, sep).slice(0, 10);
    const width = rows[0]?.length ?? 0;
    if (width < 2) continue;
    const score = (rows.filter((r) => r.length === width).length / rows.length) * 100 + Math.min(width, 50) / 10;
    if (score > bestScore) { best = sep; bestScore = score; }
  }
  return best;
}

export function parseCsv(text: string, sep?: string): string[][] {
  const named = text.match(/^sep=(.)\r?\n/i); // Excel writes this line in some countries
  if (named) return parseClipboardTable(text.slice(named[0].length), named[1]);
  return parseClipboardTable(text, sep ?? detectSeparator(text));
}

const ID_WORDS = new Set(["id", "key", "uid", "identifier", "row name", "rowname", "---"]); // "---" = Unreal's DataTable CSV
const NAME_WORDS = new Set(["name", "title", "display name", "displayname", "nombre", "nome", "nom", "título", "titulo", "titel", "bezeichnung", "名称", "名字", "名前", "नाम", "الاسم"]);

/**
 * Makes the first row column names that planPaste can match: exactly one "ID" and / or "Name"
 * column. A file whose first row is already data gets names for its columns. Null = no records.
 */
export function withHeader(raw: string[][]): string[][] | null {
  const rows = raw.filter((r) => r.some((c) => c.trim()));
  const width = Math.max(0, ...rows.map((r) => r.length));
  if (!rows.length || !width) return null;
  const first = Array.from({ length: width }, (_, i) => (rows[0][i] ?? "").trim());
  const filled = first.filter(Boolean);
  const isHeader = filled.length > 0 && filled.every((c) => readNumber(c) === null && c.length <= 60 && !c.includes("\n")) &&
    new Set(filled.map((c) => c.toLowerCase())).size === filled.length;
  const body = isHeader ? rows.slice(1) : rows;
  if (!body.length) return null;
  const column = (i: number) => body.map((r) => (r[i] ?? "").trim());
  // The app's own exports carry icons and links in columns starting with "_".
  const keep = first.map((_, i) => i).filter((i) => (first[i] && isHeader ? !/^_(icon|links)$/i.test(first[i]) : column(i).some(Boolean)));
  if (!keep.length) return null;
  const head = keep.map((i) => (isHeader ? first[i] : "") || `Column ${i + 1}`);
  const words = head.map((h) => h.toLowerCase().replace(/[\s_-]+/g, " ").trim() || h);
  let idCol = words.indexOf("id");
  if (idCol < 0) idCol = words.findIndex((w) => ID_WORDS.has(w));
  let nameCol = words.indexOf("name");
  if (nameCol < 0) nameCol = words.findIndex((w, i) => i !== idCol && NAME_WORDS.has(w));
  if (nameCol < 0 && idCol < 0) {
    // Nothing says "name": the first column of words is the best guess.
    nameCol = keep.findIndex((i) => { const c = column(i).filter(Boolean); return c.length > 0 && c.some((x) => readNumber(x) === null); });
    if (nameCol < 0) nameCol = 0;
  }
  // Another column may already be called what we need; planPaste takes the first match only.
  const out = head.map((h, i) => (i === idCol ? "ID" : i === nameCol ? "Name" : h));
  return [out, ...body.map((r) => keep.map((i) => r[i] ?? ""))];
}

const cellText = (v: unknown): string =>
  v === null || v === undefined ? "" : Array.isArray(v) && v.every((x) => x === null || typeof x !== "object") ? v.map((x) => x ?? "").join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v);

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function recordsToGrid(records: Record<string, unknown>[]): string[][] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const r of records) for (const k of Object.keys(r)) if (!seen.has(k)) { seen.add(k); keys.push(k); }
  return [keys, ...records.map((r) => keys.map((k) => cellText(r[k])))];
}

/** Lists of records in a JSON file: a list, an object of records by ID, or an object holding those. */
export function jsonTables(data: unknown, name: string): { name: string; grid: string[][] }[] {
  const asTable = (v: unknown): string[][] | null => {
    if (Array.isArray(v)) {
      const rows = v.filter(isRecord); // RPG Maker's lists start with null
      return rows.length && rows.length >= v.length - 1 ? recordsToGrid(rows) : null;
    }
    if (isRecord(v)) {
      const entries = Object.entries(v);
      if (!entries.length || !entries.every(([, x]) => isRecord(x))) return null;
      return recordsToGrid(entries.map(([k, x]) => ({ ID: k, ...Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([f]) => f.toLowerCase() !== "id")) })));
    }
    return null;
  };
  const own = asTable(data);
  if (own) return [{ name, grid: own }];
  if (!isRecord(data)) return [];
  return Object.entries(data).flatMap(([k, v]) => { const grid = asTable(v); return grid ? [{ name: cleanName(k) || name, grid }] : []; });
}

// ── Word and Excel (zipped XML) ─────────────────────────────────────────────

type XmlToken = { open?: string; close?: string; attrs?: string; self?: boolean; text?: string };

function* xmlTokens(xml: string): Generator<XmlToken> {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|([^<]+)/g;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    if (m[5] !== undefined) yield { text: unescapeXml(m[5]) };
    else if (m[2]) yield m[1] ? { close: m[2] } : { open: m[2], attrs: m[3], self: !!m[4] };
  }
}
const unescapeXml = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(lt|gt|amp|quot|apos));/gi, (_, d, h, n) =>
    n ? { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }[String(n).toLowerCase() as "lt"]! : String.fromCodePoint(d ? Number(d) : parseInt(h, 16)));
const attr = (attrs: string | undefined, name: string) => {
  const m = (attrs ?? "").match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`));
  return m ? unescapeXml(m[1] ?? m[2] ?? "") : undefined;
};

/** A Word file's text: headings, lists, bold / italic / underline / strike. Tables become "a | b" lines. */
export function docxBlocks(documentXml: string, stylesXml = "", numberingXml = ""): { blocks: PlainBlock[]; pictures: number } {
  // Style IDs are translated ("berschrift1") but the built-in names never are ("heading 1").
  const heading = new Map<string, PlainBlock["type"]>();
  let styleId = "";
  for (const k of xmlTokens(stylesXml)) {
    if (k.open === "w:style") styleId = attr(k.attrs, "w:styleId") ?? "";
    else if (k.open === "w:name" && styleId) {
      const n = (attr(k.attrs, "w:val") ?? "").toLowerCase();
      const lvl = n === "title" ? 1 : Number(n.match(/^heading ([1-9])$/)?.[1] ?? 0);
      if (lvl) heading.set(styleId, `h${Math.min(lvl, 3)}` as "h1");
      styleId = "";
    }
  }
  const bulletDefs = new Set<string>();
  const numToDef = new Map<string, string>();
  let def = "", num = "", level = "";
  for (const k of xmlTokens(numberingXml)) {
    if (k.open === "w:abstractNum") def = attr(k.attrs, "w:abstractNumId") ?? "";
    else if (k.open === "w:lvl") level = attr(k.attrs, "w:ilvl") ?? "";
    else if (k.open === "w:numFmt" && level === "0" && attr(k.attrs, "w:val") === "bullet") bulletDefs.add(def);
    else if (k.open === "w:num") num = attr(k.attrs, "w:numId") ?? "";
    else if (k.open === "w:abstractNumId") numToDef.set(num, attr(k.attrs, "w:val") ?? "");
  }

  type Run = PlainBlock["runs"][number];
  type Para = { runs: Run[]; style: string; num: string };
  const blocks: PlainBlock[] = [];
  let pictures = 0;
  let skip = 0; // inside mc:Fallback, which repeats what came before it
  const paras: Para[] = []; // text boxes put paragraphs inside a paragraph
  let run: Run | null = null;
  let inRunProps = false, inText = false;
  const table: { cells: string[]; depth: number } = { cells: [], depth: 0 };
  const on = (attrs?: string) => !/^(0|false|none|off)$/.test(attr(attrs, "w:val") ?? "1");
  const add = (text: string) => {
    const p = paras[paras.length - 1];
    if (!p) return;
    const last = p.runs[p.runs.length - 1];
    const next: Run = { ...(run ?? {}), text };
    if (last && !last.bold === !next.bold && !last.italic === !next.italic && !last.underline === !next.underline && !last.strike === !next.strike) last.text += text;
    else p.runs.push(next);
  };
  for (const k of xmlTokens(documentXml)) {
    if (k.open === "mc:Fallback" && !k.self) skip++;
    else if (k.close === "mc:Fallback") skip--;
    if (skip) continue;
    if (k.text !== undefined) { if (inText) add(k.text); continue; }
    switch (k.open) {
      case "w:p": if (!k.self) paras.push({ runs: [], style: "", num: "" }); break;
      case "w:pStyle": if (paras.length) paras[paras.length - 1].style = attr(k.attrs, "w:val") ?? ""; break;
      case "w:numId": if (paras.length) paras[paras.length - 1].num = attr(k.attrs, "w:val") ?? ""; break;
      case "w:r": run = { text: "" }; break;
      case "w:rPr": inRunProps = !!run && !k.self; break;
      case "w:b": if (inRunProps && run) run.bold = on(k.attrs); break;
      case "w:i": if (inRunProps && run) run.italic = on(k.attrs); break;
      case "w:strike": if (inRunProps && run) run.strike = on(k.attrs); break;
      case "w:u": if (inRunProps && run) run.underline = on(k.attrs); break;
      case "w:t": inText = !k.self; break;
      case "w:tab": if (run && !inRunProps) add("\t"); break;
      case "w:noBreakHyphen": add("-"); break;
      case "w:br": if ((attr(k.attrs, "w:type") ?? "textWrapping") === "textWrapping") add("\n"); break;
      case "w:drawing": case "w:pict": pictures++; break;
      case "w:tbl": table.depth++; break;
      case "w:tr": if (table.depth === 1) table.cells = []; break;
      case "w:tc": if (table.depth === 1) table.cells.push(""); break;
    }
    switch (k.close) {
      case "w:t": inText = false; break;
      case "w:rPr": inRunProps = false; break;
      case "w:r": run = null; break;
      case "w:tbl": table.depth--; break;
      case "w:tr": if (table.depth === 1 && table.cells.some((c) => c)) blocks.push({ type: "p", runs: [{ text: table.cells.join(" | ") }] }); break;
      case "w:p": {
        const p = paras.pop();
        if (!p) break;
        const text = p.runs.map((r) => r.text).join("");
        if (!text.trim()) break;
        if (table.depth) {
          if (table.cells.length) table.cells[table.cells.length - 1] += (table.cells[table.cells.length - 1] ? " " : "") + text.replace(/\s*\n\s*/g, " ").trim();
          break;
        }
        const type = heading.get(p.style) ?? (p.num && p.num !== "0" ? (bulletDefs.has(numToDef.get(p.num) ?? "") ? "bullet" : "number") : "p");
        // A heading's own bold is part of the style, not something the writer marked.
        blocks.push({ type, runs: type.startsWith("h") ? p.runs.map((r) => ({ ...r, bold: false })) : p.runs });
        break;
      }
    }
  }
  return { blocks, pictures };
}

const colIndex = (ref: string) => [...(ref.match(/^[A-Z]+/)?.[0] ?? "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** One Excel sheet as rows of text. `dateStyles` = cell styles that show a date. */
export function sheetGrid(sheetXml: string, shared: string[], dateStyles: Set<string>, epoch1904 = false): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let col = -1, type = "", style = "", value = "", reading = false;
  for (const k of xmlTokens(sheetXml)) {
    if (k.text !== undefined) { if (reading) value += k.text; continue; }
    if (k.open === "row") { row = []; col = -1; }
    else if (k.open === "c") {
      const ref = attr(k.attrs, "r");
      col = ref ? colIndex(ref) : col + 1;
      type = attr(k.attrs, "t") ?? "n"; style = attr(k.attrs, "s") ?? ""; value = "";
    } else if ((k.open === "v" || k.open === "t") && !k.self) reading = true;
    if (k.close === "v" || k.close === "t") reading = false;
    else if (k.close === "c") {
      let out = value;
      if (type === "s") out = shared[Number(value)] ?? "";
      else if (type === "b") out = value === "1" ? "true" : "false";
      else if (type === "e") out = "";
      else if (type === "n" && value && dateStyles.has(style)) out = excelDate(Number(value), epoch1904);
      else if (type === "n" && value) out = String(Number(Number(value).toPrecision(15))); // 0.1 is stored as 0.10000000000000001
      while (row.length < col) row.push("");
      row[col] = out;
    } else if (k.close === "row") rows.push(row);
  }
  return rows;
}

function excelDate(serial: number, epoch1904: boolean): string {
  const d = new Date(Date.UTC(epoch1904 ? 1904 : 1899, epoch1904 ? 0 : 11, epoch1904 ? 1 : 30) + Math.round(serial * 86400000));
  if (Number.isNaN(d.getTime())) return String(serial);
  const iso = d.toISOString();
  if (serial < 1) return iso.slice(11, 16);
  return Number.isInteger(serial) ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

async function openZip(bytes: Uint8Array): Promise<(path: string) => Promise<string>> {
  const zip = await JSZip.loadAsync(bytes);
  return async (path) => (await zip.file(path)?.async("string")) ?? "";
}

export async function readDocx(bytes: Uint8Array) {
  const read = await openZip(bytes);
  const xml = await read("word/document.xml");
  if (!xml) throw new Error("not a Word file");
  return docxBlocks(xml, await read("word/styles.xml"), await read("word/numbering.xml"));
}

export async function readXlsx(bytes: Uint8Array): Promise<{ name: string; grid: string[][] }[]> {
  const read = await openZip(bytes);
  const book = await read("xl/workbook.xml");
  if (!book) throw new Error("not an Excel file");
  const rels = new Map<string, string>();
  for (const k of xmlTokens(await read("xl/_rels/workbook.xml.rels"))) {
    if (k.open === "Relationship") rels.set(attr(k.attrs, "Id") ?? "", (attr(k.attrs, "Target") ?? "").replace(/^\/?(xl\/)?/, "xl/"));
  }
  const shared: string[] = [];
  let reading = false, phonetic = false;
  for (const k of xmlTokens(await read("xl/sharedStrings.xml"))) {
    if (k.open === "si") shared.push("");
    else if (k.open === "rPh") phonetic = !k.self; // reading aids over Japanese text
    else if (k.close === "rPh") phonetic = false;
    else if (k.open === "t") reading = !k.self && !phonetic;
    else if (k.close === "t") reading = false;
    else if (k.text !== undefined && reading) shared[shared.length - 1] += k.text;
  }
  // Which cell styles are dates: Excel stores those as day numbers.
  const dateFormats = new Set(["14", "15", "16", "17", "18", "19", "20", "21", "22", "45", "46", "47"]);
  const dateStyles = new Set<string>();
  let inXfs = false, xf = 0;
  for (const k of xmlTokens(await read("xl/styles.xml"))) {
    if (k.open === "numFmt") {
      const code = (attr(k.attrs, "formatCode") ?? "").replace(/"[^"]*"|\\.|\[[^\]]*\]/g, "");
      if (/[ymdhs]/i.test(code)) dateFormats.add(attr(k.attrs, "numFmtId") ?? "");
    } else if (k.open === "cellXfs") inXfs = true;
    else if (k.close === "cellXfs") inXfs = false;
    else if (k.open === "xf" && inXfs) { if (dateFormats.has(attr(k.attrs, "numFmtId") ?? "")) dateStyles.add(String(xf)); xf++; }
  }
  const out: { name: string; grid: string[][] }[] = [];
  const is1904 = /<workbookPr[^>]*date1904="(1|true)"/.test(book);
  for (const k of xmlTokens(book)) {
    if (k.open !== "sheet" || /hidden/i.test(attr(k.attrs, "state") ?? "")) continue;
    const xml = await read(rels.get(attr(k.attrs, "r:id") ?? "") ?? "");
    if (xml) out.push({ name: attr(k.attrs, "name") ?? "", grid: sheetGrid(xml, shared, dateStyles, is1904) });
  }
  return out;
}

// ── Text and Markdown ───────────────────────────────────────────────────────

/** A plain text file: one paragraph per line, exactly as written. */
export const textBlocks = (text: string): PlainBlock[] =>
  unwrap(text.replace(/\r\n?/g, "\n").split("\n")).filter((l) => l.trim()).map((l) => ({ type: "p", runs: [{ text: l.replace(/\s+$/, "") }] }));

// Files wrapped by hand at ~80 characters: join the lines of a paragraph again. Anything with
// shorter lines (a script, a poem) keeps its line breaks.
function unwrap(lines: string[], isText: (l: string) => boolean = (l) => !!l.trim()): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    if (!isText(lines[i])) { out.push(lines[i++]); continue; }
    let j = i;
    while (j < lines.length && isText(lines[j])) j++;
    const block = lines.slice(i, j);
    const body = block.slice(0, -1).map((l) => l.trimEnd());
    if (body.length >= 2 && body.every((l) => l.length >= 60 && l.length <= 100)) out.push(block.map((l) => l.trim()).join(" "));
    else out.push(...block);
    i = j;
  }
  return out;
}

const escapeMd = (s: string) =>
  s.replace(/([\\*_~`[\]<>|])/g, "\\$1").replace(/^(\s*)([#+-])/, "$1\\$2").replace(/^(\s*\d+)([.)])/, "$1\\$2");

export type RecordFinder = (nameOrId: string, tableSlug?: string) => { col: Collection; rowId: Id } | null;

/** Finds the record a [[wiki link]] means: its name or ID, only when exactly one record has it. */
export function recordFinder(collections: Collection[]): RecordFinder {
  const key = (s: unknown) => String(s ?? "").normalize("NFKC").trim().toLowerCase();
  const index = new Map<string, { col: Collection; rowId: Id }[]>();
  for (const col of collections) for (const r of col.rows) {
    for (const k of new Set([key(r.values["id"]), key(r.values["name"])])) if (k) index.set(k, [...(index.get(k) ?? []), { col, rowId: r.id }]);
  }
  return (name, slug) => {
    const hits = (index.get(key(name)) ?? []).filter((h) => !slug || toSlug(h.col.name) === slug);
    return hits.length === 1 ? hits[0] : null;
  };
}

/** Markdown as other apps write it → the Markdown markdownToRich reads. */
export function prepareMarkdown(source: string, find: RecordFinder): { md: string; refs: { col: Collection; rowId: Id }[]; pictures: number } {
  const refs: { col: Collection; rowId: Id }[] = [];
  let pictures = 0;
  const link = (text: string, hit: { col: Collection; rowId: Id }) => { refs.push(hit); return `[${text}](record:${refs.length - 1})`; };
  const plain = (s: string) => s.replace(/\\?([[\]])/g, "\\$1");
  const inline = (s: string) => s
    .replace(/!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g, (_, f: string) => { pictures++; return plain(`[${f}]`); })
    .replace(/!\[((?:\\.|[^\]\\])*)\]\(([^)]*)\)/g, (_, alt: string, src: string) => { pictures++; return plain(`[${alt || src.split("/").pop()}]`); })
    .replace(/\[\[([^\]|#]*)(#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, name: string, part: string | undefined, shown: string | undefined) => {
      const hit = name ? find(name.split("/").pop()!) : null;
      const text = (shown || name || (part ?? "").replace(/^#\^?/, "")).trim();
      return hit ? link(plain(text), hit) : text;
    })
    .replace(/(?<!\\)\[((?:\\.|[^\]\\])*)\]\((<[^>]*>|(?:[^()\s]|\([^()]*\))*)(?:\s+"[^"]*")?\)/g, (all, text: string, target: string) => {
      const url = target.replace(/^<|>$/g, "");
      if (/^record:\d+$/.test(url)) return all; // made just above
      const own = url.match(/([^/]+)\.json#(.+)$/); // a link in a document this app wrote
      const hit = own ? find(decodeURIComponent(own[2]), own[1]) : null;
      if (hit) return link(text, hit);
      return /^(https?:|mailto:)/i.test(url) && url !== text ? `${text} (${url.replace(/_/g, "\\_")})` : text;
    })
    .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, (_, u: string) => u.replace(/_/g, "\\_"))
    .replace(/==(?=\S)([^=]+?)==/g, "$1")
    .replace(/<br\s*\/?>/gi, " ");
  const outsideCode = (s: string) => s.split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part : inline(part))).join("");

  const lines = source.replace(/\r\n?/g, "\n").replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const out: string[] = [];
  let i = 0;
  // Properties at the top of a note (Obsidian): kept as plain lines.
  if (/^---\s*$/.test(lines[0] ?? "")) {
    const end = lines.findIndex((l, n) => n > 0 && /^(---|\.\.\.)\s*$/.test(l));
    if (end > 0 && lines.slice(1, end).every((l) => !l.trim() || /^\s*([\w -]+:|- |#)/.test(l) || /^\s{2,}/.test(l))) {
      for (const l of lines.slice(1, end)) if (l.trim()) out.push(escapeMd(l.trim()));
      out.push("");
      i = end + 1;
    }
  }
  const special = /^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||```|~~~|(-{3,}|\*{3,}|_{3,}|=+)\s*$)/;
  const rest = lines.slice(i);
  let fence = "";
  const marked: { text: string; code: boolean }[] = [];
  for (const l of rest) {
    const f = l.match(/^\s*(```+|~~~+)/)?.[1][0] ?? "";
    if (f && (!fence || fence === f)) { fence = fence ? "" : f; marked.push({ text: "", code: false }); continue; }
    marked.push({ text: l, code: !!fence });
  }
  let n = 0;
  while (n < marked.length) {
    if (marked[n].code) { out.push(escapeMd(marked[n].text.trimEnd())); n++; continue; }
    let m = n;
    while (m < marked.length && !marked[m].code) m++;
    const text = unwrap(marked.slice(n, m).map((x) => x.text), (l) => !!l.trim() && !special.test(l) && !/^(\s{4}|\t)/.test(l));
    for (let k = 0; k < text.length; k++) {
      let l = text[k];
      const next = text[k + 1] ?? "";
      // Underlined headings.
      if (l.trim() && !special.test(l) && /^\s*(=+|-{2,})\s*$/.test(next)) { out.push(`${next.trim()[0] === "=" ? "#" : "##"} ${outsideCode(l.trim())}`); k++; continue; }
      if (/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(l)) continue; // the line under a table's head
      l = l.replace(/^(\s*)((>\s?(?!!))+)/, "$1");
      if (/^\s*\|.*\|\s*$/.test(l)) l = l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim()).join(" | ");
      l = l.replace(/^(\s*[-*+]\s+)\[([ xX])\]\s+/, (_, b: string, x: string) => `${b}${x === " " ? "☐" : "☑"} `);
      l = l.replace(/^(\s*#{1,6}\s.*?)\s+#+\s*$/, "$1").replace(/\\$/, "");
      out.push(outsideCode(l));
    }
    n = m;
  }
  return { md: out.join("\n"), refs, pictures };
}

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;
const LETTER = /\p{L}/u;

/** A document ready to store: rich text, plain text and the links into records. */
export function buildImportedDoc(source: DocSource, docId: Id, collections: Collection[], find: RecordFinder) {
  let state: any;
  if ("blocks" in source) state = blocksToRich(source.blocks);
  else {
    const { md, refs } = prepareMarkdown(source.md, find);
    const color = new Map(collections.map((c) => [c.id, c.color]));
    state = markdownToRich(md, (ref) => {
      const hit = refs[Number(ref)];
      const row = hit?.col.rows.find((r) => r.id === hit.rowId);
      return row ? { collection: hit.col, row } : "missing";
    }, (id) => color.get(id)).state;
  }
  for (const b of state.root.children) {
    const text = JSON.stringify(b.children ?? []).match(/"text":"((?:\\.|[^"\\])*)"/g)?.map((x) => x.slice(8, -1)).join("") ?? "";
    const first = [...text].find((c) => LETTER.test(c));
    if (first && RTL.test(first)) { b.direction = "rtl"; if (b.type === "list") for (const li of b.children) li.direction = "rtl"; }
  }
  const { content, links } = deriveTextAndLinks(state, docId);
  return { richContent: JSON.stringify(state), content, links };
}

// ── Reading a batch ─────────────────────────────────────────────────────────

const IMAGE = /^(png|jpe?g|gif|webp|bmp|svg|aseprite|ase|psd|glb|gltf|fbx|obj|wav|ogg|mp3|flac)$/;

export async function readImportFiles(files: RawFile[]): Promise<ImportItem[]> {
  const items: ImportItem[] = [];
  let n = 0;
  const key = () => `i${n++}`;
  for (const f of files) {
    const parts = f.path.split("/").filter(Boolean);
    const file = parts[parts.length - 1] ?? f.path;
    const folder = parts.slice(0, -1).map(cleanName).filter(Boolean);
    const ext = extOf(file);
    const skip = (reason: SkipReason) => items.push({ key: key(), file, kind: "skip", reason });
    if (IMAGE.test(ext)) { skip("image"); continue; }
    if (!IMPORT_ACCEPT.split(",").includes(`.${ext}`)) { skip("type"); continue; }
    if (f.size > MAX_BYTES) { skip("big"); continue; }
    const addTables = (list: { name: string; grid: string[][] }[]) => {
      let added = 0, big = false;
      for (const t of list) {
        const grid = withHeader(t.grid);
        if (!grid) continue;
        if (grid.length - 1 > MAX_IMPORT_ROWS) { big = true; continue; }
        items.push({ key: key(), file, kind: "table", name: t.name, folder, grid });
        added++;
      }
      if (big) skip("big");
      else if (!added) skip("empty");
    };
    try {
      const bytes = await f.bytes();
      const name = stem(file);
      if (ext === "docx") {
        const { blocks, pictures } = await readDocx(bytes);
        if (!blocks.length) skip("empty");
        else items.push({ key: key(), file, kind: "doc", title: name, folder, source: { blocks }, pictures });
      } else if (ext === "xlsx") {
        const sheets = (await readXlsx(bytes)).filter((s) => withHeader(s.grid));
        // "Sheet1" says nothing, so a file with one sheet is named after the file.
        addTables(sheets.map((s) => ({ name: sheets.length === 1 ? name : cleanName(s.name) || name, grid: s.grid })));
      } else if (ext === "json") {
        const list = jsonTables(JSON.parse(decodeText(bytes)), name);
        if (list.length) addTables(list); else skip("noList");
      } else if (ext === "csv" || ext === "tsv") {
        addTables([{ name, grid: parseCsv(decodeText(bytes), ext === "tsv" ? "\t" : undefined) }]);
      } else {
        const text = decodeText(bytes);
        if (!text.trim()) { skip("empty"); continue; }
        const source: DocSource = ext === "txt" ? { blocks: textBlocks(text) } : { md: text };
        items.push({ key: key(), file, kind: "doc", title: name, folder, source, pictures: "md" in source ? prepareMarkdown(text, () => null).pictures : 0 });
      }
    } catch {
      skip("unreadable");
    }
  }
  return items;
}

/** A name no other item in that folder has, also as a file name on disk ("Orun", "Orun 2"). */
export function freeName(name: string, folder: string[], taken: Set<string>): string {
  let out = name;
  for (let n = 2; taken.has(vaultSegments(folder, out).join("/")); n++) out = `${name} ${n}`;
  taken.add(vaultSegments(folder, out).join("/"));
  return out;
}

/** The table a file most likely belongs to: the only one with its name. */
export function matchingTable(name: string, collections: Collection[]): Collection | null {
  const hits = collections.filter((c) => toSlug(c.name) === toSlug(name));
  return hits.length === 1 ? hits[0] : null;
}

export const newTableSchema = (): CollectionField[] => [
  { id: "id", label: "ID", type: "string" },
  { id: "name", label: "Name", type: "string" },
  { id: "description", label: "Description", type: "text" },
];
