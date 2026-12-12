// Redacted text: spoilers and hidden lore that only the author sees.
//
// In the editor, redacted text is a Lexical text format bit (Lexical's "highlight"
// bit, 1 << 7, which the app uses for nothing else). It's stored in the document's
// rich JSON like bold or italic, so it needs no new node type, survives copy/paste
// and undo, and works on record-link chips too.
//
// Redacted text never reaches the public wiki: `redactForWiki` swaps every redacted
// run for a block of "█" (length rounded up, so the bar doesn't give away the exact
// word length), turns redacted link chips into plain text, rebuilds the plain
// `content` and recomputes every link's offsets from the masked document. The
// author's own project, the engine files and the MCP tools keep the real text.
//
// Pure: no React, Lexical runtime, DOM or Supabase, so the MCP server and the edge
// functions can import it.
import type { EntityLink } from "../types";

export const REDACT_FORMAT = 1 << 7;

// A serialized Lexical node, as far as this code needs to know.
export type LexNode = { type?: string; text?: string; format?: number | string; children?: LexNode[]; [key: string]: unknown };
export type LexState = { root: LexNode };
export const REDACT_CHAR = "█"; // █

export const isRedacted = (node: LexNode): boolean =>
  typeof node?.format === "number" && (node.format & REDACT_FORMAT) !== 0;

// Length of the bar shown for a redacted run of `n` characters.
export const maskLength = (n: number): number => Math.max(6, Math.ceil(n / 6) * 6);

const isTextLike = (n: LexNode) => n?.type === "text" || n?.type === "entity-link";
const isElement = (n: LexNode) => Array.isArray(n?.children);

// Plain text of a Lexical node, exactly as Lexical's getTextContent() builds it
// (text verbatim, linebreak and horizontal rule = "\n", non-inline element siblings
// separated by "\n\n"). Entity-link offsets are offsets into this string.
// `onText` is called for every text-like node with its start offset.
export function lexicalPlainText(node: LexNode | LexState, onText?: (n: LexNode, start: number) => void): string {
  let out = "";
  const walk = (n: LexNode) => {
    if (isTextLike(n)) {
      onText?.(n, out.length);
      out += String(n.text ?? "");
      return;
    }
    if (n?.type === "linebreak" || n?.type === "horizontalrule") {
      out += "\n";
      return;
    }
    if (!isElement(n)) return;
    const kids: LexNode[] = n.children ?? [];
    kids.forEach((c, i) => {
      walk(c);
      if (isElement(c) && i !== kids.length - 1 && c.type !== "link") out += "\n\n";
    });
  };
  walk(("root" in node && node.root ? node.root : node) as LexNode);
  return out;
}

const parseRich = (rich: unknown): LexState | null => {
  if (!rich) return null;
  if (typeof rich === "object") return (rich as LexState).root ? structuredClone(rich as LexState) : null;
  if (typeof rich !== "string" || !rich.trim()) return null;
  try {
    const p = JSON.parse(rich);
    return p?.root ? p : null;
  } catch {
    return null;
  }
};

// Does this rich document contain any redacted text?
export function hasRedaction(rich: unknown): boolean {
  const state = typeof rich === "string" ? (rich.includes('"format"') ? parseRich(rich) : null) : parseRich(rich);
  if (!state) return false;
  let found = false;
  const walk = (n: LexNode) => {
    if (found || !n) return;
    if (isTextLike(n) && isRedacted(n) && String(n.text ?? "").length > 0) found = true;
    else if (isElement(n)) (n.children ?? []).forEach(walk);
  };
  walk(state.root);
  return found;
}

export interface RedactedBody {
  richContent: string;
  content: string;
  entityLinks: EntityLink[];
  redactedCount: number;
}

// Mask every redacted run in a document body for publishing.
export function redactForWiki(richContent: unknown, content: string, links: EntityLink[]): RedactedBody {
  const state = parseRich(richContent);
  if (!state) {
    return { richContent: typeof richContent === "string" ? richContent : "", content, entityLinks: links, redactedCount: 0 };
  }

  // Where every text node starts in the original plain text. Links may exist only
  // as offsets (the seed project's, until the doc is opened, has no chip nodes).
  const origStart = new Map<LexNode, number>();
  lexicalPlainText(state, (n, start) => origStart.set(n, start));

  let redactedCount = 0;
  const maskChildren = (el: LexNode) => {
    const out: LexNode[] = [];
    let run: LexNode[] = [];
    const flush = () => {
      if (!run.length) return;
      const len = run.reduce((s, n) => s + String(n.text ?? "").length, 0);
      if (len > 0) {
        redactedCount++;
        out.push({ type: "text", text: REDACT_CHAR.repeat(maskLength(len)), format: REDACT_FORMAT, detail: 0, mode: "normal", style: "", version: 1 });
      }
      run = [];
    };
    for (const c of el.children as LexNode[]) {
      if (isTextLike(c) && isRedacted(c)) {
        run.push(c);
        continue;
      }
      flush();
      if (isElement(c)) maskChildren(c);
      out.push(c);
    }
    flush();
    el.children = out;
  };
  maskChildren(state.root);
  if (redactedCount === 0) {
    return { richContent: typeof richContent === "string" ? richContent : JSON.stringify(richContent), content, entityLinks: links, redactedCount: 0 };
  }

  // Rebuild the plain text and every surviving link's offsets from the masked tree.
  const byId = new Map<string, EntityLink>();
  for (const l of links) if (l?.id) byId.set(String(l.id), l);
  const nextLinks: EntityLink[] = [];
  const seen = new Set<string>();
  const kept: { node: LexNode; from: number; to: number }[] = [];
  const text = lexicalPlainText(state, (n, start) => {
    const len = String(n.text ?? "").length;
    const o = origStart.get(n);
    if (o !== undefined && !isRedacted(n)) kept.push({ node: n, from: o, to: start });
    if (n.type !== "entity-link") return;
    const l = byId.get(String(n.linkId ?? ""));
    if (l) {
      nextLinks.push({ ...l, start, end: start + len });
      seen.add(String(l.id));
    }
  });
  // Offset-only links: follow the (unredacted) text node they sit in.
  for (const l of links) {
    if (seen.has(String(l.id))) continue;
    const hit = kept.find((k) => l.start >= k.from && l.end <= k.from + String(k.node.text ?? "").length);
    if (!hit) continue; // inside or across redacted text: dropped
    const shift = hit.to - hit.from;
    nextLinks.push({ ...l, start: l.start + shift, end: l.end + shift });
  }
  nextLinks.sort((a, b) => a.start - b.start);
  return { richContent: JSON.stringify(state), content: text, entityLinks: nextLinks, redactedCount };
}
