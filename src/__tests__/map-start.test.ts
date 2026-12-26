import { describe, expect, it } from "vitest";
import { freeFileName, mapNameFromFile, recordFromItem, recordItems } from "../mapStart";

describe("mapNameFromFile", () => {
  it("turns a file name into a readable name", () => {
    expect(mapNameFromFile("emberfall_valley-v2.png")).toBe("Emberfall valley");
    expect(mapNameFromFile("DrownedCoast.jpg")).toBe("Drowned Coast");
    expect(mapNameFromFile("old roads (1).webp")).toBe("Old roads");
    expect(mapNameFromFile("世界地图.png")).toBe("世界地图");
    expect(mapNameFromFile("Mapleford.png")).toBe("Mapleford");
  });
  it("gives nothing for names that say nothing", () => {
    for (const n of ["IMG_1234.jpg", "image.png", "image (3).png", "Screenshot 2026-12-26 at 10.11.12.png", "untitled.png", "map.png", "world_map_final.png", "a3f9c1d2e4b5.png", "001.png", "download.jpg"]) {
      expect(mapNameFromFile(n), n).toBe("");
    }
  });
});

describe("freeFileName", () => {
  it("never reuses a name that's taken", () => {
    expect(freeFileName("map.jpg", [])).toBe("map.jpg");
    expect(freeFileName("map.jpg", ["MAP.jpg", "map_2.jpg"])).toBe("map_3.jpg");
  });
});

describe("record picker items", () => {
  it("round-trips ids and carries the tag", () => {
    const cols = [{ id: "locations", name: "Locations", color: "#123456", rows: [{ id: "r|1", values: { id: "EMBERFALL", name: "Emberfall" } }] }] as any;
    const [it0] = recordItems(cols, () => "Has a map");
    expect(it0).toMatchObject({ label: "Emberfall", sub: "Locations", tag: "Has a map" });
    expect(recordFromItem(it0.id)).toEqual({ collectionId: "locations", entityId: "r|1" });
  });
});
