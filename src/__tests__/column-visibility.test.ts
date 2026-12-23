import { describe, expect, it } from "vitest";
import { createSeedProject } from "../platform/seedProject";
import { buildWikiSnapshot } from "../wiki/wikiSnapshot";
import { loadColumnSettings, visibleFields, withColumnHidden, withColumnWikiVisibility } from "../columnVisibility";

const table = () => {
  const p = createSeedProject("T", undefined, "en");
  return { p, c: p.collections.find((x) => x.schema.some((f) => f.id === "role"))! };
};
const publish = (p: ReturnType<typeof table>["p"], c: ReturnType<typeof table>["c"]) =>
  buildWikiSnapshot({ ...p, collections: p.collections.map((x) => (x.id === c.id ? c : x)) }, [], [c.id]);

describe("columns hidden in the table vs on the wiki", () => {
  it("hiding columns in the table changes nothing on the wiki", () => {
    const { p, c } = table();
    let h = withColumnHidden(c, "description", true);
    h = withColumnHidden(h, "role", true);
    expect(visibleFields(h).map((f) => f.id)).toEqual(c.schema.map((f) => f.id).filter((id) => id !== "description" && id !== "role"));
    expect(publish(p, h)).toEqual(publish(p, c));
    expect(withColumnHidden(withColumnHidden(h, "role", false), "description", false)).toEqual(c);
  });

  it("Name always shows", () => {
    const { c } = table();
    expect(visibleFields(withColumnHidden(c, "name", true)).some((f) => f.id === "name")).toBe(true);
  });

  it("hiding the Description on the wiki keeps it in the table", () => {
    const { p, c } = table();
    const text = String(c.rows[0].values.description);
    expect(text.length).toBeGreaterThan(5);
    const h = withColumnWikiVisibility(c, "description", "hidden");
    expect(visibleFields(h)).toEqual(c.schema);
    expect(JSON.stringify(publish(p, c))).toContain(JSON.stringify(text).slice(1, -1));
    expect(JSON.stringify(publish(p, h))).not.toContain(JSON.stringify(text).slice(1, -1));
    expect(withColumnWikiVisibility(h, "description", "shown").wikiFields).toBeUndefined();
  });
});

describe("loadColumnSettings", () => {
  it("keeps wiki and view settings across a reload", () => {
    const s = { descriptionEnabled: true, hiddenColumns: ["role"], wikiFields: { hp: "redacted", role: "hidden" } };
    expect(loadColumnSettings(s)).toEqual(s);
  });

  it("an old hidden Description stays off the wiki and out of the table", () => {
    const once = loadColumnSettings({ descriptionEnabled: false });
    expect(once).toEqual({ descriptionEnabled: false, hiddenColumns: ["description"], wikiFields: { description: "hidden" } });
    expect(loadColumnSettings(once)).toEqual(once);
  });

  it("wiki-hidden Description doesn't get hidden in the table on reload", () => {
    const { c } = table();
    const h = withColumnWikiVisibility(c, "description", "hidden");
    expect(loadColumnSettings(h).hiddenColumns).toBeUndefined();
  });

  it("drops junk", () => {
    expect(loadColumnSettings({ hiddenColumns: "x", wikiFields: { a: "shown", b: 3 } })).toEqual({ descriptionEnabled: true });
  });
});
