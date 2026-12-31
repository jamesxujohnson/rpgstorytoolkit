// Pure helpers for reading and writing the app's rich text (Lexical JSON) without a
// Lexical editor, for the MCP server (Node / Vercel edge, no DOM). Keep this file free
// of Tauri / Supabase / React imports.
//
// A document stores `richContent` (Lexical JSON, source of truth), `content` (plain
// text) and `entityLinks` (offsets of each record link in `content`). Record links are
// `entity-link` nodes ("chips"). The offsets here mirror the app's own derivation in
// src/editor/linkEngine.ts: top-level blocks are joined by "\n\n" and only text nodes
// (incl. chips) count towards link offsets.
//
// The MCP shows and accepts documents as Markdown, with record links written as
//   [visible text](record:Table#RECORD_ID)
// A link whose text is the record's display name becomes a "label" chip (it follows
// renames, like a single-word link in the app); any other text stays as written.
import { chipModeFor } from "../editor/chipText";
import type { Collection, CollectionRow, EntityLink, Id } from "../types";

// Lexical text format bits.
const BOLD = 1, ITALIC = 2, STRIKE = 4, UNDERLINE = 8, CODE = 16, REDACT = 128, SPOILER = 1024; // REDACT = Lexical highlight bit, SPOILER = capitalize bit, see src/wiki/redact.ts

export interface RecordRef {
  collection: Collection;
  row: CollectionRow;
}

export type RefResolver = (ref: string) => RecordRef | string; // string = error message

export const recordLabel = (row: CollectionRow): string => String(row.values["name"] || row.values["id"] || row.id);
export const recordKey = (row: CollectionRow): string => String(row.values["id"] || row.id);
export const recordRef = (col: Collection, row: CollectionRow): string => `${col.name}#${recordKey(row)}`;

const newId = () => crypto.randomUUID();

// ── Node builders ────────────────────────────────────────────────────────────

const textNode = (text: string, format = 0) => ({ type: "text", text, format, detail: 0, mode: "normal", style: "", version: 1 });

const chipNode = (text: string, format: number, data: { linkId: string; collectionId: string; entityId: string; linkMode: "label" | "text"; color?: string }) => ({
  ...textNode(text, format),
  type: "entity-link",
  linkId: data.linkId,
  collectionId: data.collectionId,
  entityId: data.entityId,
  linkMode: data.linkMode,
  color: data.color ?? "#4f8cff",
});

// A Lexical list block (ListNode JSON) of one-line items.
const listNode = (listType: "bullet" | "number", items: any[][]) => ({
  type: "list",
  listType,
  start: 1,
  tag: listType === "number" ? "ol" : "ul",
  children: items.map((children, i) => ({ type: "listitem", value: i + 1, children, format: "", indent: 0, version: 1, direction: "ltr" })),
  format: "",
  indent: 0,
  version: 1,
  direction: "ltr",
});

const blockNode = (type: "paragraph" | "heading", children: any[], tag?: string) => ({
  type,
  ...(tag ? { tag } : {}),
  children,
  format: "",
  indent: 0,
  version: 1,
  direction: "ltr",
  ...(type === "paragraph" ? { textFormat: 0, textStyle: "" } : {}),
});

const hrNode = () => ({ type: "horizontalrule", version: 1 });

const wrapRoot = (children: any[]) => ({
  root: { type: "root", children: children.length ? children : [blockNode("paragraph", [])], format: "", indent: 0, version: 1, direction: "ltr" },
});

// ── Parsing stored rich content ──────────────────────────────────────────────

// Parse stored rich JSON, or synthesize paragraphs from plain text (blocks split on
// "\n\n", like the app's loadRichContent) when there is none.
export function parseRich(richContent: string | undefined, content: string): any {
  if (richContent) {
    try {
      const parsed = JSON.parse(richContent);
      if (parsed?.root && Array.isArray(parsed.root.children)) return parsed;
    } catch { /* fall through */ }
  }
  const blocks = String(content ?? "").split("\n\n");
  return wrapRoot(blocks.map((b) => blockNode("paragraph", b ? [textNode(b)] : [])));
}

const isTextLike = (n: any) => n && (n.type === "text" || n.type === "entity-link");

