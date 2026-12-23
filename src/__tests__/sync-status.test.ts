import { describe, expect, it } from "vitest";
import { mergeProjects } from "../syncMerge";
import { addActivity, agoParts, desktopSyncStamp, openReviews, readActivity, resolveReview, syncPillState, type SyncActivity } from "../syncStatus";
import type { Project } from "../types";
import { seed } from "./helpers";

const clone = (p: Project): Project => structuredClone(p);
const merge = (base: Project, local: Project, web: Project) =>
  mergeProjects({ baseLocal: base, baseWeb: base, local, webRaw: web, webLocal: web, now: "2026-12-16T10:00:00.000Z" });

const pill = (o: Partial<Parameters<typeof syncPillState>[0]>) =>
  syncPillState({ linked: true, syncing: false, reviewCount: 0, offline: false, signedIn: true, pro: true, localUnpushed: false, webNewer: false, ...o });

describe("sync status pill", () => {
  it("names each situation once, most urgent first", () => {
    expect(pill({ linked: false })).toBe("local");
    expect(pill({ linked: false, offline: true })).toBe("offline");
    expect(pill({})).toBe("synced");
    expect(pill({ localUnpushed: true })).toBe("pending");
    expect(pill({ webNewer: true })).toBe("web");
    expect(pill({ webNewer: true, localUnpushed: true })).toBe("both");
    expect(pill({ offline: true, localUnpushed: true })).toBe("offline");
    expect(pill({ signedIn: false })).toBe("signin");
    expect(pill({ pro: false })).toBe("upgrade");
    expect(pill({ syncing: true, reviewCount: 2 })).toBe("syncing");
    expect(pill({ reviewCount: 2, linked: false })).toBe("review");
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-12-16T10:00:00Z");
    expect(agoParts("2026-12-16T09:59:50Z", now)).toEqual({ unit: "now", n: 0 });
    expect(agoParts("2026-12-16T09:58:00Z", now)).toEqual({ unit: "min", n: 2 });
    expect(agoParts("2026-12-16T07:00:00Z", now)).toEqual({ unit: "hour", n: 3 });
    expect(agoParts(null, now)).toBeNull();
  });
});

describe("recent changes feed", () => {
  const e = (at: string, key = "act.pushed"): SyncActivity => ({ at, source: "web", key });
  it("puts the newest first and folds a repeat within a minute", () => {
    let list: SyncActivity[] = [];
    list = addActivity(list, e("2026-12-16T10:00:00Z"));
    list = addActivity(list, e("2026-12-16T10:00:30Z"));
    expect(list).toHaveLength(1);
    list = addActivity(list, e("2026-12-16T10:05:00Z"));
    list = addActivity(list, e("2026-12-16T10:06:00Z", "act.pulled"));
    expect(list.map((x) => x.key)).toEqual(["act.pulled", "act.pushed", "act.pushed"]);
  });
  it("keeps at most 20 and survives bad storage", () => {
    let list: SyncActivity[] = [];
    for (let i = 0; i < 30; i++) list = addActivity(list, e(new Date(Date.UTC(2026, 11, 16, 0, i * 2)).toISOString(), "k" + i));
    expect(list).toHaveLength(20);
    expect(readActivity({ getItem: () => "{oops" }, "p")).toEqual([]);
    expect(readActivity({ getItem: () => JSON.stringify(list) }, "p")).toHaveLength(20);
  });
});

describe("review: items edited in two places", () => {
  function conflictOnRecord() {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    const col = local.collections[0];
    const rowId = col.rows[0].id;
    col.rows[0].values = { ...col.rows[0].values, role: "Ranger" };
    const wcol = web.collections[0];
    wcol.rows[0].values = { ...wcol.rows[0].values, role: "Ranger captain" };
    const { merged } = merge(base, local, web);
    return { merged, colId: col.id, rowId, recId: String(col.rows[0].values.id) };
  }

  it("a merge lists every pair it kept twice", () => {
    const { merged, rowId } = conflictOnRecord();
    const open = openReviews(merged);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ kind: "record", keepId: rowId, source: "web", copyLabel: "web copy", at: "2026-12-16T10:00:00.000Z" });
  });

  it("keep this one drops the copy", () => {
    const { merged, colId, rowId } = conflictOnRecord();
    const r = openReviews(merged)[0];
    const out = resolveReview(merged, r.id, "keep");
    const rows = out.collections.find((c) => c.id === colId)!.rows;
    expect(rows.some((x) => x.id === r.otherId)).toBe(false);
    expect(rows.find((x) => x.id === rowId)!.values.role).toBe("Ranger");
    expect(openReviews(out)).toHaveLength(0);
    expect(out.syncReview).toBeUndefined();
  });

  it("keep the other takes its values but keeps the record's own ID and name", () => {
    const { merged, colId, rowId, recId } = conflictOnRecord();
    const r = openReviews(merged)[0];
    const before = merged.collections.find((c) => c.id === colId)!.rows.find((x) => x.id === rowId)!;
    const out = resolveReview(merged, r.id, "other");
    const rows = out.collections.find((c) => c.id === colId)!.rows;
    const row = rows.find((x) => x.id === rowId)!;
    expect(rows.some((x) => x.id === r.otherId)).toBe(false);
    expect(row.values.role).toBe("Ranger captain");
    expect(row.values.id).toBe(recId);
    expect(row.values.name).toBe(before.values.name);
  });

  it("keep both leaves both versions and clears the item", () => {
    const { merged, colId } = conflictOnRecord();
    const r = openReviews(merged)[0];
    const out = resolveReview(merged, r.id, "both");
    expect(out.collections.find((c) => c.id === colId)!.rows.some((x) => x.id === r.otherId)).toBe(true);
    expect(openReviews(out)).toHaveLength(0);
  });

  it("documents: keep the other keeps the title without the copy label", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    local.documents[0].content = "local words";
    web.documents[0].content = "web words";
    const { merged } = merge(base, local, web);
    const r = openReviews(merged).find((x) => x.kind === "document")!;
    const out = resolveReview(merged, r.id, "other");
    const doc = out.documents.find((d) => d.id === r.keepId)!;
    expect(doc.content).toBe("web words");
    expect(doc.title).toBe(base.documents[0].title);
    expect(out.documents.some((d) => d.id === r.otherId)).toBe(false);
  });

  it("open items survive the next merge and drop out once a version is deleted", () => {
    const { merged, colId } = conflictOnRecord();
    const r = openReviews(merged)[0];
    // Next sync: nothing new on the web; the open item is carried over.
    const again = merge(merged, clone(merged), clone(merged)).merged;
    expect(openReviews(again).map((x) => x.id)).toEqual([r.id]);
    // The user deletes the copy by hand: the item is no longer open.
    const gone = clone(again);
    gone.collections = gone.collections.map((c) => (c.id === colId ? { ...c, rows: c.rows.filter((x) => x.id !== r.otherId) } : c));
    expect(openReviews(gone)).toHaveLength(0);
  });
});

describe("desktop push stamp", () => {
  it("names the linked folder without giving away its path", () => {
    const now = new Date("2026-12-23T07:00:00.000Z");
    const at = now.toISOString();
    expect(desktopSyncStamp("/Users/sam/Games/Ember/", now)).toEqual({ at, folder: "Ember" });
    expect(desktopSyncStamp("C:\\Users\\sam\\Ember", now)).toEqual({ at, folder: "Ember" });
    expect(desktopSyncStamp(null, now)).toEqual({ at });
  });
});
