import { describe, expect, it } from "vitest";
import { buildNativeMenuSpec, type NativeMenuNode, type NativeMenuState } from "../nativeMenu";

const t = (k: string) => k;
const base: NativeMenuState = {
  appName: "RPG Story Toolkit",
  inProject: true,
  lang: "en",
  langs: [{ code: "en", native: "English" }, { code: "ja", native: "日本語" }],
  syncLinked: false,
  autoSync: true,
  split: false,
  isRail: false,
  showAssets: true,
  showConditions: false,
  themeLabel: "Dark",
  busy: false,
  canDelete: true,
};

const menu = (spec: NativeMenuNode[], title: string) => {
  const m = spec.find((n) => n.kind === "sub" && n.text === title);
  if (!m || m.kind !== "sub") throw new Error("no menu " + title);
  return m.items;
};
const ids = (items: NativeMenuNode[]): string[] =>
  items.flatMap((n) => (n.kind === "item" || n.kind === "check" ? [n.id] : n.kind === "sub" ? ids(n.items) : []));

describe("native macOS menu", () => {
  it("mirrors the in-app File, View and Tools menus", () => {
    const spec = buildNativeMenuSpec(base, t);
    expect(spec.map((n) => (n.kind === "sub" ? n.text : "?"))).toEqual(
      ["RPG Story Toolkit", "menu.file", "menu.edit", "menu.view", "menu.tools", "menu.window", "help.menu"],
    );
    expect(ids(menu(spec, "help.menu"))).toEqual(["helpCenter", "helpEngines", "helpGuide", "helpShortcuts", "helpContact", "helpWebsite"]);
    const file = ids(menu(spec, "menu.file"));
    for (const id of ["save", "createProject", "switchProject", "moveProject", "syncToWeb", "publishWiki", "importFiles", "exportProject", "importProject",
      "exportConditions", "exportTables", "exportDocuments", "exportAssets", "conditions", "engineFiles", "aiConnect", "lang:en", "lang:ja", "deleteProject"]) {
      expect(file).toContain(id);
    }
    expect(ids(menu(spec, "menu.view"))).toEqual(["openBeside", "sidebarRail", "toggleAssets", "toggleConditions", "cycleTheme"]);
    expect(ids(menu(spec, "menu.tools"))).toEqual(["openTimeline", "openWorldMap"]);
    // Copy / paste keep working: the Edit menu has the native items.
    expect(menu(spec, "menu.edit")).toContainEqual({ kind: "native", item: "Paste" });
  });

  it("follows the state: sync, beside pane, rail, language", () => {
    const spec = buildNativeMenuSpec({ ...base, syncLinked: true, split: true, isRail: true, lang: "ja" }, t);
    const file = menu(spec, "menu.file");
    expect(ids(file)).toEqual(expect.arrayContaining(["syncNow", "autoSync", "restoreBackup"]));
    expect(ids(file)).not.toContain("syncToWeb");
    expect(ids(file)).not.toContain("wikiSettings");
    expect(ids(menu(spec, "menu.view"))).toEqual(["closeBeside", "swapPanes", "sidebarRail", "cycleTheme"]);
    const langs = (file.find((n) => n.kind === "sub" && n.text === "lang.label") as { items: NativeMenuNode[] }).items;
    expect(langs.filter((n) => n.kind === "check" && n.checked).map((n) => (n as { id: string }).id)).toEqual(["lang:ja"]);
  });

  it("offers the wiki items once the wiki is published", () => {
    const file = ids(menu(buildNativeMenuSpec({ ...base, wikiPublished: true }, t), "menu.file"));
    expect(file).toEqual(expect.arrayContaining(["openWiki", "wikiSettings", "unpublishWiki"]));
    expect(file).not.toContain("publishWiki");
  });

  it("keeps project items out of the launcher", () => {
    const spec = buildNativeMenuSpec({ ...base, inProject: false }, t);
    expect(ids(spec)).toEqual(["checkUpdates"]);
  });
});