// Text-like nodes in reading order, each with its global start offset, and the plain
// text, both exactly like Lexical's root.getTextContent(): text verbatim, line break and
// horizontal rule = "\n", tab = "\t", and "\n\n" after every block element (paragraph,
// heading, list, list item, ...) except the last child of its parent.
function walkText(state: any): { text: string; nodes: { node: any; parent: any; start: number }[] } {
  const nodes: { node: any; parent: any; start: number }[] = [];
  let text = "";
  const visit = (node: any, parent: any) => {
    if (isTextLike(node)) {
      nodes.push({ node, parent, start: text.length });
      text += String(node.text ?? "");
    } else if (node?.type === "linebreak" || node?.type === "horizontalrule") {
      text += "\n";
    } else if (node?.type === "tab") {
      text += "\t";
    } else if (Array.isArray(node?.children)) {
      const kids: any[] = node.children;
      kids.forEach((c, i) => {
        visit(c, node);
        if (Array.isArray(c?.children) && c.type !== "link" && i !== kids.length - 1) text += "\n\n";
      });
    }
  };
  visit(state.root, null);
  return { text, nodes: nodes.map((n) => ({ ...n, parent: n.parent === state.root ? null : n.parent })) };
}

function indexTextNodes(state: any): { node: any; parent: any; start: number }[] {
  return walkText(state).nodes;
}

// Plain text like Lexical's root.getTextContent().
function plainText(state: any): string {
  return walkText(state).text;
}

// Derive `content` + `entityLinks` from a rich state (linkEngine collectLinksAndText).
export function deriveTextAndLinks(state: any, docId: Id): { content: string; links: EntityLink[] } {
  const links: EntityLink[] = [];
  for (const { node, start } of indexTextNodes(state)) {
    if (node.type !== "entity-link") continue;
    links.push({ id: node.linkId, docId, collectionId: node.collectionId, entityId: node.entityId, start, end: start + String(node.text ?? "").length });
  }
  return { content: plainText(state), links };
}

export const richHasChips = (state: any) => indexTextNodes(state).some((x) => x.node.type === "entity-link");

// Turn legacy offset-based links (no chips in the rich state) into chips, like the app's
// migrateDocToChips. Mutates and returns `state`.
export function ensureChips(state: any, content: string, links: EntityLink[], labelOf: (cid: Id, eid: Id) => string | null, colorOf: (cid: Id) => string | undefined): any {
  if (richHasChips(state) || !links.length) return state;
  const sorted = [...links].filter((l) => l.end > l.start).sort((a, b) => b.start - a.start);
  for (const l of sorted) {
    const covered = content.slice(l.start, l.end);
    const label = labelOf(l.collectionId, l.entityId);
    const useLabel = label != null && chipModeFor(covered, label) === "label";
    wrapRange(state, l.start, l.end, useLabel ? label! : covered, {
      linkId: l.id, collectionId: l.collectionId, entityId: l.entityId, linkMode: useLabel ? "label" : "text", color: colorOf(l.collectionId),
    });
  }
  return state;
}

// Replace the text covering [start,end) with a chip (linkEngine wrapRangeAsChip).
function wrapRange(state: any, start: number, end: number, chipText: string, data: Parameters<typeof chipNode>[2]): boolean {
  const covered = indexTextNodes(state).filter(({ node, start: ns }) => {
    const ne = ns + String(node.text ?? "").length;
    return !(ne <= start || ns >= end) && node.type === "text";
  });
  if (!covered.length) return false;
  const first = covered[0];
  const last = covered[covered.length - 1];
  // Only wrap within one parent (a link never spans blocks).
  if (first.parent !== last.parent || !first.parent) return false;
  const before = String(first.node.text).slice(0, Math.max(0, start - first.start));
  const after = String(last.node.text).slice(Math.max(0, end - last.start));
  const inserts: any[] = [];
  if (before) inserts.push(textNode(before, first.node.format ?? 0));
  inserts.push(chipNode(chipText, first.node.format ?? 0, data));
  if (after) inserts.push(textNode(after, last.node.format ?? 0));
  const kids: any[] = first.parent.children;
  const i0 = kids.indexOf(first.node);
  const i1 = kids.indexOf(last.node);
  kids.splice(i0, i1 - i0 + 1, ...inserts);
  return true;
}

