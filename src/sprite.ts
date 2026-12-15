// Sprite detection and frame maths for the asset viewer. Pure: no React, DOM or
// platform imports, so it runs in Vitest and could run in the MCP server.
//
// Three ways a record's files can be an animation, most reliable first:
//  1. Numbered frame files in one folder ("run1.png", "run2.png", …) → a sequence.
//  2. An Aseprite / TexturePacker JSON sheet next to the image → exact frame rects.
//  3. One strip / sheet image → a grid guessed from its size, its transparent gaps
//     and its file name ("_strip8", "sheet", "run", …).
// Every guess can be overridden in the viewer (AssetFile.sprite).

import type { AssetFile, AssetSpriteSettings } from "./types";

export interface FrameRect { x: number; y: number; w: number; h: number; duration?: number }

export interface SpriteGrid {
  cols: number;
  rows: number;
  /** Frames actually used (the last row of a sheet can be partly empty). */
  frames: number;
  /** Why we think so, for the "Detected…" note. */
  reason: "gaps" | "shape" | "name" | "manual";
}

export const DEFAULT_FPS = 12;
export const MIN_FPS = 1;
export const MAX_FPS = 60;
export const clampFps = (n: number) => Math.max(MIN_FPS, Math.min(MAX_FPS, Math.round(Number.isFinite(n) ? n : DEFAULT_FPS)));

const IMG_EXT = /\.(png|gif|webp|jpe?g|bmp)$/i;
export const isImageAsset = (a: Pick<AssetFile, "name" | "mime">) => (a.mime || "").startsWith("image/") || IMG_EXT.test(a.name);
export const isAudioAsset = (a: Pick<AssetFile, "name" | "mime">) => (a.mime || "").startsWith("audio/") || /\.(ogg|mp3|wav|flac|m4a|aac|opus)$/i.test(a.name);
export const isVideoAsset = (a: Pick<AssetFile, "name" | "mime">) => (a.mime || "").startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(a.name);

/** Words in a file name that make a strip/sheet more likely to be animation. */
const SPRITE_WORDS = /(sheet|strip|sprite|spr_|anim|frames|_run|run_|walk|idle|attack|jump|fall|hurt|death|die_|cast|fire|shoot|crouch|dash|climb|swim|fly)/i;

