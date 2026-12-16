// Pure helpers for 3D model assets (no three.js here, so the main bundle stays light and
// Vitest can test them). The renderer lives in model3dEngine.ts and is only loaded on demand.
import type { AssetFile } from "./types";

export type ModelFormat = "glb" | "gltf" | "fbx" | "obj" | "dae" | "stl" | "ply" | "vox";

const FORMAT_BY_EXT: Record<string, ModelFormat> = {
  glb: "glb", gltf: "gltf", fbx: "fbx", obj: "obj", dae: "dae", stl: "stl", ply: "ply", vox: "vox",
};

const extOf = (name: string) => (name.split(/[\\/]/).pop() || "").split(".").pop()?.toLowerCase() ?? "";

/** The 3D format of a file, or null when it isn't one we can preview. */
export function modelFormat(name: string): ModelFormat | null {
  return FORMAT_BY_EXT[extOf(name)] ?? null;
}

export const isModelAsset = (a: Pick<AssetFile, "name">) => modelFormat(a.name) !== null;

/** 3D source files we can't open in the browser; the viewer suggests exporting them to glTF. */
export const isUnsupportedModel = (a: Pick<AssetFile, "name">) =>
  /\.(blend|blend1|max|ma|mb|c4d|3ds|lwo|usd|usda|usdc|usdz|x3d|skp|ztl|spp)$/i.test(a.name);

/** Human label for the format ("glTF binary", "FBX", ...). Brand names, not translated. */
export function formatLabel(f: ModelFormat): string {
  switch (f) {
    case "glb": return "glTF (GLB)";
    case "gltf": return "glTF";
    case "fbx": return "FBX";
    case "obj": return "OBJ";
    case "dae": return "COLLADA";
    case "stl": return "STL";
    case "ply": return "PLY";
    case "vox": return "MagicaVoxel";
  }
}

/** Files a model may pull in next to it: textures, glTF buffers, OBJ materials. */
export const isModelResource = (a: Pick<AssetFile, "name">) =>
  /\.(png|jpe?g|webp|gif|bmp|tga|ktx2|dds|bin|mtl)$/i.test(a.name);

const norm = (p: string) => {
  const out: string[] = [];
  for (const seg of p.replace(/\\/g, "/").split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return out.join("/");
};

/**
 * Which of the record's files a reference inside a model points at. Tries the path relative to
 * the model first (`textures/skin.png` next to `hero.gltf`), then the bare file name anywhere in
 * the record (exporters often write absolute paths from the artist's machine).
 * Returns the asset's storage path, or null when it isn't there.
 */
export function resolveModelResource(modelPath: string, ref: string, assets: Pick<AssetFile, "path" | "name">[]): string | null {
  if (!ref || /^(data|blob|https?):/i.test(ref)) return null;
  let clean = ref;
  try { clean = decodeURIComponent(ref); } catch { /* keep as is */ }
  clean = clean.split(/[?#]/)[0];
  const dir = modelPath.replace(/\\/g, "/").split("/").slice(0, -1).join("/");
  const wanted = norm(dir ? dir + "/" + clean : clean).toLowerCase();
  const byPath = assets.find((a) => norm(a.path).toLowerCase() === wanted);
  if (byPath) return byPath.path;
  const base = (clean.replace(/\\/g, "/").split("/").pop() || "").toLowerCase();
  if (!base) return null;
  const byName = assets.find((a) => a.name.toLowerCase() === base);
  return byName ? byName.path : null;
}

/** "1.2 s" / "0:04" style clip length. */
export function formatClipTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  if (sec < 60) return sec.toFixed(sec < 10 ? 2 : 1) + "s";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Compact counts: 950, 12.4k, 1.2M. */
export function formatCount(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return (n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "") + "k";
  return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
}

/** Model size in its own units, rounded for display ("1.8 × 2.1 × 0.6"). */
export function formatDims(size: { x: number; y: number; z: number }): string {
  const f = (v: number) => {
    const a = Math.abs(v);
    return a >= 100 ? a.toFixed(0) : a >= 10 ? a.toFixed(1) : a.toFixed(2);
  };
  return `${f(size.x)} × ${f(size.y)} × ${f(size.z)}`;
}

/** Stats the viewer shows in its inspector. */
export interface ModelStats {
  format: ModelFormat;
  triangles: number;
  vertices: number;
  meshes: number;
  materials: number;
  textures: number;
  bones: number;
  size: { x: number; y: number; z: number };
  clips: { name: string; duration: number }[];
  /** References the model makes that aren't among the record's files. */
  missing: string[];
}
