import { describe, it, expect } from "vitest";
import { assetMatchesQuery } from "../assetBrowserLogic";
import { rankQuickItems, type QuickItem } from "../QuickOpen";
import type { AssetFile } from "../types";
import { buildAssetItems } from "../sprite";

const file = (name: string): AssetFile => ({ id: name, name, mime: "image/png", size: 10, path: "t/r/" + name, createdAt: "" } as AssetFile);

describe("asset browser filter", () => {
  const [run] = buildAssetItems([file("aria_run.png")]);
  it("matches the file name, any case", () => {
    expect(assetMatchesQuery(run, "Aria ARIA", "RUN")).toBe(true);
    expect(assetMatchesQuery(run, "Aria ARIA", "idle")).toBe(false);
  });
  it("matches the record and needs every word", () => {
    expect(assetMatchesQuery(run, "Theron THERON", "theron run")).toBe(true);
    expect(assetMatchesQuery(run, "Theron THERON", "theron idle")).toBe(false);
  });
  it("an empty filter matches everything", () => {
    expect(assetMatchesQuery(run, "", "  ")).toBe(true);
  });
  it("matches a numbered sequence by its name or a frame's name", () => {
    const items = buildAssetItems([1, 2, 3].map((i) => file(`crouch_fire${i}.png`)));
    expect(items).toHaveLength(1);
    expect(assetMatchesQuery(items[0], "", "crouch")).toBe(true);
    expect(assetMatchesQuery(items[0], "", "fire2")).toBe(true);
  });
});

describe("quick open ranking", () => {
  const mk = (label: string, group: QuickItem["group"], sub = ""): QuickItem => ({ key: label + group, label, group, sub, onOpen: () => {} });
  const items = [mk("The Road to Emberfall", "doc", "Story"), mk("Emberfall", "record", "Locations"), mk("Characters", "table"), mk("Ember Shard", "record", "Items"), mk("Dialogue", "cond")];
  it("leaves records out until you type", () => {
    expect(rankQuickItems(items, "").map((i) => i.group)).not.toContain("record");
  });
  it("puts exact, then prefix, then word matches first", () => {
    expect(rankQuickItems(items, "emberfall").map((i) => i.label)).toEqual(["Emberfall", "The Road to Emberfall"]);
    expect(rankQuickItems(items, "ember")[0].label).toBe("Ember Shard");
  });
  it("finds things by their folder or table", () => {
    expect(rankQuickItems(items, "story").map((i) => i.label)).toEqual(["The Road to Emberfall"]);
  });
});
