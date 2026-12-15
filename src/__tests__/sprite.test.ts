import { describe, it, expect } from "vitest";
import {
  detectSpriteGrid, framesFromName, findFrameSequences, frameSiblings, buildAssetItems, parseSpriteSheetJson,
  gridRects, effectiveGrid, frameAt, formatBytes, splitFrameNumber,
} from "../sprite";

// A fake image: `frames` little figures of size fw x fh laid out in a grid, each a
// filled block with a transparent margin of `pad` pixels, like a real sprite sheet.
function sheet(cols: number, rows: number, fw: number, fh: number, frames = cols * rows, pad = 2) {
  const w = cols * fw, h = rows * fh;
  const alpha = (x: number, y: number) => {
    const c = Math.floor(x / fw), r = Math.floor(y / fh);
    if (r * cols + c >= frames) return 0;
    const lx = x % fw, ly = y % fh;
    return lx >= pad && lx < fw - pad && ly >= pad && ly < fh - pad ? 255 : 0;
  };
  return { w, h, alpha };
}

describe("sprite detection", () => {
  it("finds the frames of a strip from the transparent gaps", () => {
    const s = sheet(8, 1, 32, 32);
    expect(detectSpriteGrid(s.w, s.h, { alpha: s.alpha })).toMatchObject({ cols: 8, rows: 1, frames: 8, reason: "gaps" });
  });

  it("finds a 4x2 sheet, and a sheet whose last row is partly empty", () => {
    const s = sheet(4, 2, 48, 48);
    expect(detectSpriteGrid(s.w, s.h, { alpha: s.alpha })).toMatchObject({ cols: 4, rows: 2, frames: 8 });
    const p = sheet(4, 2, 48, 48, 6);
    expect(detectSpriteGrid(p.w, p.h, { alpha: p.alpha })).toMatchObject({ cols: 4, rows: 2, frames: 6 });
  });

  it("finds frames that aren't square", () => {
    const s = sheet(6, 1, 24, 40);
    expect(detectSpriteGrid(s.w, s.h, { alpha: s.alpha })).toMatchObject({ cols: 6, rows: 1, frames: 6 });
  });

  it("leaves a single picture alone", () => {
    const s = sheet(1, 1, 320, 320);
    expect(detectSpriteGrid(s.w, s.h, { alpha: s.alpha })).toBeNull();
    // Opaque landscape art (no alpha gaps, not a whole-number strip).
    expect(detectSpriteGrid(480, 270, { alpha: () => 255 })).toBeNull();
    // A 2:1 texture isn't a strip unless its name says so.
    expect(detectSpriteGrid(1024, 512, { name: "grass.png" })).toBeNull();
    expect(detectSpriteGrid(1024, 512, { name: "hero_run.png" })).toMatchObject({ cols: 2, rows: 1 });
  });

  it("falls back to the shape when pixels can't be read", () => {
    expect(detectSpriteGrid(512, 64, { name: "anything.png" })).toMatchObject({ cols: 8, rows: 1, reason: "shape" });
    expect(detectSpriteGrid(64, 384, {})).toMatchObject({ cols: 1, rows: 6 });
  });

  it("reads GameMaker-style frame counts from the name", () => {
    expect(framesFromName("spr_player_run_strip8.png")).toBe(8);
    expect(framesFromName("slime_6f.png")).toBe(6);
    expect(framesFromName("portrait.png")).toBeNull();
    expect(detectSpriteGrid(240, 40, { name: "bat_strip6.png" })).toMatchObject({ cols: 6, reason: "name" });
  });
});