/** GameMaker-style "name_strip8.png" (and "name_8f.png", "name_x8.png"). */
export function framesFromName(name: string): number | null {
  const base = name.replace(/\.[^.]+$/, "");
  const m = base.match(/(?:^|[_\-\s.])(?:strip|x)(\d{1,3})$/i) ?? base.match(/(?:^|[_\-\s.])(\d{1,3})f$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 2 && n <= 256 ? n : null;
}

const divisors = (n: number, minCell: number) => {
  const out: number[] = [];
  for (let c = 1; c <= 64; c++) if (n % c === 0 && n / c >= minCell) out.push(c);
  return out;
};

/**
 * Guess the frame grid of a single image.
 * `alpha(x, y)` returns 0-255; pass it when the pixels are readable (canvas).
 * Returns null when it doesn't look like a sprite strip or sheet.
 */
export function detectSpriteGrid(
  w: number,
  h: number,
  opts: { name?: string; alpha?: (x: number, y: number) => number } = {},
): SpriteGrid | null {
  if (!(w >= 8 && h >= 8)) return null;
  const name = opts.name ?? "";

  // 1. The name says how many frames: trust it when the width divides evenly.
  const named = framesFromName(name);
  if (named && w % named === 0) return { cols: named, rows: 1, frames: named, reason: "name" };

  // 2. Transparent gaps between frames.
  if (opts.alpha) {
    const a = opts.alpha;
    const clearCol = new Uint8Array(w);
    const clearRow = new Uint8Array(h);
    const stepY = Math.max(1, Math.floor(h / 256));
    const stepX = Math.max(1, Math.floor(w / 256));
    let anyClear = false;
    for (let x = 0; x < w; x++) {
      let clear = 1;
      for (let y = 0; y < h; y += stepY) if (a(x, y) > 16) { clear = 0; break; }
      clearCol[x] = clear;
      if (clear) anyClear = true;
    }
    for (let y = 0; y < h; y++) {
      let clear = 1;
      for (let x = 0; x < w; x += stepX) if (a(x, y) > 16) { clear = 0; break; }
      clearRow[y] = clear;
      if (clear) anyClear = true;
    }
    const cellHas = (x0: number, y0: number, cw: number, ch: number) => {
      const sx = Math.max(1, Math.floor(cw / 24));
      const sy = Math.max(1, Math.floor(ch / 24));
      for (let y = y0; y < y0 + ch; y += sy) for (let x = x0; x < x0 + cw; x += sx) if (a(x, y) > 16) return true;
      return false;
    };
    if (anyClear) {
      let best: { cols: number; rows: number; frames: number } | null = null;
      for (const cols of divisors(w, 8)) {
        const cw = w / cols;
        let ok = true;
        for (let k = 1; k < cols && ok; k++) { const x = k * cw; if (!clearCol[x] && !clearCol[x - 1]) ok = false; }
        if (!ok) continue;
        for (const rows of divisors(h, 8)) {
          if (cols * rows < 2) continue;
          const ch = h / rows;
          // Frames are roughly square-ish; refuse slivers.
          if (cw / ch > 4 || ch / cw > 4) continue;
          let rok = true;
          for (let k = 1; k < rows && rok; k++) { const y = k * ch; if (!clearRow[y] && !clearRow[y - 1]) rok = false; }
          if (!rok) continue;
          // Count frames in reading order; allow empty cells only at the end.
          let frames = 0;
          let gapAfterContent = false;
          let valid = true;
          for (let r = 0; r < rows && valid; r++) for (let c = 0; c < cols; c++) {
            const has = cellHas(c * cw, r * ch, cw, ch);
            if (has) { if (gapAfterContent) { valid = false; break; } frames++; } else gapAfterContent = true;
          }
          if (!valid || frames < 2) continue;
          // Every full row must be used (an empty first row means the grid is wrong).
          if (frames <= (rows - 1) * cols) continue;
          if (!best || frames > best.frames || (frames === best.frames && cols * rows < best.cols * best.rows)) best = { cols, rows, frames };
        }
      }
      if (best) return { ...best, reason: "gaps" };
    }
  }

  // 3. Shape: a long strip of square frames.
  const ratio = Math.max(w, h) / Math.min(w, h);
  const minRatio = SPRITE_WORDS.test(name) ? 2 : 4;
  if (Number.isInteger(ratio) && ratio >= minRatio && ratio <= 64) {
    return w >= h ? { cols: ratio, rows: 1, frames: ratio, reason: "shape" } : { cols: 1, rows: ratio, frames: ratio, reason: "shape" };
  }
  return null;
}

/** Frame rectangles of a grid, in reading order. */
export function gridRects(w: number, h: number, cols: number, rows: number, frames?: number): FrameRect[] {
  const c = Math.max(1, Math.floor(cols));
  const r = Math.max(1, Math.floor(rows));
  const cw = w / c;
  const ch = h / r;
  const n = Math.max(1, Math.min(c * r, frames ?? c * r));
  const out: FrameRect[] = [];
  for (let i = 0; i < n; i++) out.push({ x: (i % c) * cw, y: Math.floor(i / c) * ch, w: cw, h: ch });
  return out;
}

/** Aseprite / TexturePacker JSON ("hash" or "array" export). Null when it isn't one. */
export function parseSpriteSheetJson(text: string): { image?: string; frames: FrameRect[] } | null {
  let j: any;
  try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== "object" || !j.frames) return null;
  const list: any[] = Array.isArray(j.frames) ? j.frames : Object.values(j.frames);
  const frames: FrameRect[] = [];
  for (const f of list) {
    const r = f?.frame;
    if (!r || ![r.x, r.y, r.w, r.h].every((n: unknown) => typeof n === "number")) return null;
    frames.push({ x: r.x, y: r.y, w: r.w, h: r.h, ...(typeof f.duration === "number" ? { duration: f.duration } : {}) });
  }
  if (frames.length < 1) return null;
  const image = typeof j.meta?.image === "string" ? String(j.meta.image).split(/[\\/]/).pop() : undefined;
  return { image, frames };
}

const folderOf = (p: string) => { const i = p.lastIndexOf("/"); return i >= 0 ? p.slice(0, i) : ""; };
const stem = (name: string) => name.replace(/\.[^.]+$/, "");
const extOf = (name: string) => (name.match(/\.[^.]+$/)?.[0] ?? "").toLowerCase();

/** Split "crouch_fire12" into ["crouch_fire", 12]. */
export function splitFrameNumber(name: string): { base: string; n: number } | null {
  const m = stem(name).match(/^(.*?)(\d{1,4})$/);
  if (!m) return null;
  return { base: m[1].replace(/[\s_\-.]+$/, "").toLowerCase(), n: Number(m[2]) };
}

export interface FrameSequence {
  /** Stable key (folder + base name), also used as the grouped tile's id. */
  key: string;
  /** Display name, e.g. "crouch_fire". */
  name: string;
  /** Frames in play order (natural number order). */
  assetIds: string[];
}

