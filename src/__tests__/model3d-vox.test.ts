import { describe, expect, it } from "vitest";
import { loadModel } from "../model3dEngine";

// A MagicaVoxel file with models but no scene graph (no nTRN/nSHP), as older MagicaVoxel
// versions and Goxel write: two voxels in a 2×1×1 model.
function voxWithoutNodes(): string {
  const chunk = (id: string, content: number[], children: number[] = []) => {
    const head = new DataView(new ArrayBuffer(12));
    for (let i = 0; i < 4; i++) head.setUint8(i, id.charCodeAt(i));
    head.setUint32(4, content.length, true);
    head.setUint32(8, children.length, true);
    return [...new Uint8Array(head.buffer), ...content, ...children];
  };
  const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >> 24) & 255];
  const size = chunk("SIZE", [...u32(2), ...u32(1), ...u32(1)]);
  const xyzi = chunk("XYZI", [...u32(2), 0, 0, 0, 79, 1, 0, 0, 79]);
  const main = chunk("MAIN", [], [...size, ...xyzi]);
  const bytes = new Uint8Array([..."VOX ".split("").map((c) => c.charCodeAt(0)), ...u32(150), ...main]);
  return "data:application/octet-stream;base64," + Buffer.from(bytes).toString("base64");
}

describe("3D model loading", () => {
  it("opens a .vox file that has no scene graph", async () => {
    const m = await loadModel({ url: voxWithoutNodes(), name: "chest.vox", resolve: () => undefined });
    expect(m.stats.format).toBe("vox");
    expect(m.stats.meshes).toBe(1);
    expect(m.stats.triangles).toBeGreaterThan(0);
  });
});
