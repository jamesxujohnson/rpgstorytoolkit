import { describe, expect, it } from "vitest";
import { mergeProjects, stableStringify } from "../syncMerge";
import type { Project } from "../types";
import { seed } from "./helpers";

// Desktop ⇄ web merge. In these tests both sides use the same asset paths, so
// webLocal = webRaw and baseWeb = baseLocal.
const merge = (base: Project | null, local: Project, web: Project) =>
  mergeProjects({ baseLocal: base, baseWeb: base, local, webRaw: web, webLocal: web });
const clone = (p: Project): Project => structuredClone(p);

describe("sync merge", () => {
  it("takes an edit made on one side only", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    web.documents[0].title = "Renamed on the web";
    const { merged, conflicts } = merge(base, local, web);
    expect(merged.documents[0].title).toBe("Renamed on the web");
    expect(conflicts).toEqual([]);
  });

  it("keeps new documents from both sides", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    local.documents.push({ id: "doc_local", title: "Local new", folderPath: [], content: "", entityLinks: [] });
    web.documents.push({ id: "doc_web", title: "Web new", folderPath: [], content: "", entityLinks: [] });
    const titles = merge(base, local, web).merged.documents.map((d) => d.title);
    expect(titles).toContain("Local new");
    expect(titles).toContain("Web new");
  });

  it("keeps both copies when the same document was edited on both sides", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    local.documents[0].content = "local words";
    web.documents[0].content = "web words";
    const { merged, conflicts } = merge(base, local, web);
    expect(conflicts.map((c) => c.kind)).toContain("document");
    const contents = merged.documents.map((d) => d.content);
    expect(contents).toContain("local words");
    expect(contents).toContain("web words");
    expect(merged.documents.some((d) => d.title.endsWith("(web copy)"))).toBe(true);
  });

  it("an edit beats a delete", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    const id = base.documents[0].id;
    local.documents = local.documents.filter((d) => d.id !== id);
    web.documents.find((d) => d.id === id)!.content = "still wanted";
    const { merged } = merge(base, local, web);
    expect(merged.documents.find((d) => d.id === id)?.content).toBe("still wanted");
  });

  it("a delete on one side goes through when the other side didn't touch it", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    const id = base.documents[0].id;
    web.documents = web.documents.filter((d) => d.id !== id);
    expect(merge(base, local, web).merged.documents.some((d) => d.id === id)).toBe(false);
  });

  it("with no baseline, nothing is deleted", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    web.documents = web.documents.slice(1);
    expect(merge(null, local, web).merged.documents.length).toBe(base.documents.length);
  });

  it("merges record edits per record", () => {
    const base = seed();
    const local = clone(base);
    const web = clone(base);
    local.collections[0].rows[0].values.name = "Local name";
    web.collections[0].rows[1].values.name = "Web name";
    const { merged, conflicts } = merge(base, local, web);
    expect(merged.collections[0].rows[0].values.name).toBe("Local name");
    expect(merged.collections[0].rows[1].values.name).toBe("Web name");
    expect(conflicts).toEqual([]);
  });

  it("stableStringify ignores key order", () => {
    expect(stableStringify({ a: 1, b: { c: 2, d: 3 } })).toBe(stableStringify({ b: { d: 3, c: 2 }, a: 1 }));
  });
});
