// Pure rules for what text a record-link chip shows (no Lexical, so Vitest can run them).
//
// Two bugs came from the old rules (15 Dec 2026, "The The Severance Blade",
// "Essence Stone (Amulet) (Amulet)"):
// - Linking a single selected word replaced it with the record's whole name, so
//   "the Blade" became "the The Severance Blade".
// - Typing "/" before a word replaced only that word with the full name, so the
//   words after it were left behind twice ("Stone (Amulet)" -> "Essence Stone
//   (Amulet) (Amulet)").

const isWordChar = (ch: string | undefined) => !!ch && /[\p{L}\p{N}_'’-]/u.test(ch);
const isSpace = (ch: string | undefined) => !!ch && /\s/.test(ch);
// Spaces between a chip and its neighbour words (never a line break: the overlap
// must sit on the same line).
const isGap = (ch: string | undefined) => !!ch && /[ \t\u00a0]/.test(ch);

/** Should a chip made from the author's own words follow the record's name ("label")
 *  or keep those words ("text")? Only text that already is the record's name (or its
 *  ID) follows renames; anything else is the author's phrasing and stays as typed. */
export function chipModeFor(selected: string, label: string, displayId?: string): "label" | "text" {
  const s = selected.trim();
  if (!s) return "label";
  if (s === label.trim()) return "label";
  if (displayId && s === displayId.trim() && !/\s/.test(s)) return "label";
  return "text";
}

/** The chip's text for a selection: the record's name when the selection is its name
 *  or ID, else the selected words unchanged. */
export function chipTextFor(selected: string, label: string, displayId?: string): string {
  return chipModeFor(selected, label, displayId) === "label" ? label : selected;
}

/**
 * When a chip showing `label` replaces text[start,end), grow the range over words
 * right next to it that the label already contains, so they aren't shown twice:
 * "the /Blade" + "The Severance Blade" swallows "the "; "/Stone (Amulet)" +
 * "Essence Stone (Amulet)" swallows " (Amulet)". Only whole words that match the
 * start (before) or end (after) of the label, case-insensitively, are taken.
 */
export function growOverLabelOverlap(text: string, start: number, end: number, label: string): { start: number; end: number } {
  const L = label.trim();
  const lower = L.toLowerCase();
  let s = start;
  let e = end;

  // Before: the longest "<first words of the label><space>" that ends exactly at start.
  for (let k = L.length - 1; k > 0; k--) {
    if (!isSpace(L[k]) || isSpace(L[k - 1])) continue;
    const want = lower.slice(0, k);
    let p = start;
    while (p > 0 && isGap(text[p - 1])) p--; // the gap before the chip
    if (p === start) continue; // needs a space between the words and the chip
    const from = p - want.length;
    if (from < 0) continue;
    if (text.slice(from, p).toLowerCase() !== want) continue;
    if (isWordChar(text[from - 1])) continue; // must start on a word boundary
    s = from;
    break;
  }

  // After: the longest "<space><last words of the label>" that starts exactly at end.
  for (let j = 1; j < L.length; j++) {
    if (!isSpace(L[j - 1]) || isSpace(L[j])) continue;
    const want = lower.slice(j);
    let p = end;
    while (p < text.length && isGap(text[p])) p++;
    if (p === end) continue;
    if (text.slice(p, p + want.length).toLowerCase() !== want) continue;
    if (isWordChar(text[p + want.length]) && isWordChar(want[want.length - 1])) continue;
    e = p + want.length;
    break;
  }

  return { start: s, end: e };
}