// ── Markdown out ─────────────────────────────────────────────────────────────

const escapeMd = (s: string) => s.replace(/([\\*_~`[\]])/g, "\\$1").replace(/\|(?=\|)/g, "\\|").replace(/>(?=!)/g, "\\>");

function fmtWrap(text: string, format: number): string {
  if (!text) return text;
  if (format & CODE) return "`" + text.replace(/`/g, "'") + "`";
  // Keep surrounding whitespace outside the markers so the Markdown stays valid.
  const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  let inner = m[2];
  if (!inner) return text;
  if (format & UNDERLINE) inner = `<u>${inner}</u>`;
  if (format & STRIKE) inner = `~~${inner}~~`;
  if (format & ITALIC) inner = `*${inner}*`;
  if (format & BOLD) inner = `**${inner}**`;
  if (format & SPOILER) inner = `>!${inner}!<`;
  if (format & REDACT) inner = `||${inner}||`;
  return m[1] + inner + m[3];
}

// Rich state → Markdown, with chips written as [text](record:Table#ID).
export function richToMarkdown(state: any, refOf: (cid: Id, eid: Id) => string | null): string {
  const inline = (n: any): string => {
    if (n?.type === "entity-link") {
      const ref = refOf(n.collectionId, n.entityId);
      const t = escapeMd(String(n.text ?? ""));
      const fmt = (n.format ?? 0) & ~CODE;
      return ref ? fmtWrap(`[${t}](record:${ref})`, fmt) : fmtWrap(t, fmt);
    }
    if (n?.type === "text") {
      const f = n.format ?? 0;
      return fmtWrap(f & CODE ? String(n.text ?? "") : escapeMd(String(n.text ?? "")), f);
    }
    if (n?.type === "linebreak") return "  \n";
    if (Array.isArray(n?.children)) {
      // A redacted run becomes one ||...|| span, whatever formatting is inside it.
      let out = "";
      let run: typeof n.children = [];
      const flush = () => {
        if (run.length) out += fmtWrap(run.map((c: typeof n) => inline({ ...c, format: (c.format ?? 0) & ~REDACT })).join(""), REDACT);
        run = [];
      };
      for (const c of n.children) {
        if ((c?.type === "text" || c?.type === "entity-link") && ((c.format ?? 0) & REDACT)) run.push(c);
        else { flush(); out += inline(c); }
      }
      flush();
      return out;
    }
    return "";
  };
  const block = (b: any): string => {
    if (b?.type === "horizontalrule") return "---";
    if (b?.type === "heading") {
      const lvl = String(b.tag ?? "h1").toLowerCase();
      return `${lvl === "h1" ? "#" : lvl === "h2" ? "##" : "###"} ${inline(b)}`;
    }
    if (b?.type === "list") {
      return (b.children ?? []).map((li: any, i: number) => `${b.listType === "number" ? `${i + 1}.` : "-"} ${inline(li)}`).join("\n");
    }
    return inline(b);
  };
  return (state.root.children ?? []).map(block).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ── Markdown in ──────────────────────────────────────────────────────────────

const LINK_RE = /\[((?:\\.|[^\]\\])*)\]\(record:([^)]+)\)/y;

type Seg = { text: string; format: number; ref?: string };

function parseInline(s: string, format: number, out: Seg[]): void {
  let buf = "";
  const flush = () => { if (buf) { out.push({ text: buf, format }); buf = ""; } };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length) { buf += s[i + 1]; i += 2; continue; }
    if (c === "[") {
      LINK_RE.lastIndex = i;
      const m = LINK_RE.exec(s);
      if (m) {
        flush();
        out.push({ text: m[1].replace(/\\(.)/g, "$1"), format, ref: m[2].trim() });
        i = LINK_RE.lastIndex;
        continue;
      }
    }
    const tryPair = (open: string, close: string, bit: number): boolean => {
      if (!s.startsWith(open, i)) return false;
      const j = s.indexOf(close, i + open.length);
      if (j <= i + open.length) return false;
      const inner = s.slice(i + open.length, j);
      if (open.length === 1 && /^\s/.test(inner)) return false;
      flush();
      if (bit === CODE) out.push({ text: inner, format: format | CODE });
      else parseInline(inner, format | bit, out);
      i = j + close.length;
      return true;
    };
    if (c === "`" && tryPair("`", "`", CODE)) continue;
    if (c === "*" && s.startsWith("***", i) && tryPair("***", "***", BOLD | ITALIC)) continue;
    if (c === "*" && (tryPair("**", "**", BOLD) || tryPair("*", "*", ITALIC))) continue;
    if (c === "~" && tryPair("~~", "~~", STRIKE)) continue;
    if (c === "<" && tryPair("<u>", "</u>", UNDERLINE)) continue;
    if (c === "|" && tryPair("||", "||", REDACT)) continue;
    if (c === ">" && tryPair(">!", "!<", SPOILER)) continue;
    // __bold__, at a word boundary like _italic_ below.
    if (c === "_" && s[i + 1] === "_" && !/\w/.test(s[i - 1] ?? "")) {
      const j = s.indexOf("__", i + 2);
      if (j > i + 2 && !/\w/.test(s[j + 2] ?? "") && tryPair("__", "__", BOLD)) continue;
    }
    // _italic_ only at a word boundary, so snake_case and RECORD_IDS stay as they are.
    if (c === "_" && !/\w/.test(s[i - 1] ?? "")) {
      const j = s.indexOf("_", i + 1);
      if (j > i + 1 && !/\w/.test(s[j + 1] ?? "") && tryPair("_", "_", ITALIC)) continue;
    }
    buf += c;
    i++;
  }
  flush();
}

