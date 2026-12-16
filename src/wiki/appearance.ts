// How a published wiki looks: layout, colour theme, light/dark, accent, fonts,
// how tables show their records, a cover image and a footer note. Chosen by the
// author in the publish dialog, stored in `public_wikis.settings.appearance`
// (and `project.view.wiki.appearance`). Everything is optional: an older wiki
// without it renders exactly as before (classic layout, default theme, auto mode).
import type React from "react";

export type WikiLayout = "classic" | "magazine" | "book";
export type WikiMode = "auto" | "light" | "dark";
export type WikiPalette = "default" | "parchment" | "midnight" | "forest" | "ember" | "arcane";
export type WikiFont = "modern" | "classic" | "storybook" | "technical";
export type WikiRecordsView = "cards" | "list" | "gallery";
export type WikiCoverFit = "fill" | "fit";
export type WikiCoverCrop = { x: number; y: number; w: number; h: number };

export interface WikiAppearance {
  layout?: WikiLayout;
  mode?: WikiMode;
  palette?: WikiPalette;
  accent?: string; // hex; absent = the palette's own accent
  font?: WikiFont;
  records?: WikiRecordsView;
  coverPath?: string; // storage path (bucket "assets") of a record image
  coverFocus?: number; // vertical focus of the cover, 0 (top) to 100 (bottom); horizontal in "fit"
  /** "fill" (default) covers the banner; "fit" shows the whole picture on the theme colour (sprites, pixel art). */
  coverFit?: WikiCoverFit;
  /** Part of the image to use, as fractions of its size (a sprite sheet's first frame). */
  coverCrop?: WikiCoverCrop;
  footerText?: string;
}

export const WIKI_LAYOUTS: WikiLayout[] = ["classic", "magazine", "book"];
export const WIKI_MODES: WikiMode[] = ["auto", "light", "dark"];
export const WIKI_PALETTES: WikiPalette[] = ["default", "parchment", "midnight", "forest", "ember", "arcane"];
export const WIKI_FONTS: WikiFont[] = ["modern", "classic", "storybook", "technical"];
export const WIKI_COVER_FITS: WikiCoverFit[] = ["fill", "fit"];
export const WIKI_RECORD_VIEWS: WikiRecordsView[] = ["cards", "list", "gallery"];
export const ACCENT_SWATCHES = ["#4f8cff", "#7c5cff", "#d946ef", "#e0533d", "#f59e0b", "#5fbf77", "#14b8a6", "#c08a4a"];

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

const HEX = /^#[0-9a-f]{6}$/i;

/** Fills defaults and drops anything malformed (settings come from the database). */
/** A crop inside the image (fractions, rounded to 1/10000), or undefined when it's missing, malformed or the whole image. */
export function cleanCoverCrop(raw: unknown): WikiCoverCrop | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const c = raw as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && isFinite(v) ? Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000 : NaN);
  const x = n(c.x), y = n(c.y), w = n(c.w), h = n(c.h);
  if ([x, y, w, h].some((v) => Number.isNaN(v)) || w <= 0 || h <= 0) return undefined;
  if (x === 0 && y === 0 && w === 1 && h === 1) return undefined;
  return { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) };
}

type Normalized = Required<Omit<WikiAppearance, "accent" | "coverPath" | "footerText" | "coverCrop">> & Pick<WikiAppearance, "accent" | "coverPath" | "footerText" | "coverCrop">;

export function normalizeAppearance(raw: unknown): Normalized {
  const a = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const focus = typeof a.coverFocus === "number" && isFinite(a.coverFocus) ? Math.min(100, Math.max(0, Math.round(a.coverFocus))) : 50;
  return {
    layout: pick(a.layout, WIKI_LAYOUTS, "classic"),
    mode: pick(a.mode, WIKI_MODES, "auto"),
    palette: pick(a.palette, WIKI_PALETTES, "default"),
    font: pick(a.font, WIKI_FONTS, "modern"),
    records: pick(a.records, WIKI_RECORD_VIEWS, "cards"),
    coverFocus: focus,
    coverFit: pick(a.coverFit, WIKI_COVER_FITS, "fill"),
    coverCrop: cleanCoverCrop(a.coverCrop),
    accent: typeof a.accent === "string" && HEX.test(a.accent) ? a.accent.toLowerCase() : undefined,
    coverPath: typeof a.coverPath === "string" && a.coverPath.trim() ? a.coverPath.trim() : undefined,
    footerText: typeof a.footerText === "string" && a.footerText.trim() ? a.footerText.trim().slice(0, 280) : undefined,
  };
}

/** What gets stored: defaults left out, so unchanged wikis keep an empty object. */
export function cleanAppearance(a: WikiAppearance | undefined): WikiAppearance | undefined {
  if (!a) return undefined;
  const n = normalizeAppearance(a);
  const out: WikiAppearance = {};
  if (n.layout !== "classic") out.layout = n.layout;
  if (n.mode !== "auto") out.mode = n.mode;
  if (n.palette !== "default") out.palette = n.palette;
  if (n.font !== "modern") out.font = n.font;
  if (n.records !== "cards") out.records = n.records;
  if (n.accent) out.accent = n.accent;
  if (n.coverPath) {
    out.coverPath = n.coverPath;
    if (n.coverFocus !== 50) out.coverFocus = n.coverFocus;
    if (n.coverFit !== "fill") out.coverFit = n.coverFit;
    if (n.coverCrop) out.coverCrop = n.coverCrop;
  }
  if (n.footerText) out.footerText = n.footerText;
  return Object.keys(out).length ? out : undefined;
}

