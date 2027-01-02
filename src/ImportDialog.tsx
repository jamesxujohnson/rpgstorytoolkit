// File → Import files…: pick or drop files, see what each one becomes, add them.
// What a file is gets decided in importFiles.ts; App.tsx adds the result.
import React, { useMemo, useRef, useState } from "react";
import { useLang } from "./i18n";
import { Modal } from "./Modal";
import { UiIcon } from "./appMenu";
import { ToolbarSelect } from "./TableToolbar";
import { IMPORT_ACCEPT, buildImportedDoc, freeName, matchingTable, newTableSchema, recordFinder, type ImportItem, type RawFile } from "./importFiles";
import { pickedFiles } from "./importDrop";
import { planPaste, type PastePlan } from "./tablePaste";
import { docVaultSegments, colVaultSegments } from "./platform/slugify";
import type { Collection, Id, Project } from "./types";

export type ImportDoc = Extract<ImportItem, { kind: "doc" }>;
export type ImportTable = Extract<ImportItem, { kind: "table" }>;
/** What to add: final names, and for a table the one it goes into (null = a new one). */
export type ImportChoice = { docs: { item: ImportDoc; title: string }[]; tables: { item: ImportTable; name: string; into: Id | null }[] };
// What App needs to apply a choice. Handed over here so App doesn't load it on a first visit.
const IMPORT_TOOLS = { buildImportedDoc, newTableSchema, recordFinder, planTable };
export type ImportTools = typeof IMPORT_TOOLS;

export function planTable(item: ImportTable, name: string, into: Collection | null, makeRowId: (n: number) => string): PastePlan {
  return planPaste({
    grid: item.grid, tableName: into?.name ?? name, schema: into?.schema ?? newTableSchema(), rows: into?.rows ?? [],
    visibleFieldIds: [], visibleRowIds: [], anchor: null, freshRowIds: new Set(), makeRowId,
  });
}

const wordCount = (text: string, lang: string): number => {
  try {
    let n = 0;
    for (const s of new Intl.Segmenter(lang, { granularity: "word" }).segment(text)) if (s.isWordLike) n++;
    return n;
  } catch {
    return text.split(/\s+/).filter(Boolean).length;
  }
};

