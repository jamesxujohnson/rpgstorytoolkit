// The macOS menu bar of the desktop app. It mirrors the in-app File / View /
// Tools / Help menus (the top bar keeps them too), plus the standard Mac menus
// (app menu, Edit, Window). Without it Tauri shows its default menu, whose
// File menu holds only "Close Window".
//
// `buildNativeMenuSpec` is pure (tested in src/__tests__/native-menu.test.ts);
// `applyNativeMenu` turns a spec into a Tauri menu and sets it as the app menu.

export type PredefinedName =
  | "Separator" | "Copy" | "Cut" | "Paste" | "SelectAll" | "Undo" | "Redo"
  | "Minimize" | "Maximize" | "Fullscreen" | "Hide" | "HideOthers" | "ShowAll"
  | "CloseWindow" | "Quit" | "Services" | "BringAllToFront" | "About";

export type NativeMenuNode =
  | { kind: "item"; id: string; text: string; enabled?: boolean }
  | { kind: "check"; id: string; text: string; checked: boolean; enabled?: boolean }
  | { kind: "sep" }
  | { kind: "native"; item: PredefinedName }
  | { kind: "sub"; text: string; items: NativeMenuNode[]; enabled?: boolean };

export type NativeMenuState = {
  appName: string;
  /** false on the launcher: project items are left out. */
  inProject: boolean;
  lang: string;
  langs: { code: string; native: string }[];
  /** Desktop project linked to a web project. */
  syncLinked: boolean;
  autoSync: boolean;
  split: boolean;
  isRail: boolean;
  showAssets: boolean;
  showConditions: boolean;
  themeLabel: string;
  busy: boolean;
  canDelete: boolean;
  /** The project's public wiki is published (File shows Wiki settings / Unpublish / Open). */
  wikiPublished?: boolean;
};

const item = (id: string, text: string, enabled = true): NativeMenuNode => ({ kind: "item", id, text, enabled });
const sep: NativeMenuNode = { kind: "sep" };
const native = (n: PredefinedName): NativeMenuNode => ({ kind: "native", item: n });

