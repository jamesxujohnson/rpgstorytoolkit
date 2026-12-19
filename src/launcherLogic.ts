// Pure helpers for the desktop project launcher (src/Launcher.tsx). No Tauri, no React.

export interface LauncherProject {
  path: string;
  name: string;
  lastOpened: number;
}

/** Lower-case, accent-free text for matching ("Émberfall" finds "emberfall"). */
function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/**
 * Recent projects that match every word of the query, in name or folder path.
 * Name matches come first, then path-only matches; otherwise the order is kept
 * (most recently opened first, as stored).
 */
export function filterProjects<T extends LauncherProject>(projects: T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return projects;
  const named: T[] = [];
  const pathed: T[] = [];
  for (const p of projects) {
    const name = fold(p.name || "");
    const hay = name + " " + fold(p.path || "");
    if (!words.every((w) => hay.includes(w))) continue;
    (words.every((w) => name.includes(w)) ? named : pathed).push(p);
  }
  return [...named, ...pathed];
}

/**
 * A folder path as people read it: the home folder becomes "~" (macOS /Users/x,
 * Linux /home/x, Windows C:\Users\x), backslashes stay as typed.
 */
export function shortenPath(path: string): string {
  if (!path) return "";
  const m = path.match(/^(\/Users\/[^/]+|\/home\/[^/]+|[A-Za-z]:[\\/](?:Users|Documents and Settings)[\\/][^\\/]+)(?=$|[\\/])/);
  if (!m) return path;
  const rest = path.slice(m[0].length);
  return "~" + (rest || "");
}

/** The parent folder of a project path ("~/Desktop/evenrift"), for the row's second line. */
export function parentFolder(path: string): string {
  const short = shortenPath(path);
  const i = Math.max(short.lastIndexOf("/"), short.lastIndexOf("\\"));
  if (i <= 0) return short;
  return short.slice(0, i);
}

export type RelUnit = "second" | "minute" | "hour" | "day" | "week" | "month" | "year";

/**
 * How long ago a timestamp was, as a value + unit for Intl.RelativeTimeFormat
 * (value is negative = in the past). Under a minute reads as "now" (0 seconds).
 */
export function relativeTime(ts: number, now: number): { value: number; unit: RelUnit } {
  const s = Math.round((ts - now) / 1000);
  const a = Math.abs(s);
  if (a < 60) return { value: 0, unit: "second" };
  if (a < 3600) return { value: Math.round(s / 60), unit: "minute" };
  if (a < 86400) return { value: Math.round(s / 3600), unit: "hour" };
  if (a < 86400 * 7) return { value: Math.round(s / 86400), unit: "day" };
  if (a < 86400 * 30) return { value: Math.round(s / (86400 * 7)), unit: "week" };
  if (a < 86400 * 365) return { value: Math.round(s / (86400 * 30)), unit: "month" };
  return { value: Math.round(s / (86400 * 365)), unit: "year" };
}

/** "2 days ago" in the given language (falls back to English if Intl lacks it). */
export function formatRelative(ts: number, now: number, lang: string): string {
  if (!ts) return "";
  const { value, unit } = relativeTime(ts, now);
  try {
    return new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(value, unit);
  } catch {
    return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(value, unit);
  }
}

/** A stable tile colour per project (same project, same colour). */
const TILE_COLOURS = ["#5b7fff", "#22a06b", "#c2410c", "#a855f7", "#0e9aa7", "#d97706", "#db2777", "#4f46e5"];
export function projectTileColour(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return TILE_COLOURS[Math.abs(h) % TILE_COLOURS.length];
}

/** The letter on a project's tile: the first letter or digit of its name. */
export function projectInitial(name: string): string {
  const m = (name || "").match(/[\p{L}\p{N}]/u);
  return m ? m[0].toUpperCase() : "?";
}
