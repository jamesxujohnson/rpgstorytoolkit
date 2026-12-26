// Starting a new world map: a name guessed from the picture's file name, and plain
// backgrounds for people who don't have a picture yet. Used by MapSetup.tsx.
import type { Collection, Id } from "./types";
import { entityLabel } from "./entityLabel";
import type { PickerItem } from "./mapUi";

/** Every record as a row of the map's searchable picker. */
export const recordItems = (collections: Collection[], tag?: (collectionId: Id, entityId: Id) => string | undefined): PickerItem[] =>
  collections.flatMap((c) => c.rows.map((r) => ({
    id: `${c.id}|${r.id}`, label: entityLabel(r) || r.id, sub: c.name, group: c.id, color: c.color, tag: tag?.(c.id, r.id),
  })));

export const recordFromItem = (itemId: string): { collectionId: Id; entityId: Id } => {
  const at = itemId.indexOf("|");
  return { collectionId: itemId.slice(0, at) as Id, entityId: itemId.slice(at + 1) as Id };
};

/** "emberfall_valley-v2.png" -> "Emberfall valley". Camera, screenshot and generic names give "". */
export function mapNameFromFile(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "")
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .replace(/[_\-.\s]+/g, " ")
    .replace(/\s*\(\d+\)\s*$/, "")
    .replace(/(?:\s+(?:v?\d+|final|copy|draft|export|edited))+\s*$/i, "")
    .trim();
  if (!/\p{L}{2}/u.test(base)) return "";
  // Hashes and ids: a single run of hex letters and digits, or a lot of digits.
  if (/\d{4,}/.test(base) || /^[0-9a-f]{8,}$/i.test(base.replace(/\s/g, ""))) return "";
  if (/^(?:img|image|images|dsc|dscn|pxl|photo|picture|screenshot|screen shot|untitled|unnamed|download|file|scan|map|maps|world ?map|asset|background|blank map)\b(?:\s.*\d.*)?$/i.test(base)) return "";
  if (/^(?:screenshot|screen shot|chatgpt image|gemini generated)/i.test(base)) return "";
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** A file name that isn't taken yet: map.jpg, map_2.jpg, … */
export function freeFileName(name: string, taken: string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf(".");
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let n = 2;
  while (used.has(`${stem}_${n}${ext}`.toLowerCase())) n++;
  return `${stem}_${n}${ext}`;
}

export type BlankMapStyle = "parchment" | "sea" | "grid";
export const BLANK_MAP_STYLES: BlankMapStyle[] = ["parchment", "sea", "grid"];
export const BLANK_MAP_SIZE = { w: 2400, h: 1500 };

// Small seeded random, so the thumbnail and the real picture look the same.
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

/** Paint a blank background over the whole canvas. Everything scales with its size. */
export function drawBlankMap(ctx: CanvasRenderingContext2D, style: BlankMapStyle, w: number, h: number) {
  const rnd = seeded(style === "sea" ? 11 : 7);
  if (style === "grid") {
    ctx.fillStyle = "#15181d";
    ctx.fillRect(0, 0, w, h);
    const cell = w / 48;
    for (const [step, colour, width] of [[1, "rgba(255,255,255,0.09)", 1], [4, "rgba(255,255,255,0.2)", 1.6]] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(0.5, (w / 2400) * width * 1.5);
      ctx.beginPath();
      // Whole pixels, so every line is equally sharp in the small preview too.
      for (let x = 0; x <= w + 1; x += cell * step) { const px = Math.round(x) + 0.5; ctx.moveTo(px, 0); ctx.lineTo(px, h); }
      for (let y = 0; y <= h + 1; y += cell * step) { const py = Math.round(y) + 0.5; ctx.moveTo(0, py); ctx.lineTo(w, py); }
      ctx.stroke();
    }
    return;
  }
  const paper = style === "parchment";
  ctx.fillStyle = paper ? "#e6d3a8" : "#2b5f7d";
  ctx.fillRect(0, 0, w, h);
  // Soft uneven patches.
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, y = rnd() * h, r = (0.015 + rnd() * 0.09) * w;
    const light = rnd() > 0.5;
    const colour = paper ? (light ? "255,246,220" : "164,124,70") : (light ? "110,170,192" : "14,45,72");
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${colour},0.1)`);
    g.addColorStop(1, `rgba(${colour},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (paper) {
    // Paper fibres and specks.
    ctx.lineWidth = Math.max(0.4, w / 2400);
    for (let i = 0; i < 1500; i++) {
      const x = rnd() * w, y = rnd() * h, len = (0.002 + rnd() * 0.008) * w, a = rnd() * Math.PI;
      ctx.strokeStyle = `rgba(110,78,36,${0.08 + rnd() * 0.16})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  } else {
    // Chart lines and short wave marks, like on old sea charts.
    ctx.strokeStyle = "rgba(226,240,244,0.13)";
    ctx.lineWidth = Math.max(0.5, w / 1600);
    ctx.beginPath();
    for (let i = 1; i < 8; i++) { ctx.moveTo((w * i) / 8, 0); ctx.lineTo((w * i) / 8, h); }
    for (let i = 1; i < 5; i++) { ctx.moveTo(0, (h * i) / 5); ctx.lineTo(w, (h * i) / 5); }
    ctx.stroke();
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(0.8, w / 900);
    for (let i = 0; i < 110; i++) {
      const x = rnd() * w, y = rnd() * h, s = w * 0.008;
      ctx.strokeStyle = `rgba(214,236,242,${0.2 + rnd() * 0.22})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + s / 2, y - s * 0.7, x + s, y);
      ctx.quadraticCurveTo(x + s * 1.5, y - s * 0.7, x + s * 2, y);
      ctx.stroke();
    }
  }
  // Darker edges.
  const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, w * 0.66);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, paper ? "rgba(96,60,18,0.42)" : "rgba(4,18,34,0.5)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
}

const paint = (style: BlankMapStyle, w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) drawBlankMap(ctx, style, w, h);
  return canvas;
};

export const blankMapThumb = (style: BlankMapStyle, w = 640): string =>
  paint(style, w, Math.round((w * BLANK_MAP_SIZE.h) / BLANK_MAP_SIZE.w)).toDataURL("image/jpeg", 0.85);

/** The real picture, as a file that goes through the same upload as any other map image. */
export function blankMapFile(style: BlankMapStyle, name: string): Promise<File | null> {
  const canvas = paint(style, BLANK_MAP_SIZE.w, BLANK_MAP_SIZE.h);
  return new Promise((resolve) =>
    canvas.toBlob((b) => resolve(b ? new File([b], name, { type: "image/jpeg" }) : null), "image/jpeg", 0.88));
}
