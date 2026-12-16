import { describe, it, expect } from "vitest";
import type { AssetFile, Collection } from "../types";
import { coverCandidates, filterCovers, findCover, sortCovers, cropFromRect, cropToPixels, isBannerShaped, isPixelSized } from "../wiki/coverPickerLogic";
import { cleanAppearance, cleanCoverCrop, normalizeAppearance } from "../wiki/appearance";
import { wikiStatus } from "../wiki/wikiStatus";

const file = (name: string, folder = "characters/ARIA", extra: Partial<AssetFile> = {}): AssetFile =>
  ({ id: folder + "/" + name, name, mime: /\.png$/.test(name) ? "image/png" : /\.json$/.test(name) ? "application/json" : "audio/ogg", size: 10, path: folder + "/" + name, createdAt: "", ...extra } as AssetFile);

const cols = (): Collection[] => [
  {
    id: "c1", name: "Characters", color: "#f00", fields: [],
    rows: [
      { id: "r1", values: { id: "ARIA", name: "Aria" }, assets: [...[1, 2, 3, 4].map((i) => file(`walk${i}.png`)), file("portrait.png"), file("theme.ogg")] },
      { id: "r2", values: { id: "THERON", name: "Theron" }, assets: [file("run_strip8.png", "characters/THERON"), file("hero.png", "characters/THERON"), file("hero.json", "characters/THERON")] },
    ],
  } as unknown as Collection,
  { id: "c2", name: "Locations", fields: [], rows: [{ id: "r3", values: { id: "EMBERFALL", name: "Emberfall" }, assets: [file("valley.png", "locations/EMBERFALL")] }] } as unknown as Collection,
];

describe("wiki cover picker", () => {
  const all = coverCandidates(cols());

  it("collapses numbered frames into one sprite item that points at the first frame", () => {
    const walk = all.find((c) => c.name === "walk")!;
    expect(walk.kind).toBe("sprite");
    expect(walk.path).toBe("characters/ARIA/walk1.png");
    expect(all.filter((c) => c.rowId === "r1")).toHaveLength(3);
  });

  it("marks sheets as sprites, skips a sheet's JSON and keeps audio as unusable", () => {
    expect(all.find((c) => c.name === "run_strip8.png")!.kind).toBe("sprite");
    expect(all.find((c) => c.name === "hero.png")!.kind).toBe("sprite");
    expect(all.some((c) => c.name === "hero.json")).toBe(false);
    const ogg = all.find((c) => c.name === "theme.ogg")!;
    expect(ogg.usable).toBe(false);
    expect(sortCovers(all).at(-1)).toBe(ogg);
  });

  it("filters by text, kind, table and record", () => {
    expect(filterCovers(all, { query: "emberfall" }).map((c) => c.name)).toEqual(["valley.png"]);
    expect(filterCovers(all, { query: "theron run" }).map((c) => c.name)).toEqual(["run_strip8.png"]);
    expect(filterCovers(all, { kind: "image" }).map((c) => c.name).sort()).toEqual(["portrait.png", "valley.png"]);
    expect(filterCovers(all, { collectionId: "c2" })).toHaveLength(1);
    expect(filterCovers(all, { rowId: "r2" })).toHaveLength(2);
  });

  it("finds the current cover, also by a later frame", () => {
    expect(findCover(all, "characters/ARIA/walk3.png")?.name).toBe("walk");
    expect(findCover(all, "nope.png")).toBeUndefined();
  });

  it("converts a frame rect to fractions and back", () => {
    const c = cropFromRect({ x: 32, y: 0, w: 32, h: 48 }, 256, 48)!;
    expect(c).toEqual({ x: 0.125, y: 0, w: 0.125, h: 1 });
    expect(cropToPixels(c, 256, 48)).toEqual({ x: 32, y: 0, w: 32, h: 48 });
    expect(cropFromRect({ x: 0, y: 0, w: 256, h: 48 }, 256, 48)).toBeNull();
  });

  it("knows banner-shaped and pixel-sized pictures", () => {
    expect(isBannerShaped(1600, 600)).toBe(true);
    expect(isBannerShaped(800, 800)).toBe(false);
    expect(isPixelSized(32, 48)).toBe(true);
    expect(isPixelSized(1600, 600)).toBe(false);
  });
});

describe("wiki cover settings", () => {
  it("keeps fit and crop only with a cover, drops defaults and junk", () => {
    expect(cleanAppearance({ coverPath: "a.png", coverFit: "fit", coverCrop: { x: 0, y: 0, w: 0.25, h: 1 } })).toEqual({ coverPath: "a.png", coverFit: "fit", coverCrop: { x: 0, y: 0, w: 0.25, h: 1 } });
    expect(cleanAppearance({ coverPath: "a.png", coverFit: "fill", coverCrop: { x: 0, y: 0, w: 1, h: 1 } })).toEqual({ coverPath: "a.png" });
    expect(cleanAppearance({ coverFit: "fit" })).toBeUndefined();
    expect(cleanCoverCrop({ x: "1", y: 0, w: 1, h: 1 })).toBeUndefined();
    expect(normalizeAppearance({ coverFit: "zoom" }).coverFit).toBe("fill");
  });
});

describe("wiki status", () => {
  it("web: live when published, off when a wiki existed, hidden when never published", () => {
    expect(wikiStatus({ desktop: false, published: true, hasRow: true })).toBe("live");
    expect(wikiStatus({ desktop: false, published: false, hasRow: true })).toBe("off");
    expect(wikiStatus({ desktop: false, published: false, hasRow: false })).toBe("none");
  });
  it("desktop: needs a link, says when it can't check, and when changes wait for a sync", () => {
    const base = { desktop: true, published: true, hasRow: true, linked: true, canCheck: true, localUnpushed: false };
    expect(wikiStatus(base)).toBe("live");
    expect(wikiStatus({ ...base, localUnpushed: true })).toBe("pending");
    expect(wikiStatus({ ...base, canCheck: false })).toBe("unchecked");
    expect(wikiStatus({ ...base, linked: false })).toBe("none");
    expect(wikiStatus({ ...base, published: false })).toBe("off");
  });
});
