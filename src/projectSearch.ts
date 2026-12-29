// Search inside the project's text: documents, record descriptions and text columns, and
// condition lines. Pure (no React, no DOM), used by the search box (QuickOpen.tsx).
// Case, accents and curly quotes are ignored; offsets always point into the original text.
import type { Id, Project } from "./types";

const isAscii = (s: string) => {
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) > 126) return false;
  return true;
};

/** Lower-case, no accents, straight quotes, and exactly as long as the input. */
export function foldText(s: string): string {
  if (isAscii(s)) return s.toLowerCase();
  let out = "";
  for (const ch of s) {
    let f = ch;
    if (ch === "\u2018" || ch === "\u2019") f = "'";
    else if (ch === "\u201c" || ch === "\u201d") f = '"';
    else if (ch === "\u00a0") f = " ";
    else {
      const base = ch.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const lower = ch.toLowerCase();
      f = base.length === ch.length ? base : lower.length === ch.length ? lower : ch;
    }
    out += f;
  }
  return out;
}

export type TextTarget =
  | { kind: "doc"; docId: Id }
  | { kind: "record"; collectionId: Id; rowId: Id; fieldId: Id } // fieldId "description" = the rich body
  | { kind: "line"; datasetId: Id; entryId: Id };

export interface TextSource {
  /** Hits with the same group are listed together and share the "N more" row. */
  group: string;
  title: string;
  /** Where it is, shown after the title (folder, table, column, …). */
  sub: string;
  color?: string;
  target: TextTarget;
  text: string;
  folded: string;
}

export interface TextHit {
  key: string;
  source: TextSource;
  at: number;
  len: number;
}

export interface TextGroup {
  group: string;
  title: string;
  hits: TextHit[];
}

/** Everything searchable, once per opening of the search box. Names and IDs are left out
 *  (the search box already finds things by name). `speakerOf` names a condition line. */
export function collectTextSources(p: Project, untitled: string): TextSource[] {
  const out: TextSource[] = [];
  const add = (s: Omit<TextSource, "folded">) => { if (s.text.trim()) out.push({ ...s, folded: foldText(s.text) }); };
  for (const d of p.documents) {
    add({ group: "d:" + d.id, title: d.title || untitled, sub: (d.folderPath ?? []).join(" › "), target: { kind: "doc", docId: d.id }, text: d.content ?? "" });
  }
  const names = new Map<Id, string>();
  for (const c of p.collections) {
    for (const r of c.rows) {
      const name = String(r.values["name"] ?? "") || String(r.values["id"] ?? "") || untitled;
      names.set(r.id, name);
      for (const f of c.schema) {
        if (f.id === "id" || f.id === "name" || f.type === "number" || f.type === "bool") continue;
        add({ group: "r:" + r.id, title: name, sub: `${c.name} · ${f.label}`, color: c.color, target: { kind: "record", collectionId: c.id, rowId: r.id, fieldId: f.id }, text: String(r.values[f.id] ?? "") });
      }
    }
  }
  for (const ds of p.datasets ?? []) {
    for (const e of ds.entries) {
      const speaker = e.subjectEntityId ? names.get(e.subjectEntityId) : undefined;
      add({ group: "c:" + ds.id, title: ds.name, sub: speaker ?? "", target: { kind: "line", datasetId: ds.id, entryId: e.id }, text: String(e.result?.value ?? "") });
    }
  }
  return out;
}

const SAME_PASSAGE = 80;
const splitWords = (q: string) => q.split(/\s+/).filter(Boolean);

/** The parts of the query to look for and to mark: the phrase, or its words. */
export const queryTerms = (query: string): string[] => {
  const q = foldText(query.trim());
  return q ? [...new Set([q, ...splitWords(q)])] : [];
};

/** Too short to be worth searching text for (one letter; a single CJK character is a word). */
export const searchable = (query: string): boolean => {
  const q = query.trim();
  return q.length >= 2 || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(q);
};

/** The phrase as typed wherever it appears; if it appears nowhere, paragraphs that hold
 *  every word (the hit is then the first of those words). */
export function searchText(sources: TextSource[], query: string): TextGroup[] {
  if (!searchable(query)) return [];
  const q = foldText(query.trim()).replace(/\s+/g, " ");
  const groups = new Map<string, TextGroup>();
  const push = (s: TextSource, at: number, len: number) => {
    let g = groups.get(s.group);
    if (!g) groups.set(s.group, (g = { group: s.group, title: s.title, hits: [] }));
    const t = s.target;
    const id = t.kind === "record" ? t.fieldId : t.kind === "line" ? t.entryId : "";
    g.hits.push({ key: `${s.group}:${id}:${at}`, source: s, at, len });
  };
  for (const s of sources) {
    // The same words again a moment later in the same line are one passage (one snippet).
    let last = -SAME_PASSAGE;
    for (let i = s.folded.indexOf(q); i >= 0; i = s.folded.indexOf(q, i + q.length)) {
      if (i - last < SAME_PASSAGE && !s.text.slice(last, i).includes("\n")) continue;
      push(s, i, q.length);
      last = i;
    }
  }
  const words = splitWords(q);
  if (groups.size === 0 && words.length > 1) {
    for (const s of sources) {
      let from = 0;
      for (const para of s.folded.split("\n")) {
        if (words.every((w) => para.includes(w))) {
          const first = words.map((w) => ({ at: para.indexOf(w), len: w.length })).sort((a, b) => a.at - b.at)[0];
          push(s, from + first.at, first.len);
        }
        from += para.length + 1;
      }
    }
  }
  return [...groups.values()];
}

/** One line of text around a hit, cut at spaces. */
export function snippetAround(text: string, at: number, len: number, before = 36, after = 110): string {
  const from0 = text.lastIndexOf("\n", at - 1) + 1;
  const nl = text.indexOf("\n", at + len);
  const to0 = nl < 0 ? text.length : nl;
  let from = Math.max(from0, at - before);
  let to = Math.min(to0, at + len + after);
  if (from > from0) {
    const sp = text.indexOf(" ", from);
    from = sp >= 0 && sp < at ? sp + 1 : from;
  }
  if (to < to0) {
    const sp = text.lastIndexOf(" ", to);
    if (sp > at + len) to = sp;
  }
  return (from > from0 ? "…" : "") + text.slice(from, to).replace(/\u200b/g, "").trim() + (to < to0 ? "…" : "");
}

/** Split a string into marked and unmarked parts, longest term first. */
export function markParts(s: string, terms: string[]): { text: string; hit: boolean }[] {
  const f = foldText(s);
  const on = new Array<boolean>(s.length).fill(false);
  // The whole phrase is there: mark only that, not its words elsewhere.
  const use = terms.length > 1 && f.includes(terms[0]) ? terms.slice(0, 1) : terms;
  for (const t of use) {
    if (!t) continue;
    for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + t.length)) on.fill(true, i, i + t.length);
  }
  const out: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i + 1;
    while (j < s.length && on[j] === on[i]) j++;
    out.push({ text: s.slice(i, j), hit: on[i] });
    i = j;
  }
  return out;
}

/** Where `needle` (as it stood at `at`) is in a text that may have moved since. */
export function nearestMatch(text: string, needle: string, at: number): number {
  const f = foldText(text);
  const n = foldText(needle);
  if (!n) return -1;
  let best = -1;
  for (let i = f.indexOf(n); i >= 0; i = f.indexOf(n, i + 1)) {
    if (best < 0 || Math.abs(i - at) < Math.abs(best - at)) best = i;
    if (i >= at) break;
  }
  return best;
}