/**
 * Group numbered image files that sit in the same folder and share a base name
 * and extension into sequences ("run1.png" … "run8.png"). Needs 3+ frames, so a
 * pair like "portrait1 / portrait2" stays two separate pictures.
 */
type SeqAsset = Pick<AssetFile, "id" | "name" | "mime" | "path"> & { sprite?: AssetSpriteSettings };

export function findFrameSequences(assets: SeqAsset[], opts?: { includeMarked?: boolean }): FrameSequence[] {
  const groups = new Map<string, { name: string; items: { id: string; n: number }[] }>();
  for (const a of assets) {
    if (!isImageAsset(a)) continue;
    // Frames the user marked "Not an animation" stay separate pictures.
    if (a.sprite?.notSprite && !opts?.includeMarked) continue;
    const s = splitFrameNumber(a.name);
    if (!s) continue;
    const key = `${folderOf(a.path)}|${s.base}|${extOf(a.name)}`;
    const g = groups.get(key) ?? { name: stem(a.name).replace(/[\s_\-.]*\d+$/, "") || stem(a.name), items: [] };
    g.items.push({ id: a.id, n: s.n });
    groups.set(key, g);
  }
  const out: FrameSequence[] = [];
  for (const [key, g] of groups) {
    if (g.items.length < 3) continue;
    g.items.sort((x, y) => x.n - y.n);
    out.push({ key, name: g.name, assetIds: g.items.map((i) => i.id) });
  }
  return out;
}

/** The settings to use for one image: the user's choice wins, else the detection. */
export function effectiveGrid(settings: AssetSpriteSettings | undefined, detected: SpriteGrid | null): SpriteGrid | null {
  if (settings?.notSprite) return null;
  if (settings?.cols && settings?.rows) {
    const total = settings.cols * settings.rows;
    return { cols: settings.cols, rows: settings.rows, frames: Math.min(total, settings.frames ?? total), reason: "manual" };
  }
  return detected;
}

/** Index of the frame to show after `ms` of playback. */
export function frameAt(ms: number, count: number, fps: number, durations?: (number | undefined)[]): number {
  if (count <= 1) return 0;
  if (durations && durations.some((d) => typeof d === "number" && d > 0)) {
    const ds = durations.map((d) => (typeof d === "number" && d > 0 ? d : 1000 / fps));
    const total = ds.reduce((s, d) => s + d, 0);
    let t = ((ms % total) + total) % total;
    for (let i = 0; i < ds.length; i++) { if (t < ds[i]) return i; t -= ds[i]; }
    return ds.length - 1;
  }
  return Math.floor((ms * clampFps(fps)) / 1000) % count;
}

/** Pixel art = small images: scale them with hard edges by default. */
export const looksLikePixelArt = (w: number, h: number) => Math.max(w, h) <= 1024 && Math.min(w, h) <= 512;

/** "1.5 KB", "12 KB", "3.4 MB" (never "0.0 KB"). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) { const k = n / 1024; return `${k < 10 ? k.toFixed(1) : Math.round(k)} KB`; }
  const m = n / (1024 * 1024);
  return `${m < 10 ? m.toFixed(1) : Math.round(m)} MB`;
}

/** One thing to show in a gallery: a file, or numbered frame files played as one animation. */
export type AssetItem<A extends { id: string } = AssetFile> =
  | { kind: "file"; key: string; asset: A }
  | { kind: "seq"; key: string; name: string; frames: A[] };

/** The record's assets with each frame sequence collapsed into one item (where its first frame was). */
/** The numbered files that would play with `assetId` as one animation if none were
 *  marked "Not an animation" (3+ files), or [] when it isn't one of them. */
export function frameSiblings(assets: SeqAsset[], assetId: string): string[] {
  return findFrameSequences(assets, { includeMarked: true }).find((s) => s.assetIds.includes(assetId))?.assetIds ?? [];
}

export function buildAssetItems<A extends SeqAsset>(assets: A[]): AssetItem<A>[] {
  const seqs = findFrameSequences(assets);
  const byId = new Map(assets.map((a) => [a.id, a]));
  const inSeq = new Map<string, FrameSequence>();
  for (const s of seqs) for (const id of s.assetIds) inSeq.set(id, s);
  const out: AssetItem<A>[] = [];
  const done = new Set<string>();
  for (const a of assets) {
    const s = inSeq.get(a.id);
    if (!s) { out.push({ kind: "file", key: a.id, asset: a }); continue; }
    if (done.has(s.key)) continue;
    done.add(s.key);
    out.push({ kind: "seq", key: "seq:" + s.key, name: s.name, frames: s.assetIds.map((id) => byId.get(id)!).filter(Boolean) });
  }
  return out;
}