// ── Colour themes ─────────────────────────────────────────────────────────────
type Vars = {
  bg: string; panel: string; elevated: string; hover: string; sel: string;
  border: string; border2: string; border3: string;
  text: string; text2: string; dim: string; accent: string;
};
const P = (bg: string, panel: string, elevated: string, hover: string, sel: string, border: string, border2: string, border3: string, text: string, text2: string, dim: string, accent: string): Vars =>
  ({ bg, panel, elevated, hover, sel, border, border2, border3, text, text2, dim, accent });

export const PALETTES: Record<WikiPalette, { dark: Vars; light: Vars }> = {
  // The app's own colours.
  default: {
    dark: P("#111111", "#151515", "#1b1b1b", "#1d1d1d", "#121a2a", "#2a2a2a", "#333333", "#444444", "#f5f5f5", "#dddddd", "#bdbdbd", "#4f8cff"),
    light: P("#f7f8fa", "#eef0f3", "#ffffff", "#dfe2e7", "#eff6ff", "#d0d3d9", "#c0c4cc", "#a8adb8", "#111111", "#374151", "#6b7280", "#2563eb"),
  },
  // Old paper and ink.
  parchment: {
    dark: P("#1c1712", "#231d16", "#2c251c", "#2f271d", "#33281a", "#3a3125", "#4a3f30", "#5d4f3b", "#efe4cc", "#d3c4a4", "#a3927a", "#d9944f"),
    light: P("#f5edda", "#ede2c6", "#fbf6e9", "#e6d9b9", "#efdfbb", "#dccdab", "#cdbb92", "#b49f74", "#2a1f14", "#4a3a29", "#7a6650", "#9a3f1c"),
  },
  // Deep blue night, cool and starry.
  midnight: {
    dark: P("#0a0f1e", "#0e1528", "#141e36", "#16223d", "#13254a", "#1c2844", "#26365a", "#34476f", "#e6ecff", "#bac5e8", "#8390b6", "#4cc9f0"),
    light: P("#f2f5fc", "#e7ecf7", "#ffffff", "#dbe3f3", "#e2ecfc", "#cfd8ea", "#bcc8de", "#9eadc9", "#0f1830", "#2c3a5c", "#5d6b8c", "#1769c2"),
  },
  // Moss and pine.
  forest: {
    dark: P("#0e1611", "#121e17", "#18281e", "#1b2c21", "#183021", "#203226", "#2b4433", "#3a5844", "#e2eee4", "#b8ccbc", "#86a08e", "#62c27b"),
    light: P("#f2f6f0", "#e6eee3", "#fbfdfa", "#d9e5d5", "#dcefdc", "#cddbc8", "#b8cab2", "#9db398", "#14231a", "#30443a", "#5f7466", "#2c7a45"),
  },
  // Embers and blood, for grim worlds.
  ember: {
    dark: P("#130c0c", "#1a1010", "#231616", "#261818", "#2e1716", "#331f1e", "#452a28", "#5c3835", "#f3e5e2", "#d6bcb7", "#a2847f", "#e85a40"),
    light: P("#faf4f2", "#f2e7e4", "#fffbfa", "#ead9d5", "#f6dedb", "#e2d0cc", "#d3bcb7", "#b99c96", "#24110f", "#4a2c28", "#7c5c57", "#b3261e"),
  },
  // Violet magic.
  arcane: {
    dark: P("#110d1c", "#171226", "#1f1832", "#221b37", "#251c42", "#2a2240", "#382d55", "#4a3d6e", "#ede7ff", "#c9bfe6", "#968bb5", "#b48cff"),
    light: P("#f6f3fd", "#ece7f9", "#ffffff", "#e2daf5", "#ebe2fd", "#d8cfee", "#c6badf", "#a99bca", "#1b1230", "#3b2f58", "#6a5f89", "#6b3fd4"),
  },
};

export const FONT_STACKS: Record<WikiFont, { body: string; head: string }> = {
  modern: { body: "inherit", head: "inherit" },
  classic: {
    body: 'Charter, "Bitstream Charter", "Iowan Old Style", Georgia, Cambria, "Times New Roman", serif',
    head: 'Charter, "Bitstream Charter", "Iowan Old Style", Georgia, Cambria, "Times New Roman", serif',
  },
  storybook: {
    body: 'Georgia, "Iowan Old Style", Cambria, "Times New Roman", serif',
    head: '"Palatino Linotype", Palatino, "Book Antiqua", "URW Palladio L", Georgia, serif',
  },
  technical: {
    body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    head: 'ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace',
  },
};

/** CSS variables for the wiki root, for one resolved mode. */
export function appearanceVars(a: ReturnType<typeof normalizeAppearance>, dark: boolean): React.CSSProperties {
  const v = PALETTES[a.palette][dark ? "dark" : "light"];
  const f = FONT_STACKS[a.font];
  return {
    colorScheme: dark ? "dark" : "light",
    "--bg": v.bg,
    "--bg-panel": v.panel,
    "--bg-elevated": v.elevated,
    "--bg-hover": v.hover,
    "--bg-row-sel": v.sel,
    "--border": v.border,
    "--border-2": v.border2,
    "--border-3": v.border3,
    "--text": v.text,
    "--text-2": v.text2,
    "--text-dim": v.dim,
    "--accent": a.accent ?? v.accent,
    "--pw-font": f.body,
    "--pw-head": f.head,
  } as React.CSSProperties;
}
