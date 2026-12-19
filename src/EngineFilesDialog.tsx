import React from "react";
import { useLang } from "./i18n";
import type { Project, EngineFormats, EngineDataFormat, EngineDialogueFormat, EngineDocumentFormat, EngineChoice } from "./types";
import {
  resolveFormats, suggestedFormats, buildEngineFiles, conditionSlugs,
  DATA_FORMATS, DIALOGUE_FORMATS, FORMAT_FOLDER,
} from "./engineFormats";
import { colVaultSegments, docVaultSegments } from "./platform/slugify";
import { RM_DB_FILES, suggestRmFile, type RmDbFile, type RmDatabaseMap } from "./rmDatabase";
import { helpArticleForEngine, helpArticleForFormat } from "./help/helpContent";

// File → Engine files… : which engine files the project writes (desktop: into the
// vault on every save; web: into the Engine files ZIP). Picking an engine ticks the
// formats that suit it; every row can still be changed. The panel on the end side
// previews the folders that will appear. Styles: `ef-*` at the end of src/index.css.

export interface DetectedEngine { engine: "godot" | "unity" | "rpgmaker"; rel: string }

type Fmt = EngineDataFormat | EngineDialogueFormat | EngineDocumentFormat;

const ENGINES: { id: EngineChoice; badge: string; color: string; label?: string }[] = [
  { id: "godot", badge: "G", color: "#478cbf", label: "Godot" },
  { id: "unity", badge: "U", color: "#2b2b2b", label: "Unity" },
  { id: "unreal", badge: "UE", color: "#1b1f3a", label: "Unreal" },
  { id: "gamemaker", badge: "GM", color: "#0b8a3e", label: "GameMaker" },
  { id: "rpgmaker", badge: "RM", color: "#c2410c", label: "RPG Maker" },
  { id: "other", badge: "…", color: "#6b7280" },
];

const EXT: Record<Fmt, string> = {
  json: ".json", csv: ".csv", godot: ".tres", unity: ".asset", rpgmaker: ".json + .js",
  ink: ".ink", yarn: ".yarn", md: ".md",
};
const DEFAULTS: Fmt[] = ["json", "md"];
const PARTIAL: Fmt[] = ["ink", "yarn"]; // can't hold record links
const HOW: Partial<Record<Fmt, string>> = {
  godot: "ef.howGodot", unity: "ef.howUnity", rpgmaker: "ef.howRpgmaker", ink: "ef.howInk", yarn: "ef.howYarn", csv: "ef.howCsv",
};

