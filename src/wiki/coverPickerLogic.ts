// Pure logic for the wiki's cover picker: every record's assets as one list (frame
// sequences collapsed into one item), filtering by text / kind / record, and the
// crop maths the wiki uses to show one frame of a sprite sheet. No React or DOM, so
// Vitest can test it.
import type { AssetFile, Collection } from "../types";
import { buildAssetItems, framesFromName, isImageAsset, type AssetItem } from "../sprite";
import { assetMatchesQuery } from "../assetBrowserLogic";
import type { WikiCoverCrop } from "./appearance";

export type CoverKind = "image" | "sprite" | "other";

export interface CoverCandidate {
  /** Unique across the project (record id + item key). */
  key: string;
  collectionId: string;
  rowId: string;
  tableName: string;
  recordName: string;
  recordId: string;
  item: AssetItem;
  /** The record's .json files (Aseprite / TexturePacker sheets). */
  sidecars: AssetFile[];
  /** Shown name: the file name, or the animation's name. */
  name: string;
  /** The file the cover points at (a sequence's first frame). */
  path: string;
  /** Image or frame sequence: can be a cover. Audio, 3D, text… can't. */
  usable: boolean;
  /** Cheap guess, no pixels read: frame sequences, sheets named like one, or with frames set in the viewer. */
  kind: CoverKind;
  /** Every file path the item covers (a sequence's frames). */
  paths: string[];
}

const SIDECAR = /\.json$/i;

const recordName = (values: Record<string, unknown> | undefined, fallback: string) =>
  String(values?.["name"] ?? "").trim() || String(values?.["id"] ?? "").trim() || fallback;

/** Every asset in the project as cover candidates, in table → record → file order. */
export function coverCandidates(collections: Collection[]): CoverCandidate[] {
  const out: CoverCandidate[] = [];
  for (const c of collections) {
    for (const r of c.rows) {
      const assets = (r.assets ?? []).filter((a) => !!a.path);
      if (!assets.length) continue;
      const sidecars = assets.filter((a) => SIDECAR.test(a.name));
      const base = { collectionId: c.id, rowId: r.id, tableName: c.name, recordName: recordName(r.values, r.id), recordId: String(r.values?.["id"] ?? "").trim(), sidecars };
      for (const it of buildAssetItems(assets)) {
        if (it.kind === "seq") {
          const first = it.frames[0];
          if (!first) continue;
          out.push({ ...base, key: r.id + "|" + it.key, item: it, name: it.name, path: first.path, usable: true, kind: "sprite", paths: it.frames.map((f) => f.path) });
          continue;
        }
        const a = it.asset;
        // A sheet's JSON is part of the sheet, not something to pick.
        if (SIDECAR.test(a.name) && assets.some((x) => x !== a && isImageAsset(x) && x.name.replace(/\.[^.]+$/, "").toLowerCase() === a.name.replace(/\.json$/i, "").toLowerCase())) continue;
        const usable = isImageAsset(a);
        const sheetJson = sidecars.some((s) => s.name.replace(/\.json$/i, "").toLowerCase() === a.name.replace(/\.[^.]+$/, "").toLowerCase());
        const sprite = usable && !a.sprite?.notSprite && (!!(a.sprite?.cols && a.sprite?.rows) || framesFromName(a.name) !== null || sheetJson);
        out.push({ ...base, key: r.id + "|" + it.key, item: it, name: a.name, path: a.path, usable, kind: !usable ? "other" : sprite ? "sprite" : "image", paths: [a.path] });
      }
    }
  }
  return out;
}

export type CoverKindFilter = "all" | "image" | "sprite";

export interface CoverFilter {
  query?: string;
  /** Learned kinds (pixel detection), keyed by candidate key; wins over the cheap guess. */
  kinds?: Record<string, CoverKind>;
  kind?: CoverKindFilter;
  /** Only this table (collection id) … */
  collectionId?: string | null;
  /** … or only this record (row id). */
  rowId?: string | null;
}

export const kindOf = (c: CoverCandidate, kinds?: Record<string, CoverKind>): CoverKind => kinds?.[c.key] ?? c.kind;

export function filterCovers(list: CoverCandidate[], f: CoverFilter): CoverCandidate[] {
  return list.filter((c) => {
    if (f.rowId && c.rowId !== f.rowId) return false;
    if (f.collectionId && c.collectionId !== f.collectionId) return false;
    const k = kindOf(c, f.kinds);
    if (f.kind && f.kind !== "all" && k !== f.kind) return false;
    return assetMatchesQuery(c.item, `${c.recordName} ${c.recordId} ${c.tableName}`, f.query ?? "");
  });
}

/** Usable items first (images before sprites before the rest), keeping the project's order within each. */
export function sortCovers(list: CoverCandidate[], kinds?: Record<string, CoverKind>): CoverCandidate[] {
  const rank = (c: CoverCandidate) => (!c.usable ? 2 : kindOf(c, kinds) === "sprite" ? 1 : 0);
  return list.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map((x) => x.c);
}

/** The candidate a stored cover path belongs to (a sequence matches any of its frames). */
export function findCover(list: CoverCandidate[], path: string | undefined): CoverCandidate | undefined {
  if (!path) return undefined;
  return list.find((c) => c.path === path) ?? list.find((c) => c.paths.includes(path));
}

/** Pixel rect → fractions of the image (what's stored). Null for the whole image. */
export function cropFromRect(rect: { x: number; y: number; w: number; h: number }, imgW: number, imgH: number): WikiCoverCrop | null {
  if (!(imgW > 0 && imgH > 0 && rect.w > 0 && rect.h > 0)) return null;
  if (rect.x <= 0 && rect.y <= 0 && rect.w >= imgW && rect.h >= imgH) return null;
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return { x: r(rect.x / imgW), y: r(rect.y / imgH), w: r(rect.w / imgW), h: r(rect.h / imgH) };
}

/** Fractions → whole-pixel source rect inside an image of this size. */
export function cropToPixels(crop: WikiCoverCrop, imgW: number, imgH: number): { x: number; y: number; w: number; h: number } {
  const x = Math.round(crop.x * imgW);
  const y = Math.round(crop.y * imgH);
  return { x, y, w: Math.max(1, Math.min(imgW - x, Math.round(crop.w * imgW))), h: Math.max(1, Math.min(imgH - y, Math.round(crop.h * imgH))) };
}

/** Wide enough to fill a banner without losing much (the hero is about 3:1 to 4:1). */
export const isBannerShaped = (w: number, h: number) => w > 0 && h > 0 && w / h >= 1.9 && w >= 600;

/** Small pixel art gets hard edges when scaled up. */
export const isPixelSized = (w: number, h: number) => w > 0 && h > 0 && Math.max(w, h) <= 400;