export function buildNativeMenuSpec(s: NativeMenuState, t: (key: string) => string): NativeMenuNode[] {
  const app: NativeMenuNode = {
    kind: "sub",
    text: s.appName,
    items: [
      native("About"),
      item("checkUpdates", t("update.check")),
      sep,
      native("Services"),
      sep,
      native("Hide"),
      native("HideOthers"),
      native("ShowAll"),
      sep,
      native("Quit"),
    ],
  };

  const edit: NativeMenuNode = {
    kind: "sub",
    text: t("menu.edit"),
    items: [
      native("Undo"), native("Redo"), sep,
      native("Cut"), native("Copy"), native("Paste"), native("SelectAll"),
      ...(s.inProject ? [sep, item("replaceText", t("file.replaceText"))] : []),
    ],
  };

  const windowMenu: NativeMenuNode = {
    kind: "sub",
    text: t("menu.window"),
    items: [native("Minimize"), native("Maximize"), sep, native("BringAllToFront")],
  };

  if (!s.inProject) {
    return [app, { kind: "sub", text: t("menu.file"), items: [native("CloseWindow")] }, edit, windowMenu];
  }

  const b = !s.busy;
  const file: NativeMenuNode[] = [
    item("save", t("file.saveNow")),
    sep,
    item("createProject", t("file.createProject"), b),
    item("switchProject", t("file.switchProject"), b),
    item("moveProject", t("file.moveProject"), b),
    sep,
  ];
  if (s.syncLinked) {
    file.push(
      item("syncNow", t("file.syncNow")),
      { kind: "check", id: "autoSync", text: t("file.autoSync"), checked: s.autoSync },
      item("restoreBackup", t("backup.menu")),
    );
  } else {
    file.push(item("syncToWeb", t("file.syncToWeb")));
  }
  file.push(sep);
  if (s.wikiPublished) {
    file.push(item("openWiki", t("wikiPub.openBtn")), item("wikiSettings", t("file.wikiSettings")), item("unpublishWiki", t("file.unpublishWiki"), b));
  } else {
    file.push(item("publishWiki", t("file.publishWiki")));
  }
  file.push(
    sep,
    item("importFiles", t("imp.menu")),
    item("exportProject", t("file.exportProject"), b),
    item("importProject", t("file.importProject"), b),
    {
      kind: "sub",
      text: t("file.export"),
      items: [
        item("exportConditions", t("file.exportConditionJson")),
        sep,
        item("exportTables", t("file.exportTables")),
        item("exportDocuments", t("file.exportDocuments")),
        sep,
        item("exportAssets", t("file.exportAssets")),
      ],
    },
    sep,
    item("conditions", t("file.conditions")),
    item("engineFiles", t("file.engineFiles")),
    item("aiConnect", t("ai.menu")),
    {
      kind: "sub",
      text: t("lang.label"),
      items: s.langs.map((l) => ({ kind: "check", id: "lang:" + l.code, text: l.native, checked: l.code === s.lang })),
    },
  );
  if (s.canDelete) file.push(sep, item("deleteProject", t("file.deleteProject")));
  file.push(sep, native("CloseWindow"));

  const view: NativeMenuNode[] = s.split
    ? [item("closeBeside", t("beside.closeBeside")), item("swapPanes", t("beside.swap"))]
    : [item("openBeside", t("beside.openMenu"))];
  view.push(
    sep,
    { kind: "check", id: "sidebarRail", text: `${t("view.sidebarStyle")}: ${t("view.sidebarRail")}`, checked: s.isRail },
  );
  if (!s.isRail) {
    view.push(
      { kind: "check", id: "toggleAssets", text: t("view.showAssets"), checked: s.showAssets },
      { kind: "check", id: "toggleConditions", text: t("view.showConditions"), checked: s.showConditions },
    );
  }
  view.push(item("cycleTheme", `${t("view.theme")}: ${s.themeLabel}`), sep, native("Fullscreen"));

  const tools: NativeMenuNode[] = [
    item("openTimeline", t("tools.openTimeline")),
    item("openWorldMap", t("tools.openWorldMap")),
  ];

  const help: NativeMenuNode[] = [
    item("helpCenter", t("help.center")),
    item("helpEngines", t("help.engineSetup")),
    item("helpGuide", t("file.guide")),
    item("helpShortcuts", t("help.shortcuts")),
    sep,
    item("helpContact", t("help.contact")),
    item("helpWebsite", t("help.website")),
  ];

  return [
    app,
    { kind: "sub", text: t("menu.file"), items: file },
    edit,
    { kind: "sub", text: t("menu.view"), items: view },
    { kind: "sub", text: t("menu.tools"), items: tools },
    windowMenu,
    { kind: "sub", text: t("help.menu"), items: help },
  ];
}

/** Stable key: the menu is only rebuilt when this changes. */
export const nativeMenuKey = (spec: NativeMenuNode[]) => JSON.stringify(spec);

type MenuHandle = { close: () => Promise<void> };
let current: MenuHandle | null = null;

/** Builds the spec as a Tauri menu and sets it as the app menu (macOS desktop only). */
export async function applyNativeMenu(spec: NativeMenuNode[], run: (id: string) => void): Promise<void> {
  const { Menu } = await import("@tauri-apps/api/menu");
  const action = (id: string) => run(id);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const toOpts = (n: NativeMenuNode): any => {
    switch (n.kind) {
      case "item": return { id: n.id, text: n.text, enabled: n.enabled ?? true, action };
      case "check": return { id: n.id, text: n.text, checked: n.checked, enabled: n.enabled ?? true, action };
      case "sep": return { item: "Separator" };
      case "native": return { item: n.item === "About" ? { About: null } : n.item };
      case "sub": return { text: n.text, enabled: n.enabled ?? true, items: n.items.map(toOpts) };
    }
  };
  const menu = await Menu.new({ items: spec.map(toOpts) });
  await menu.setAsAppMenu();
  const prev = current;
  current = menu;
  if (prev) prev.close().catch(() => { /* already gone */ });
}
