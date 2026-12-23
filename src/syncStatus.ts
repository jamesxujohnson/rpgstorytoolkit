// Sync status, the recent-changes feed and the review choices, as pure logic (no React,
// Tauri or Supabase) so they can be tested. The UI is src/SyncPanel.tsx + src/SyncReview.tsx.
import type { CollectionRow, Project, SyncReviewItem } from "./types";
import { reviewPairExists } from "./syncMerge";

// ── Status pill ──────────────────────────────────────────────────────────────
// What the pill next to the project name says. One word for each situation a user can
// act on; "pending" (local edits waiting for auto-sync) still reads as calm progress.
export type SyncPillState =
  | "local"    // only on this computer (not linked to the web)
  | "syncing"  // a sync is running
  | "review"   // something was edited in two places and waits for a pick
  | "offline"  // linked, no connection
  | "signin"   // linked, signed out (or signed into another account)
  | "upgrade"  // linked, signed in, no Pro
  | "pending"  // local edits not on the web yet (auto-sync off, or about to run)
  | "web"      // the web copy is newer (auto-sync pulls it)
  | "both"     // both changed and nothing has merged them yet
  | "synced";  // this computer and the web match

export interface SyncPillInput {
  linked: boolean;
  syncing: boolean;
  reviewCount: number;
  offline: boolean;
  signedIn: boolean;      // signed into the account the project is linked to
  pro: boolean;
  localUnpushed: boolean;
  webNewer: boolean;
}

export function syncPillState(s: SyncPillInput): SyncPillState {
  if (s.syncing) return "syncing";
  if (s.reviewCount > 0) return "review";
  // Offline wins over "only on this computer": it's the one thing worth knowing then.
  if (s.offline) return "offline";
  if (!s.linked) return "local";
  if (!s.signedIn) return "signin";
  if (!s.pro) return "upgrade";
  if (s.webNewer && s.localUnpushed) return "both";
  if (s.webNewer) return "web";
  if (s.localUnpushed) return "pending";
  return "synced";
}

// Pills that ask for attention (amber). Everything else is calm.
export const ATTENTION_STATES: SyncPillState[] = ["review", "both"];

// "2 min ago" style label input: whole minutes / hours / days since `iso`.
export function agoParts(iso: string | null | undefined, now = Date.now()): { unit: "now" | "min" | "hour" | "day"; n: number } | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (mins < 1) return { unit: "now", n: 0 };
  if (mins < 60) return { unit: "min", n: mins };
  if (mins < 60 * 24) return { unit: "hour", n: Math.round(mins / 60) };
  return { unit: "day", n: Math.round(mins / 1440) };
}

// What a desktop push leaves on the web copy: when, and the linked folder's own name
// (never the full path, which can hold the user's name).
export function desktopSyncStamp(vaultPath: string | null | undefined, now = new Date()): { at: string; folder?: string } {
  const folder = (vaultPath ?? "").split(/[/\\]+/).filter(Boolean).pop();
  return { at: now.toISOString(), ...(folder ? { folder } : {}) };
}

// ── Recent changes feed ──────────────────────────────────────────────────────
// A short, per-device list of what changed the project from outside or went out, shown
// in the sync panel. Stored in localStorage per project (not project data: it describes
// this device's view, and shouldn't sync or bloat the project).
export type SyncActivitySource = "web" | "desktop" | "ai" | "rpgmaker" | "you";
export interface SyncActivity {
  at: string;
  source: SyncActivitySource;
  // i18n key + values to fill in ({n}, {item}).
  key: string;
  n?: number;
  item?: string;
}
export const ACTIVITY_MAX = 20;
export const activityStorageKey = (projectId: string) => `rpgst_sync_activity_${projectId}`;