export const EngineFilesDialog: React.FC<{
  project: Project;
  isDesktop: boolean;
  rootName: string; // the vault folder's name (desktop) or the ZIP's name (web)
  detected: DetectedEngine | null;
  onSave: (f: EngineFormats) => void;
  onDownload?: (f: EngineFormats) => void; // web: build the ZIP with these formats
  onClose: () => void;
  // Desktop, RPG Maker database: the project it syncs with, choosing / forgetting a folder,
  // and bringing in the entries the game already has.
  rmProject?: { dir: string; linked: boolean } | null;
  onPickRm?: () => void;
  onUnlinkRm?: () => void;
  countUnclaimed?: (map: RmDatabaseMap) => Promise<Record<string, number>>;
  onImportRm?: (f: EngineFormats) => void;
  // Opens the Help center at a setup guide (an article id from src/help/helpContent.ts).
  onHelp?: (articleId: string) => void;
}> = ({ project, isDesktop, rootName, detected, onSave, onDownload, onClose, rmProject, onPickRm, onUnlinkRm, countUnclaimed, onImportRm, onHelp }) => {
  const { t } = useLang();
  const saved = resolveFormats(project.engineFormats);
  const [data, setData] = React.useState<EngineDataFormat[]>(saved.data);
  const [dialogue, setDialogue] = React.useState<EngineDialogueFormat[]>(saved.dialogue);
  const [documents, setDocuments] = React.useState<EngineDocumentFormat[]>(saved.documents);
  const [engine, setEngine] = React.useState<EngineChoice | undefined>(project.engineFormats?.engine ?? detected?.engine);
  const [rmMap, setRmMap] = React.useState<RmDatabaseMap>(project.engineFormats?.rmDatabase ?? {});
  // RPG Maker database: a guess per table from its name (Characters -> Actors, Items -> Items…),
  // each file used once. Only offered; nothing is written until Save.
  const suggestRm = () => setRmMap((cur) => {
    if (Object.keys(cur).length) return cur;
    const out: RmDatabaseMap = {};
    const used = new Set<string>();
    for (const c of project.collections) {
      const f = suggestRmFile(c.name);
      if (f && !used.has(f)) { out[c.id] = f; used.add(f); }
    }
    return out;
  });

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rmClean: RmDatabaseMap = Object.fromEntries(Object.entries(rmMap).filter(([cid]) => project.collections.some((c) => c.id === cid)));
  // Entries the game already has in the chosen files that RPGST doesn't sync yet.
  const [unclaimed, setUnclaimed] = React.useState<Record<string, number>>({});
  const rmKey = JSON.stringify(rmClean);
  React.useEffect(() => {
    if (!countUnclaimed || !rmProject || rmKey === "{}") { setUnclaimed({}); return; }
    let live = true;
    void countUnclaimed(JSON.parse(rmKey)).then((r) => { if (live) setUnclaimed(r); }).catch(() => {});
    return () => { live = false; };
  }, [rmKey, rmProject, countUnclaimed]);
  const draft: EngineFormats = { data, dialogue, documents, ...(engine ? { engine } : {}), ...(Object.keys(rmClean).length ? { rmDatabase: rmClean } : {}) };
  const changed = JSON.stringify(resolveFormats(draft)) !== JSON.stringify(saved) || engine !== project.engineFormats?.engine
    || JSON.stringify(rmClean) !== JSON.stringify(project.engineFormats?.rmDatabase ?? {});

  const pickEngine = (id: EngineChoice) => {
    if (engine === id) { setEngine(undefined); return; }
    setEngine(id);
    if (id === "rpgmaker") suggestRm();
    const s = suggestedFormats(id);
    setData((d) => DATA_FORMATS.filter((f) => d.includes(f) || s.data.includes(f)));
    setDialogue((d) => DIALOGUE_FORMATS.filter((f) => d.includes(f) || s.dialogue.includes(f)));
  };

  // A game project found around the vault, on a project that never chose formats: pick
  // that engine and tick what suits it, so one click on Save sets it up.
  const suggestedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!detected || project.engineFormats || suggestedFor.current === detected.engine) return;
    suggestedFor.current = detected.engine;
    setEngine(detected.engine);
    if (detected.engine === "rpgmaker") suggestRm();
    const s = suggestedFormats(detected.engine);
    setData((d) => DATA_FORMATS.filter((f) => d.includes(f) || s.data.includes(f)));
  }, [detected, project.engineFormats]);

  const toggle = <T extends Fmt>(list: T[], set: (v: T[]) => void, all: T[], f: T) =>
    set(list.includes(f) ? list.filter((x) => x !== f) : all.filter((x) => list.includes(x) || x === f));

  // ── Preview of the folder ──
  const preview = React.useMemo(() => {
    const files = buildEngineFiles({ ...project, engineFormats: draft }, { inGodot: detected?.engine === "godot" });
    const byFolder = new Map<string, string[]>();
    for (const f of files) {
      const [folder, ...rest] = f.path.split("/");
      if (/\.(import|meta)$/.test(f.path)) continue;
      if (!byFolder.has(folder)) byFolder.set(folder, []);
      byFolder.get(folder)!.push(rest.join("/"));
    }
    return byFolder;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, data.join(), dialogue.join(), detected?.engine]);

  const firstTable = project.collections[0] ? colVaultSegments(project.collections[0].folderPath, project.collections[0].name).join("/") + ".json" : null;
  const firstCond = conditionSlugs(project)[0]?.slug;
  const firstDoc = project.documents[0] ? docVaultSegments(project.documents[0].folderPath, project.documents[0].title).join("/") + ".md" : null;

  type TreeLine = { depth: number; text: string; folder?: boolean; state?: "new" | "gone" | "dim" };
  const tree: TreeLine[] = [];
  const base = (name: string, on: boolean, was: boolean, sample: string | null, count: number) => {
    const state = on ? (was ? "dim" : "new") : "gone";
    if (!on && !was) return;
    tree.push({ depth: 1, text: name + "/", folder: true, state: state === "dim" ? undefined : state });
    if (sample) tree.push({ depth: 2, text: sample, state });
    if (count > 1) tree.push({ depth: 2, text: t("ef.more").replace("{n}", String(count - 1)), state: "dim" });
  };
  base("tables", data.includes("json"), saved.data.includes("json"), firstTable, project.collections.length);
  base("conditions", data.includes("json"), saved.data.includes("json"), firstCond ? firstCond + ".json" : null, project.datasets?.length ?? 0);
  base("documents", documents.includes("md"), saved.documents.includes("md"), firstDoc, project.documents.length);
  if (isDesktop) tree.push({ depth: 1, text: "assets/ …", folder: true, state: "dim" });
  const savedExtra = new Set<string>([...saved.data, ...saved.dialogue]);
  for (const f of [...DATA_FORMATS, ...DIALOGUE_FORMATS]) {
    const folder = FORMAT_FOLDER[f];
    if (!folder) continue;
    const on = (data as string[]).includes(f) || (dialogue as string[]).includes(f);
    const was = savedExtra.has(f);
    if (!on && !was) continue;
    const state = on ? (was ? undefined : "new") : "gone";
    tree.push({ depth: 1, text: folder + "/", folder: true, state });
    const items = on ? preview.get(folder) ?? [] : [];
    const top = items.filter((p) => !p.includes("/"));
    const nested = items.filter((p) => p.includes("/"));
    const show = [...top, ...nested].slice(0, 3);
    for (const p of show) tree.push({ depth: 2, text: p, state: state ?? "dim" });
    if (items.length > show.length) tree.push({ depth: 2, text: t("ef.more").replace("{n}", String(items.length - show.length)), state: "dim" });
  }
  const nothing = !data.length && !dialogue.length && !documents.length;
  const showRm = engine === "rpgmaker" || detected?.engine === "rpgmaker" || !!rmProject || data.includes("rpgmaker") || Object.keys(rmMap).length > 0;
  const unclaimedTotal = Object.entries(unclaimed).filter(([cid]) => cid in rmClean).reduce((n, [, v]) => n + v, 0);

  const hint: React.ReactNode = detected
    ? detected.engine === "godot"
      ? t("ef.foundGodot").split("{path}").map((part, i) => (
          <React.Fragment key={i}>{i > 0 && <bdi dir="ltr" className="ef-path">{"res://" + (detected.rel ? detected.rel + "/" : "")}</bdi>}{part}</React.Fragment>
        ))
      : detected.engine === "unity" ? t("ef.foundUnity") : t("ef.foundRpgmaker")
    : null;

  const row = <T extends Fmt>(f: T, list: T[], set: (v: T[]) => void, all: T[]) => {
    const on = list.includes(f);
    const how = HOW[f];
    return (
      <label key={f} className={"ef-row" + (on ? " is-on" : "")} data-testid={"ef-" + f}>
        <input type="checkbox" checked={on} onChange={() => toggle(list, set, all, f)} />
        <span className="ef-box" aria-hidden>
          <svg viewBox="0 0 16 16" width="12" height="12"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <span className="ef-text">
          <span className="ef-name">
            {t("ef." + f)} <bdi className="ef-ext" dir="ltr">{EXT[f]}</bdi>
            {DEFAULTS.includes(f) && <span className="ef-def">{t("ef.default")}</span>}
          </span>
          <span className="ef-desc">{t("ef." + f + "D")}</span>
          {on && how && (
            <span className="ef-how">
              {t(how)}
              {f === "godot" && <> <code dir="ltr">load("…/godot/tables/characters.tres").get_record("ARIA")</code></>}
              {onHelp && (
                <> <button type="button" className="ef-guide" data-testid={"ef-guide-" + f}
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); onHelp(helpArticleForFormat(f)); }}>
                  {t("help.setupGuide")} <span className="flip-rtl" aria-hidden>→</span>
                </button></>
              )}
            </span>
          )}
        </span>
        {PARTIAL.includes(f) && <span className="ef-keep" title={t("ef.partialTip")}>◐ {t("ef.partial")}</span>}
      </label>
    );
  };

  return (
    <div className="so-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ef" role="dialog" aria-modal="true" aria-labelledby="ef-title" data-testid="engine-files">
        <div className="ef-main">
          <button type="button" className="so-close" onClick={onClose} aria-label={t("common.close")}>✕</button>
          <h3 id="ef-title">{t("ef.title")}</h3>
          <p className="ef-sub">
            {isDesktop ? t("ef.sub") : t("ef.subWeb")}
            {onHelp && (
              <> <button type="button" className="ef-guide" data-testid="ef-guide"
                onClick={() => onHelp(helpArticleForEngine(engine))}>
                {t("help.setupGuide")} <span className="flip-rtl" aria-hidden>→</span>
              </button></>
            )}
          </p>

          <div className="ef-label" id="ef-engine">{t("ef.engine")}</div>
          <div className="ef-eng" role="group" aria-labelledby="ef-engine">
            {ENGINES.map((e) => (
              <button key={e.id} type="button" aria-pressed={engine === e.id} className={engine === e.id ? "is-on" : ""} onClick={() => pickEngine(e.id)} data-testid={"ef-engine-" + e.id}>
                <i style={{ background: e.color }} aria-hidden>{e.badge}</i>{e.label ?? t("ef.other")}
              </button>
            ))}
          </div>
          {hint && <p className="ef-hint"><b aria-hidden>✓</b> <span>{hint}</span></p>}
          {detected?.engine === "godot" && data.includes("unity") && <p className="ef-hint is-warn">{t("ef.unityInGodot")}</p>}

          <section className="ef-sec" aria-labelledby="ef-s1">
            <h4 id="ef-s1">{t("ef.secData")} <span>· {t("ef.secDataSub")}</span></h4>
            <div className="ef-rows">{DATA_FORMATS.map((f) => row(f, data, setData, DATA_FORMATS))}</div>
          </section>
          {showRm && (
            <section className="ef-sec" aria-labelledby="ef-s4" data-testid="ef-rmdb">
              <h4 id="ef-s4">{t("rm.dbTitle")} <span>· {t("rm.dbSub")}</span></h4>
              <div className="ef-rm">
                {project.collections.map((c) => {
                  const cur = rmMap[c.id] ?? "";
                  const taken = new Set(Object.entries(rmMap).filter(([k]) => k !== c.id).map(([, f]) => f));
                  return (
                    <label key={c.id} className="ef-rm-row">
                      <span className="ef-rm-name">{c.name}</span>
                      <span className="ef-rm-arrow flip-rtl" aria-hidden>→</span>
                      <select
                        value={cur}
                        data-testid={"ef-rm-" + c.name}
                        aria-label={t("rm.dbFor").replace("{table}", c.name)}
                        onChange={(e) => {
                          const v = e.target.value as RmDbFile | "";
                          setRmMap((m) => { const n = { ...m }; if (v) n[c.id] = v; else delete n[c.id]; return n; });
                        }}
                      >
                        <option value="">{t("rm.dbNone")}</option>
                        {RM_DB_FILES.map((f) => <option key={f} value={f} disabled={taken.has(f)}>{f}.json</option>)}
                      </select>
                    </label>
                  );
                })}
              </div>
              <p className="ef-how ef-rm-how">{t("rm.dbHow")}</p>
              {!isDesktop ? (
                <p className="ef-hint is-warn">{t("rm.dbDesktop")}</p>
              ) : rmProject ? (
                <>
                  <div className="ef-rm-where" data-testid="ef-rm-where">
                    <span><b aria-hidden>✓</b> {t("rm.dbSyncing")} <bdi dir="ltr" className="ef-path">{rmProject.dir}</bdi></span>
                    <span className="ef-rm-acts">
                      <button type="button" className="so-btn is-small" onClick={onPickRm}>{t("rm.dbChange")}</button>
                      {rmProject.linked && <button type="button" className="so-btn is-small" onClick={onUnlinkRm}>{t("rm.dbUnlink")}</button>}
                    </span>
                  </div>
                  {!rmProject.linked && <p className="ef-hint is-warn">{t("rm.dbInside")}</p>}
                  {unclaimedTotal > 0 && (
                    <div className="ef-rm-where is-import" data-testid="ef-rm-import">
                      <span>{t("rm.dbUnclaimed").replace("{n}", String(unclaimedTotal))}</span>
                      <button type="button" className="so-btn is-small is-pri" onClick={() => onImportRm?.(draft)}>{t("rm.dbImport")}</button>
                    </div>
                  )}
                </>
              ) : (
                <div className="ef-rm-where is-none">
                  <span>{t("rm.dbChoose")}</span>
                  <button type="button" className="so-btn is-small is-pri" onClick={onPickRm} data-testid="ef-rm-pick">{t("rm.dbPick")}</button>
                </div>
              )}
              {Object.keys(rmClean).length > 0 && <p className="ef-note"><span aria-hidden>ⓘ</span> <span>{t("rm.dbReopen")}</span></p>}
            </section>
          )}
          <section className="ef-sec" aria-labelledby="ef-s2">
            <h4 id="ef-s2">{t("ef.secDialogue")} <span>· {t("ef.secDialogueSub")}</span></h4>
            <div className="ef-rows">{DIALOGUE_FORMATS.map((f) => row(f, dialogue, setDialogue, DIALOGUE_FORMATS))}</div>
          </section>
          <section className="ef-sec" aria-labelledby="ef-s3">
            <h4 id="ef-s3">{t("ef.secDocs")}</h4>
            <div className="ef-rows">{row("md" as EngineDocumentFormat, documents, setDocuments, ["md"])}</div>
          </section>

          {isDesktop && <p className="ef-note"><span aria-hidden>ⓘ</span> <span>{t("ef.note")}</span></p>}

          <div className="ef-foot">
            <small>{isDesktop ? t("ef.footDesktop") : t("ef.footWeb")}</small>
            <div className="ef-btns">
              <button type="button" className="so-btn" onClick={onClose}>{t("common.cancel")}</button>
              {!isDesktop && onDownload && (
                <button type="button" className="so-btn" disabled={nothing} onClick={() => onDownload(draft)} data-testid="ef-download">{t("ef.download")}</button>
              )}
              <button type="button" className="so-btn is-pri" disabled={!changed} onClick={() => onSave(draft)} data-testid="ef-save">{t("common.save")}</button>
            </div>
          </div>
        </div>

        <aside className="ef-side" aria-label={t("ef.files")}>
          <h5>{t("ef.files")}</h5>
          <p>{t("ef.filesSub")}</p>
          <div className="ef-tree" dir="ltr">
            <div className="is-folder">{rootName}/</div>
            {tree.map((l, i) => (
              <div key={i} className={[l.folder ? "is-folder" : "", l.state ? "is-" + l.state : ""].join(" ")} style={{ paddingInlineStart: l.depth * 14 }}>
                {l.text}
                {l.state === "new" && l.folder && <span className="ef-tag">{t("ef.new")}</span>}
                {l.state === "gone" && l.folder && <span className="ef-tag">{t("ef.removed")}</span>}
              </div>
            ))}
          </div>
          {nothing && <p className="ef-empty">{t("ef.none")}</p>}
          {Object.keys(rmClean).length > 0 && (
            <>
              <h5 className="ef-rm-side">{t("rm.dbSide")}</h5>
              <div className="ef-tree" dir="ltr">
                <div className="is-folder">data/</div>
                {Object.entries(rmClean).map(([cid, f]) => (
                  <div key={cid} style={{ paddingInlineStart: 14 }}>{f}.json <span className="ef-rm-from">← {project.collections.find((c) => c.id === cid)?.name}</span></div>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