export const ImportDialog: React.FC<{
  project: Project;
  items: ImportItem[] | null; // null = nothing picked yet
  busy: boolean;
  dragging: boolean;
  docRoom: number; // documents the plan still has room for (Infinity = no limit)
  canPickFolder: boolean;
  onFiles: (files: RawFile[]) => void;
  onLimit: () => void;
  onImport: (choice: ImportChoice, tools: ImportTools) => void;
  onClose: () => void;
}> = ({ project, items, busy, dragging, docRoom, canPickFolder, onFiles, onLimit, onImport, onClose }) => {
  const { t, lang } = useLang();
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [targets, setTargets] = useState<Record<string, string>>({}); // item key → table id, "" = new
  const num = (n: number) => n.toLocaleString(lang);

  const docs = useMemo(() => {
    const taken = new Set(project.documents.map((d) => docVaultSegments(d.folderPath, d.title).join("/")));
    const find = recordFinder(project.collections);
    return (items ?? []).filter((i): i is ImportDoc => i.kind === "doc").map((item, i) => {
      const built = buildImportedDoc(item.source, "x", project.collections, find);
      return { item, title: freeName(item.title, item.folder, taken), words: wordCount(built.content, lang), links: built.links.length, fits: i < docRoom };
    });
  }, [items, project.documents, project.collections, docRoom, lang]);

  const tables = useMemo(() => {
    const taken = new Set(project.collections.map((c) => colVaultSegments(c.folderPath, c.name).join("/")));
    return (items ?? []).filter((i): i is ImportTable => i.kind === "table").map((item) => {
      const wanted = targets[item.key];
      const into = wanted === "" ? null : wanted ? project.collections.find((c) => c.id === wanted) ?? null : matchingTable(item.name, project.collections);
      const name = into ? into.name : freeName(item.name, item.folder, taken);
      return { item, into, name, plan: planTable(item, name, into, (n) => `preview_${n}`) };
    });
  }, [items, project.collections, targets]);
  const skipped = (items ?? []).filter((i): i is Extract<ImportItem, { kind: "skip" }> => i.kind === "skip");

  const isOn = (key: string, fits = true) => ticks[key] ?? fits;
  const docsOn = docs.filter((d) => isOn(d.item.key, d.fits));
  const tablesOn = tables.filter((x) => isOn(x.item.key));
  const count = docsOn.length + tablesOn.length;
  const overLimit = docs.length > docRoom;

  const take = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = pickedFiles(e.target.files ?? []);
    e.target.value = "";
    if (files.length) { setTicks({}); setTargets({}); onFiles(files); }
  };
  const where = (folder: string[]) => folder.join(" › ");
  const reason = (r: string) => t(`imp.skip.${r}`);

  const check = (key: string, on: boolean, name: string, onToggle: () => void) => (
    <input type="checkbox" className="imp-check" checked={on} onChange={onToggle} aria-label={name} data-testid={`imp-check-${key}`} />
  );

  const pickButtons = (primary: boolean) => (
    <div className="imp-pick">
      <button type="button" className={primary ? "sp-btn is-primary" : "sp-btn"} onClick={() => filesRef.current?.click()} data-testid="imp-choose">{t(primary ? "imp.choose" : "imp.chooseOther")}</button>
      {canPickFolder && primary && <button type="button" className="sp-btn" onClick={() => folderRef.current?.click()}>{t("imp.chooseFolder")}</button>}
    </div>
  );

  return (
    <Modal
      title={t("imp.title")}
      width={720}
      onClose={onClose}
      footer={items && (docs.length > 0 || tables.length > 0) ? (
        <div className="imp-foot">
          {pickButtons(false)}
          <button type="button" className="sp-btn is-primary" disabled={!count || busy} data-testid="imp-go"
            onClick={() => onImport({ docs: docsOn.map(({ item, title }) => ({ item, title })), tables: tablesOn.map(({ item, name, into }) => ({ item, name, into: into?.id ?? null })) }, IMPORT_TOOLS)}>
            {t("imp.go").replace("{n}", num(count))}
          </button>
        </div>
      ) : undefined}
    >
      <input ref={filesRef} type="file" multiple accept={IMPORT_ACCEPT} hidden onChange={take} data-testid="imp-input" />
      <input ref={(el) => { folderRef.current = el; el?.setAttribute("webkitdirectory", ""); }} type="file" hidden onChange={take} />

      {busy && !items ? (
        <div className="imp-drop is-busy" role="status">{t("imp.reading")}</div>
      ) : !items || (!docs.length && !tables.length) ? (
        <>
          <div className={`imp-drop${dragging ? " is-over" : ""}`} data-testid="imp-drop">
            <UiIcon name="download" size={26} />
            <b>{t("imp.dropTitle")}</b>
            <span>{t("imp.dropBody")}</span>
            {pickButtons(true)}
          </div>
          {!items && (
            <div className="imp-kinds">
              <div><UiIcon name="file" size={18} /><div><b>{t("imp.docsHead")}</b><p>{t("imp.docsBody")}</p><small dir="ltr">.md .txt .docx</small></div></div>
              <div><UiIcon name="table" size={18} /><div><b>{t("imp.tablesHead")}</b><p>{t("imp.tablesBody")}</p><small dir="ltr">.csv .tsv .xlsx .json</small></div></div>
            </div>
          )}
        </>
      ) : (
        <>
          {overLimit && (
            <div className="imp-limit" data-testid="imp-limit">
              <span>{t("imp.limit").replace("{n}", num(Math.max(0, docRoom))).replace("{total}", num(docs.length))}</span>
              <button type="button" className="sp-btn" onClick={onLimit}>{t("imp.limitMore")}</button>
            </div>
          )}
          {docs.length > 0 && (
            <section className="imp-sec" aria-label={t("nav.documents")}>
              <h3>{t("nav.documents")} <span>{num(docs.length)}</span></h3>
              <div className="imp-list">
                {docs.map((d) => {
                  const on = isOn(d.item.key, d.fits);
                  const notes = [where(d.item.folder), t("imp.words").replace("{n}", num(d.words)), d.links ? t("imp.links").replace("{n}", num(d.links)) : "", d.item.pictures ? t("imp.pictures").replace("{n}", num(d.item.pictures)) : ""].filter(Boolean);
                  return (
                    <label key={d.item.key} className={`imp-row${on ? "" : " is-off"}`}>
                      {check(d.item.key, on, d.title, () => { if (!on && docsOn.length >= docRoom) onLimit(); else setTicks((p) => ({ ...p, [d.item.key]: !on })); })}
                      <UiIcon name="file" size={16} />
                      <span className="imp-main"><b><bdi>{d.title}</bdi></b><small>{notes.map((n, i) => <bdi key={i}>{n}</bdi>)}</small></span>
                    </label>
                  );
                })}
              </div>
            </section>
          )}
          {tables.length > 0 && (
            <section className="imp-sec" aria-label={t("nav.database")}>
              <h3>{t("imp.tables")} <span>{num(tables.length)}</span></h3>
              <div className="imp-list">
                {tables.map(({ item, into, name, plan }) => {
                  const on = isOn(item.key);
                  const cols = into ? plan.newFields.map((f) => f.label) : item.grid[0].filter(Boolean);
                  const counts = [plan.addedRows ? t("tp.added").replace("{n}", num(plan.addedRows)) : "", plan.changedRows ? t("tp.updated").replace("{n}", num(plan.changedRows)) : ""].filter(Boolean);
                  const list = cols.slice(0, 6).join(", ") + (cols.length > 6 ? ` +${num(cols.length - 6)}` : "");
                  return (
                    <div key={item.key} className={`imp-row${on ? "" : " is-off"}`} data-testid="imp-table">
                      <label className="imp-hit">
                        {check(item.key, on, item.name, () => setTicks((p) => ({ ...p, [item.key]: !on })))}
                        <UiIcon name="table" size={16} />
                        <span className="imp-main">
                          <b><bdi>{into ? item.name : name}</bdi></b>
                          <small>
                            {!into && item.folder.length > 0 && <bdi>{where(item.folder)}</bdi>}
                            <bdi>{counts.length ? counts.join(" · ") : t("imp.same")}</bdi>
                            {cols.length > 0 && <bdi>{(into ? t("tp.newColumns").replace(/[.。।]$/, "") : t("imp.columns")).replace("{list}", list)}</bdi>}
                          </small>
                        </span>
                      </label>
                      <ToolbarSelect
                        label={t("imp.goesTo")}
                        value={into?.id ?? ""}
                        options={[{ value: "", label: t("imp.newTable") }, ...project.collections.map((c) => ({ value: c.id, label: t("imp.addTo").replace("{name}", c.name) }))]}
                        onChange={(v) => setTargets((p) => ({ ...p, [item.key]: v }))}
                        testId="imp-target"
                      />
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {skipped.length > 0 && (
        <section className="imp-sec is-skipped" data-testid="imp-skipped">
          <h3>{t("imp.skipped")} <span>{num(skipped.length)}</span></h3>
          <ul>{skipped.slice(0, 30).map((s) => <li key={s.key}><bdi>{s.file}</bdi><span>{reason(s.reason)}</span></li>)}</ul>
          {skipped.length > 30 && <p>{t("imp.moreFiles").replace("{n}", num(skipped.length - 30))}</p>}
        </section>
      )}
    </Modal>
  );
};
