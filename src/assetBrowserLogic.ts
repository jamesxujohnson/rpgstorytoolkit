// Pure filter logic for the asset browser (kept apart so Vitest can test it without React).
import type { AssetItem } from "./sprite";

export type AssetKindFilter = "all" | "image" | "sprite" | "model" | "audio" | "other";

/** Case-insensitive match on the file name (or a sequence's name and its frame names) and the record's name/ID. */
export function assetMatchesQuery(item: AssetItem, recordLabel: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const words = q.split(/\s+/);
  const hay = [
    item.kind === "file" ? item.asset.name : item.name,
    ...(item.kind === "seq" ? item.frames.map((f) => f.name) : []),
    recordLabel,
  ].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}