export interface MarkdownResult {
  state: any;
  errors: string[];
}

// Markdown → rich state. Supports # / ## / ### headings, --- rules, paragraphs (one per
// line; blank lines are separators), **bold**, *italic*, ~~strike~~, <u>underline</u>,
// `code` and [text](record:Table#ID) record links. "- item" / "1. item" lines become
// bullet / numbered lists (one level).
export function markdownToRich(md: string, resolve: RefResolver, colorOf: (cid: Id) => string | undefined, opts?: { singleLine?: boolean }): MarkdownResult {
  const errors: string[] = [];
  const blocks: any[] = [];
  const lines = String(md ?? "").replace(/\r\n?/g, "\n").split("\n");
  const toChildren = (text: string) => {
    const segs: Seg[] = [];
    parseInline(text, 0, segs);
    return segs.map((sg) => {
      if (!sg.ref) return textNode(sg.text, sg.format);
      const hit = resolve(sg.ref);
      if (typeof hit === "string") {
        errors.push(hit);
        return textNode(sg.text, sg.format);
      }
      const label = recordLabel(hit.row);
      const linkMode = sg.text === label ? "label" : "text";
      return chipNode(sg.text || label, sg.format, { linkId: newId(), collectionId: hit.collection.id, entityId: hit.row.id, linkMode, color: colorOf(hit.collection.id) });
    });
  };
  if (opts?.singleLine) {
    blocks.push(blockNode("paragraph", toChildren(lines.join(" ").trim())));
  } else {
    let list: { type: "bullet" | "number"; items: any[][] } | null = null;
    const endList = () => { if (list) blocks.push(listNode(list.type, list.items)); list = null; };
    for (const raw of lines) {
      const line = raw.replace(/\s+$/, "");
      if (!line.trim()) { endList(); continue; }
      const li = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line) ? null : line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/);
      if (li) {
        const type = li[1] ? "bullet" : "number";
        if (list && (list as { type: string }).type !== type) endList();
        if (!list) list = { type, items: [] };
        (list as { items: any[][] }).items.push(toChildren(li[3]));
        continue;
      }
      endList();
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) {
        const lvl = Math.min(h[1].length, 3);
        blocks.push(blockNode("heading", toChildren(h[2]), `h${lvl}`));
      } else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        blocks.push(hrNode());
      } else {
        blocks.push(blockNode("paragraph", toChildren(line)));
      }
    }
    endList();
  }
  return { state: wrapRoot(blocks), errors };
}

export type PlainBlock = {
  type: "p" | "h1" | "h2" | "h3" | "bullet" | "number" | "hr";
  runs: { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean }[];
};