describe("frame sequences", () => {
  const a = (id: string, path: string) => ({ id, name: path.split("/").pop()!, mime: "image/png", path });
  it("groups numbered files in one folder, in number order", () => {
    const seqs = findFrameSequences([
      a("3", "characters/MAIN/crouch_fire/crouch_fire3.png"),
      a("1", "characters/MAIN/crouch_fire/crouch_fire1.png"),
      a("10", "characters/MAIN/crouch_fire/crouch_fire10.png"),
      a("2", "characters/MAIN/crouch_fire/crouch_fire2.png"),
      a("p", "characters/MAIN/portrait.png"),
      a("o1", "characters/MAIN/other/crouch_fire1.png"), // another folder: not part of it
    ]);
    expect(seqs).toHaveLength(1);
    expect(seqs[0]).toMatchObject({ name: "crouch_fire", assetIds: ["1", "2", "3", "10"] });
  });
  it("leaves out frames marked Not an animation, and still knows their siblings", () => {
    const files = ["S_0", "S_1", "S_2", "S_3"].map((n) => ({ ...a(n, `monsters/RHAZ/${n}.png`), sprite: { notSprite: true } }));
    expect(findFrameSequences(files)).toEqual([]);
    expect(buildAssetItems(files).map((i) => i.kind)).toEqual(["file", "file", "file", "file"]);
    expect(frameSiblings(files, "S_2")).toEqual(["S_0", "S_1", "S_2", "S_3"]);
    expect(frameSiblings([a("p", "x/portrait.png")], "p")).toEqual([]);
  });
  it("needs three frames", () => {
    expect(findFrameSequences([a("1", "x/face1.png"), a("2", "x/face2.png")])).toEqual([]);
  });
  it("splits names like run_01", () => {
    expect(splitFrameNumber("run_01.png")).toEqual({ base: "run", n: 1 });
    expect(splitFrameNumber("idle.png")).toBeNull();
  });
});

describe("sheet JSON, grids and playback", () => {
  it("reads Aseprite hash and array exports", () => {
    const hash = JSON.stringify({ frames: { "run 0.aseprite": { frame: { x: 0, y: 0, w: 32, h: 32 }, duration: 100 }, "run 1.aseprite": { frame: { x: 32, y: 0, w: 32, h: 32 }, duration: 150 } }, meta: { image: "run.png" } });
    expect(parseSpriteSheetJson(hash)).toEqual({ image: "run.png", frames: [{ x: 0, y: 0, w: 32, h: 32, duration: 100 }, { x: 32, y: 0, w: 32, h: 32, duration: 150 }] });
    const arr = JSON.stringify({ frames: [{ filename: "a", frame: { x: 0, y: 0, w: 8, h: 8 } }], meta: {} });
    expect(parseSpriteSheetJson(arr)?.frames).toHaveLength(1);
    expect(parseSpriteSheetJson('{"fields":[]}')).toBeNull();
    expect(parseSpriteSheetJson("not json")).toBeNull();
  });

  it("lays out grid frames in reading order", () => {
    expect(gridRects(64, 64, 2, 2, 3)).toEqual([
      { x: 0, y: 0, w: 32, h: 32 }, { x: 32, y: 0, w: 32, h: 32 }, { x: 0, y: 32, w: 32, h: 32 },
    ]);
  });

  it("lets the user's settings win over detection", () => {
    const det = { cols: 8, rows: 1, frames: 8, reason: "gaps" as const };
    expect(effectiveGrid(undefined, det)).toBe(det);
    expect(effectiveGrid({ notSprite: true }, det)).toBeNull();
    expect(effectiveGrid({ cols: 4, rows: 2, frames: 7 }, det)).toEqual({ cols: 4, rows: 2, frames: 7, reason: "manual" });
  });

  it("picks the frame for a moment in time", () => {
    expect(frameAt(0, 8, 12)).toBe(0);
    expect(frameAt(250, 8, 12)).toBe(3);
    expect(frameAt(1000, 8, 12)).toBe(4); // 12 frames in a second wraps past 8
    expect(frameAt(120, 2, 12, [100, 150])).toBe(1); // per-frame durations (Aseprite)
    expect(frameAt(260, 2, 12, [100, 150])).toBe(0);
  });

  it("formats sizes without 0.0 KB", () => {
    expect(formatBytes(48)).toBe("48 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(3.5 * 1024 * 1024)).toBe("3.5 MB");
    expect(formatBytes(0)).toBe("—");
  });
});

describe("gallery items", () => {
  it("shows a frame sequence once, where its first file was", async () => {
    const { buildAssetItems } = await import("../sprite");
    const a = (id: string, name: string) => ({ id, name, mime: "image/png", path: "c/R/" + name });
    const items = buildAssetItems([a("p", "portrait.png"), a("r2", "run2.png"), a("r1", "run1.png"), a("x", "map.png"), a("r3", "run3.png")]);
    expect(items.map((i) => (i.kind === "seq" ? `seq:${i.name}:${i.frames.map((f) => f.id).join(",")}` : i.asset.id))).toEqual(["p", "seq:run:r1,r2,r3", "x"]);
  });
});
