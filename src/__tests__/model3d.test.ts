import { describe, expect, it } from "vitest";
import { modelFormat, isModelAsset, isUnsupportedModel, resolveModelResource, formatCount, formatClipTime, formatDims } from "../model3d";
import { assetMatchesQuery } from "../assetBrowserLogic";

describe("3D model helpers", () => {
  it("knows which files are previewable models", () => {
    expect(modelFormat("hero.GLB")).toBe("glb");
    expect(modelFormat("chars/MAIN/hero.gltf")).toBe("gltf");
    expect(modelFormat("Samba Dancing.fbx")).toBe("fbx");
    expect(modelFormat("rock.obj")).toBe("obj");
    expect(modelFormat("tree.vox")).toBe("vox");
    expect(modelFormat("hero.png")).toBeNull();
    expect(modelFormat("hero.glb.import")).toBeNull(); // Godot sidecar
    expect(isModelAsset({ name: "a.dae" })).toBe(true);
    expect(isUnsupportedModel({ name: "hero.blend" })).toBe(true);
    expect(isUnsupportedModel({ name: "hero.glb" })).toBe(false);
  });

  it("finds a model's textures relative to it, then by name anywhere in the record", () => {
    const assets = [
      { path: "characters/MAIN/hero/hero.gltf", name: "hero.gltf" },
      { path: "characters/MAIN/hero/hero.bin", name: "hero.bin" },
      { path: "characters/MAIN/hero/textures/Skin.png", name: "Skin.png" },
      { path: "characters/MAIN/other/eyes.png", name: "eyes.png" },
    ];
    const model = "characters/MAIN/hero/hero.gltf";
    expect(resolveModelResource(model, "hero.bin", assets)).toBe("characters/MAIN/hero/hero.bin");
    expect(resolveModelResource(model, "./textures/skin.png", assets)).toBe("characters/MAIN/hero/textures/Skin.png");
    expect(resolveModelResource(model, "textures%2FSkin.png", assets)).toBe("characters/MAIN/hero/textures/Skin.png");
    // Absolute path from the artist's machine: matched by file name.
    expect(resolveModelResource(model, "C:\\Users\\art\\eyes.png", assets)).toBe("characters/MAIN/other/eyes.png");
    expect(resolveModelResource(model, "../hero/hero.bin", assets)).toBe("characters/MAIN/hero/hero.bin");
    expect(resolveModelResource(model, "missing.png", assets)).toBeNull();
    expect(resolveModelResource(model, "data:image/png;base64,AAA", assets)).toBeNull();
  });

  it("formats stats compactly", () => {
    expect(formatCount(950)).toBe("950");
    expect(formatCount(12_400)).toBe("12k");
    expect(formatCount(1_500)).toBe("1.5k");
    expect(formatCount(1_200_000)).toBe("1.2M");
    expect(formatClipTime(1.2)).toBe("1.20s");
    expect(formatClipTime(75)).toBe("1:15");
    expect(formatDims({ x: 1.8, y: 120, z: 0.5 })).toBe("1.80 × 120 × 0.50");
  });

  it("asset browser filter matches model files by name", () => {
    const item = { kind: "file" as const, key: "1", asset: { id: "1", name: "robot_idle.glb", path: "x/robot_idle.glb", size: 1, mime: "", createdAt: "" } };
    expect(assetMatchesQuery(item as never, "Aria", "robot glb")).toBe(true);
  });
});
