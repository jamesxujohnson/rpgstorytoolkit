// Pure helpers behind the conditions editor (DatasetView): how entries are shown as
// blocks under headings, filtered, and what a new block starts with. No React here.
import type { DatasetEntry, DatasetFieldDef } from "./types";

// A block = consecutive entries with the same subject and field values (shown once, over its lines).
export type ConditionBlock = { key: string; entries: DatasetEntry[] };
// A section = consecutive blocks that share the first `depth` field values (a heading such as "Act 1 › Stage 2").
export type ConditionSection = { key: string; values: (string | number | undefined)[]; blocks: ConditionBlock[]; lines: number };

export const speakerKey = (e: Pick<DatasetEntry, "subjectCollectionId" | "subjectEntityId">): string =>
  e.subjectCollectionId && e.subjectEntityId ? `${e.subjectCollectionId}|${e.subjectEntityId}` : "";

export const blockKey = (e: DatasetEntry, defs: DatasetFieldDef[]): string =>
  `${e.subjectCollectionId ?? ""}|${e.subjectEntityId ?? ""}|${JSON.stringify(defs.map((d) => e.fields?.[d.id] ?? null))}`;

export function groupBlocks(entries: DatasetEntry[], defs: DatasetFieldDef[]): ConditionBlock[] {
  const out: ConditionBlock[] = [];
  for (const e of entries) {
    const k = blockKey(e, defs);
    const prev = out[out.length - 1];
    if (prev && prev.key === k) prev.entries.push(e);
    else out.push({ key: k, entries: [e] });
  }
  return out;
}

export function groupSections(blocks: ConditionBlock[], defs: DatasetFieldDef[], depth: number): ConditionSection[] {
  const heads = defs.slice(0, Math.max(0, depth));
  const out: ConditionSection[] = [];
  for (const b of blocks) {
    const values = heads.map((d) => b.entries[0].fields?.[d.id]);
    const key = JSON.stringify(values.map((v) => v ?? null));
    const prev = out[out.length - 1];
    if (prev && prev.key === key) {
      prev.blocks.push(b);
      prev.lines += b.entries.length;
    } else out.push({ key, values, blocks: [b], lines: b.entries.length });
  }
  return out;
}

// How many leading fields become headings by default: two when there are three or more
// fields (Act › Stage, with Interaction left on each block), one for two fields, none otherwise.
export const defaultGroupDepth = (defs: DatasetFieldDef[]): number => (defs.length >= 3 ? 2 : defs.length === 2 ? 1 : 0);

// The searchable text of an entry's result.
export const resultText = (e: DatasetEntry): string => {
  const r = e.result;
  if (!r) return "";
  return String(r.value ?? "");
};

// Search + speaker filter. `speakerName` is the subject's display label (searched too).
export function entryMatches(e: DatasetEntry, query: string, speaker: string, speakerName = ""): boolean {
  if (speaker && speakerKey(e) !== speaker) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return resultText(e).toLowerCase().includes(q) || speakerName.toLowerCase().includes(q);
}

// Field values for a new block after `fields`: the last number field goes up by one
// (next Interaction), so it starts its own block. Without a number field the values are copied.
export function nextBlockFields(defs: DatasetFieldDef[], fields: Record<string, string | number>): Record<string, string | number> {
  const next = { ...fields };
  for (let i = defs.length - 1; i >= 0; i--) {
    const d = defs[i];
    if (d.type === "number") {
      next[d.id] = (Number(fields[d.id]) || 0) + 1;
      break;
    }
  }
  return next;
}

// A stable colour per speaker (row id), so lines are easy to tell apart at a glance.
const SPEAKER_COLORS = ["#e8a44a", "#4f8cff", "#b070ff", "#3fbf7f", "#e86a8a", "#2fb3c4", "#d4c04a", "#9a8cff"];
export function speakerColor(id: string | undefined): string {
  if (!id) return "#8a8f98";
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return SPEAKER_COLORS[h % SPEAKER_COLORS.length];
}

// True when a grid cell repeats the row above (drawn dimmed so changes stand out).
export const sameAsAbove = (prev: DatasetEntry | undefined, cur: DatasetEntry, fieldId: string | "subject"): boolean => {
  if (!prev) return false;
  if (fieldId === "subject") return speakerKey(prev) === speakerKey(cur) && !!speakerKey(cur);
  return (prev.fields?.[fieldId] ?? null) === (cur.fields?.[fieldId] ?? null);
};