// Ready-made blocks (a Word or text file, src/importFiles.ts) → rich state. "\n" in a run is a line break.
export function blocksToRich(blocks: PlainBlock[]): any {
  const out: any[] = [];
  let list: { type: "bullet" | "number"; items: any[][] } | null = null;
  const endList = () => { if (list) out.push(listNode(list.type, list.items)); list = null; };
  for (const b of blocks) {
    const children = b.runs.flatMap((r) => {
      const format = (r.bold ? BOLD : 0) | (r.italic ? ITALIC : 0) | (r.underline ? UNDERLINE : 0) | (r.strike ? STRIKE : 0);
      return r.text.split("\n").flatMap((part, i) => [...(i ? [{ type: "linebreak", version: 1 }] : []), ...(part ? [textNode(part, format)] : [])]);
    });
    if (b.type === "bullet" || b.type === "number") {
      if (list && list.type !== b.type) endList();
      if (!list) list = { type: b.type, items: [] };
      list.items.push(children);
      continue;
    }
    endList();
    out.push(b.type === "hr" ? hrNode() : b.type === "p" ? blockNode("paragraph", children) : blockNode("heading", children, b.type));
  }
  endList();
  return wrapRoot(out);
}

// ── In-place edits ───────────────────────────────────────────────────────────

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Find/replace in plain text nodes only; linked text (chips) is never touched. Returns
// the number of replacements.
export function replaceInRich(state: any, find: string, replaceWith: string, matchCase = true): number {
  if (!find) return 0;
  const re = new RegExp(escapeRegExp(find), matchCase ? "g" : "gi");
  let count = 0;
  for (const { node } of indexTextNodes(state)) {
    if (node.type !== "text") continue;
    const t = String(node.text ?? "");
    let n = 0;
    const next = t.replace(re, () => { n++; return replaceWith; });
    if (n) { node.text = next; count += n; }
  }
  // Drop text nodes emptied by a replacement.
  const prune = (n: any) => {
    if (!Array.isArray(n?.children)) return;
    n.children = n.children.filter((c: any) => !(c.type === "text" && c.text === ""));
    n.children.forEach(prune);
  };
  state.root.children.forEach(prune);
  return count;
}

// Link the `occurrence`-th (1-based) plain-text appearance of `phrase` to a record.
// Returns false when the phrase isn't found inside a single run of unlinked text.
export function linkPhrase(state: any, phrase: string, occurrence: number, target: RecordRef, color?: string): boolean {
  if (!phrase) return false;
  let seen = 0;
  for (const { node, start } of indexTextNodes(state)) {
    if (node.type !== "text") continue;
    const t = String(node.text ?? "");
    let from = 0;
    for (;;) {
      const at = t.indexOf(phrase, from);
      if (at < 0) break;
      seen++;
      if (seen === occurrence) {
        const label = recordLabel(target.row);
        return wrapRange(state, start + at, start + at + phrase.length, phrase, {
          linkId: newId(), collectionId: target.collection.id, entityId: target.row.id, linkMode: phrase === label ? "label" : "text", color,
        });
      }
      from = at + phrase.length;
    }
  }
  return false;
}

// Re-sync `label` chips to their record's current label and colour (after a rename).
// Returns true when anything changed.
export function relabelChips(state: any, labelOf: (cid: Id, eid: Id) => string | null, colorOf: (cid: Id) => string | undefined): boolean {
  let changed = false;
  for (const { node } of indexTextNodes(state)) {
    if (node.type !== "entity-link") continue;
    const color = colorOf(node.collectionId);
    if (color && color !== node.color) { node.color = color; changed = true; }
    if (node.linkMode !== "label") continue;
    const label = labelOf(node.collectionId, node.entityId);
    if (label != null && label !== node.text) { node.text = label; changed = true; }
  }
  return changed;
}

// Chips pointing at a deleted record become plain text.
export function unlinkRecord(state: any, collectionId: Id, entityId: Id): boolean {
  let changed = false;
  for (const { node, parent } of indexTextNodes(state)) {
    if (node.type !== "entity-link" || node.collectionId !== collectionId || node.entityId !== entityId || !parent) continue;
    const i = parent.children.indexOf(node);
    parent.children[i] = textNode(String(node.text ?? ""), node.format ?? 0);
    changed = true;
  }
  return changed;
}

export const serializeRich = (state: any) => JSON.stringify(state);