// Newest first; an entry identical to the newest one (same source/key/item/n) within a
// minute just moves to the top instead of repeating.
export function addActivity(list: SyncActivity[], entry: SyncActivity): SyncActivity[] {
  const top = list[0];
  if (top && top.source === entry.source && top.key === entry.key && top.item === entry.item && top.n === entry.n
    && Math.abs(Date.parse(entry.at) - Date.parse(top.at)) < 60_000) {
    return [entry, ...list.slice(1)];
  }
  return [entry, ...list].slice(0, ACTIVITY_MAX);
}

export function readActivity(storage: Pick<Storage, "getItem"> | undefined, projectId: string): SyncActivity[] {
  try {
    const raw = storage?.getItem(activityStorageKey(projectId));
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => x && typeof x.key === "string" && typeof x.at === "string").slice(0, ACTIVITY_MAX) : [];
  } catch {
    return [];
  }
}

// ── Review: items edited in two places ───────────────────────────────────────
export type ReviewChoice = "keep" | "other" | "both";

// The open review items (both versions still present).
export function openReviews(p: Project | null | undefined): SyncReviewItem[] {
  if (!p?.syncReview?.length) return [];
  return p.syncReview.filter((r) => reviewPairExists(p, r));
}

const stripLabel = (s: string, label?: string) => {
  if (!label) return s;
  const tail = ` (${label})`;
  return s.endsWith(tail) ? s.slice(0, -tail.length) : s;
};

// Resolve one pair:
//  keep  = keep the version in place, drop the copy;
//  other = the version in place takes the copy's content (keeping its own id, record ID
//          and asset files), then the copy goes;
//  both  = keep both as they are (the copy stays, with its own name / ID).
export function resolveReview(p: Project, itemId: string, choice: ReviewChoice): Project {
  const r = (p.syncReview ?? []).find((x) => x.id === itemId);
  if (!r) return p;
  const rest = (p.syncReview ?? []).filter((x) => x.id !== itemId);
  const out: Project = { ...p, syncReview: rest.length ? rest : undefined };
  if (choice === "both" || !reviewPairExists(p, r)) return out;

  if (r.kind === "document") {
    const other = p.documents.find((d) => d.id === r.otherId)!;
    out.documents = p.documents
      .filter((d) => d.id !== r.otherId)
      .map((d) => {
        if (choice !== "other" || d.id !== r.keepId) return d;
        return {
          ...other,
          id: d.id,
          title: stripLabel(other.title, r.copyLabel),
          folderPath: d.folderPath,
          timelinePos: d.timelinePos,
          entityLinks: (other.entityLinks ?? []).map((x) => ({ ...x, docId: d.id })),
        };
      });
    return out;
  }

  if (r.kind === "record") {
    out.collections = p.collections.map((c) => {
      if (c.id !== r.collectionId) return c;
      const other = c.rows.find((x) => x.id === r.otherId)!;
      return {
        ...c,
        rows: c.rows
          .filter((x) => x.id !== r.otherId)
          .map((row) => {
            if (choice !== "other" || row.id !== r.keepId) return row;
            const assets = [...(row.assets ?? []), ...(other.assets ?? []).filter((a) => !(row.assets ?? []).some((b) => b.id === a.id))];
            const values: CollectionRow["values"] = { ...other.values, id: row.values?.id ?? "" };
            if (typeof values.name === "string") values.name = stripLabel(values.name, r.copyLabel);
            return {
              ...other,
              id: row.id,
              values,
              assets,
              profileAssetId: other.profileAssetId ?? row.profileAssetId,
              descriptionLinks: other.descriptionLinks?.map((x) => ({ ...x, docId: row.id })),
            };
          }),
      };
    });
    return out;
  }

  out.datasets = p.datasets.map((d) => {
    if (d.id !== r.datasetId) return d;
    const other = d.entries.find((e) => e.id === r.otherId)!;
    return {
      ...d,
      entries: d.entries
        .filter((e) => e.id !== r.otherId)
        .map((e) => (choice === "other" && e.id === r.keepId ? { ...other, id: e.id } : e)),
    };
  });
  return out;
}
