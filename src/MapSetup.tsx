// "New map" screen of the world map: pick a picture (drop, click or paste) or a blank
// background, name it or tie it to a record, and create. Also lists the saved maps.
// Styles: ms-* at the end of index.css; pure helpers in mapStart.ts.
import React, { useEffect, useRef, useState } from "react";
import type { Collection, Id, WorldNameCtx } from "./types";
import { entityLabel } from "./entityLabel";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { MapIcon, PickerPopover, ToolButton } from "./mapUi";
import { BLANK_MAP_STYLES, blankMapFile, blankMapThumb, freeFileName, mapNameFromFile, recordFromItem, recordItems, type BlankMapStyle } from "./mapStart";
import { trackFeature } from "./analytics";

type SavedMap = { id: string; name: string; hasImage: boolean; collectionId?: string; entityId?: string };
type RecordRef = { collectionId: Id; entityId: Id };
type Picture =
  | { kind: "file"; file: File; url: string }
  | { kind: "blank"; style: BlankMapStyle }
  | { kind: "asset"; path: string; name: string };

const isPicture = (f: File) => f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg|avif)$/i.test(f.name);

/** The record a map is named after, with a ✕ to type a name instead. */
export const MapRecordChip: React.FC<{ collections: Collection[]; record: RecordRef; disabled?: boolean; onRemove: () => void }> = ({ collections, record, disabled, onRemove }) => {
  const { t } = useLang();
  const col = collections.find((c) => c.id === record.collectionId);
  const row = col?.rows.find((r) => r.id === record.entityId);
  const label = (row && entityLabel(row)) || record.entityId;
  return (
    <span className="ms-rec" data-testid="map-record">
      <span className="wm-avatar" style={col?.color ? { background: col.color } : undefined}>{(label.trim()[0] ?? "?").toUpperCase()}</span>
      <span className="ms-ell" dir="auto">{label}</span>
      <span className="ms-rec-t" dir="auto">{col?.name}</span>
      <button type="button" className="sp-x" onClick={onRemove} disabled={disabled} aria-label={t("mapnew.typeName")} title={t("mapnew.typeName")}><UiIcon name="x" size={14} /></button>
    </span>
  );
};

const MapSetup: React.FC<{
  collections: Collection[];
  savedMaps: SavedMap[];
  /** Record already chosen for this map (its picture is still missing). */
  initialRecord?: RecordRef | null;
  initialName?: string;
  recordImages: (collectionId: Id, entityId: Id) => { path: string; name: string }[];
  onUpload: (file: File, ctx: WorldNameCtx) => Promise<void>;
  /** Ties the open map to a record, or opens that record's own map when it has one. */
  onSelectRecord: (collectionId: Id, entityId: Id, name: string) => void;
  onPickImagePath: (path: string) => void;
  onLoadMap: (id: string) => void;
  onClose: () => void;
}> = ({ collections, savedMaps, initialRecord, initialName = "", recordImages, onUpload, onSelectRecord, onPickImagePath, onLoadMap, onClose }) => {
  const { t } = useLang();
  const [picture, setPicture] = useState<Picture | null>(null);
  const [name, setName] = useState(initialRecord ? "" : initialName);
  const [record, setRecord] = useState<RecordRef | null>(initialRecord ?? null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [notPicture, setNotPicture] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const autoName = useRef(""); // the name we filled in from a file, replaced by the next file

  const [thumbs] = useState(() => Object.fromEntries(BLANK_MAP_STYLES.map((s) => [s, blankMapThumb(s)])) as Record<BlankMapStyle, string>);

  const fileUrl = picture?.kind === "file" ? picture.url : null;
  useEffect(() => () => { if (fileUrl) URL.revokeObjectURL(fileUrl); }, [fileUrl]);

  const row = record ? collections.find((c) => c.id === record.collectionId)?.rows.find((r) => r.id === record.entityId) : undefined;
  const images = row && record ? recordImages(record.collectionId, record.entityId) : [];
  const saved = savedMaps.filter((m) => m.hasImage);
  const ready = !!picture && !busy && (row ? true : !!name.trim());

  const mapOf = (collectionId: Id, entityId: Id) => saved.find((m) => m.collectionId === collectionId && m.entityId === entityId);

  const takeFile = (file: File | null | undefined) => {
    if (!file || busy) return;
    if (!isPicture(file)) { setNotPicture(true); return; }
    setNotPicture(false);
    setPicture({ kind: "file", file, url: URL.createObjectURL(file) });
    const guess = mapNameFromFile(file.name);
    if (!name.trim() || name === autoName.current) { autoName.current = guess; setName(guess); }
    window.setTimeout(() => nameRef.current?.focus(), 0);
  };
  const takeBlank = (style: BlankMapStyle) => {
    if (busy) return;
    setNotPicture(false);
    setPicture({ kind: "blank", style });
    if (name && name === autoName.current) { autoName.current = ""; setName(""); }
    window.setTimeout(() => nameRef.current?.focus(), 0);
  };

  // Paste a picture from the clipboard (a screenshot, or copied from a drawing app).
  const takeRef = useRef(takeFile);
  useEffect(() => { takeRef.current = takeFile; });
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const el = e.target as HTMLElement | null;
      // Something else has the cursor (the page beside the map): leave its paste alone.
      if (el && el !== document.body && !rootRef.current?.contains(el)) return;
      const f = Array.from(e.clipboardData?.files ?? []).find(isPicture);
      if (!f) return;
      e.preventDefault();
      takeRef.current(f);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, []);

  const create = async () => {
    if (!ready || !picture) return;
    const ctx: WorldNameCtx = row && record
      ? { mode: "entity", collectionId: record.collectionId, entityId: record.entityId }
      : { mode: "text", name: name.trim() };
    if (picture.kind === "asset") {
      onPickImagePath(picture.path);
      return;
    }
    setBusy(true);
    try {
      const file = picture.kind === "file"
        ? picture.file
        : await blankMapFile(picture.style, freeFileName(`blank_map_${picture.style}.jpg`, images.map((i) => i.name)));
      if (picture.kind === "blank") trackFeature("map_blank", { style: picture.style });
      if (file) await onUpload(file, ctx);
    } finally {
      setBusy(false);
    }
  };

  const pickRecord = (id: string, label: string) => {
    setPicking(false);
    const next = recordFromItem(id);
    onSelectRecord(next.collectionId, next.entityId, label);
    setRecord(next);
    if (picture?.kind === "asset") setPicture(null);
  };
  const dropRecord = () => {
    setRecord(null);
    if (picture?.kind === "asset") setPicture(null);
    window.setTimeout(() => nameRef.current?.focus(), 0);
  };

  const shownUrl = picture?.kind === "file" ? picture.url : picture?.kind === "blank" ? thumbs[picture.style] : null;

  return (
    <div className="ms" ref={rootRef} data-testid="map-setup">
      <div className="wm-bar">
        <span className="ms-bar-title"><UiIcon name="map" size={16} />{t("term.worldMap")}</span>
        <div style={{ flex: 1 }} />
        <ToolButton icon="close" label={t("common.close")} onClick={onClose} tipAlign="end" />
      </div>
      <div className="ms-scroll">
        <form className="ms-col" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <div>
            <h2 className="ms-h">{t("mapnew.title")}</h2>
            <p className="ms-sub">{t("mapnew.sub")}</p>
          </div>

          <input ref={fileRef} type="file" accept="image/*" hidden disabled={busy} data-testid="map-setup-file"
            onChange={(e) => { const f = e.target.files?.[0]; e.currentTarget.value = ""; takeFile(f); }} />
          <button
            type="button"
            className={`ms-drop${over ? " is-over" : ""}${picture ? " has-pic" : ""}`}
            data-testid="map-setup-drop"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); takeFile(e.dataTransfer.files?.[0]); }}
          >
            {shownUrl && <img src={shownUrl} alt="" draggable={false} />}
            {picture?.kind === "asset" && <span className="ms-asset"><UiIcon name="image" size={26} /><span dir="auto">{picture.name}</span></span>}
            {picture ? (
              <span className="ms-change"><UiIcon name="image" size={14} />{t("mapnew.change")}</span>
            ) : (
              <>
                <span className="ms-drop-ic"><UiIcon name="image" size={22} /></span>
                <span className="ms-drop-t">{t("mapnew.drop")}</span>
                <span className="ms-drop-s">{t("mapnew.dropSub")}</span>
              </>
            )}
          </button>
          {notPicture && <p className="ms-err" role="alert">{t("mapnew.notPicture")}</p>}

          {images.length > 0 && (
            <div role="group" aria-label={t("mapnew.recordPics")}>
              <div className="ms-label">{t("mapnew.recordPics")}</div>
              <div className="ms-chips">
                {images.map((a) => (
                  <button key={a.path} type="button" disabled={busy}
                    className={`wm-chip${picture?.kind === "asset" && picture.path === a.path ? " is-active" : ""}`}
                    aria-pressed={picture?.kind === "asset" && picture.path === a.path}
                    onClick={() => { setNotPicture(false); setPicture({ kind: "asset", path: a.path, name: a.name }); }}>
                    <UiIcon name="image" size={13} /><span className="ms-ell" dir="auto">{a.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div role="group" aria-label={t("mapnew.blank")}>
            <div className="ms-label">{t("mapnew.blank")}</div>
            <div className="ms-blanks">
              {BLANK_MAP_STYLES.map((s) => {
                const on = picture?.kind === "blank" && picture.style === s;
                return (
                  <button key={s} type="button" className={`ms-blank${on ? " is-on" : ""}`} aria-pressed={on} disabled={busy}
                    data-testid={`map-blank-${s}`} onClick={() => takeBlank(s)}>
                    <img src={thumbs[s]} alt="" draggable={false} />
                    <span>{t(`mapnew.${s}`)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="ms-label" id="ms-name-label">{t("mapnew.name")}</div>
            <div className="ms-name">
              {row ? (
                <MapRecordChip collections={collections} record={record!} disabled={busy} onRemove={dropRecord} />
              ) : (
                <input ref={nameRef} className="ms-input" value={name} dir="auto" disabled={busy} maxLength={120}
                  aria-labelledby="ms-name-label" placeholder={t("mapnew.namePh")} onChange={(e) => setName(e.target.value)} />
              )}
              <span className="ms-pick">
                <button type="button" className="mdl-btn" onClick={() => setPicking(true)} disabled={busy} aria-haspopup="dialog" aria-expanded={picking}>{row ? t("mapnew.otherRecord") : t("mapnew.useRecord")}</button>
                {picking && (
                  <PickerPopover
                    title={t("mapnew.pickTitle")} icon="database" placeholder={t("wmap.searchRecords")}
                    items={recordItems(collections, (c, e) => (mapOf(c, e) ? t("mapnew.hasMap") : undefined))}
                    filters={collections.filter((c) => c.rows.length > 0).map((c) => ({ id: c.id, label: c.name, color: c.color }))}
                    allLabel={t("wmap.allTables")} emptyText={t("mapnew.noRecords")} noMatchText={t("wmap.noMatches")}
                    footer={t("wmap.pickerFooter")} onPick={(it) => pickRecord(it.id, it.label)} onClose={() => setPicking(false)}
                  />
                )}
              </span>
            </div>
            {!row && <p className="ms-hint">{t("wmap.createsRecord")}</p>}
          </div>

          <div className="ms-foot">
            <button type="submit" className="cv-primary ms-create" disabled={!ready} data-testid="map-setup-create">
              {busy ? t("common.uploading") : t("mapnew.create")}
            </button>
          </div>
        </form>

        {saved.length > 0 && (
          <div className="ms-col ms-saved">
            <div className="ms-label">{t("mapnew.yours")}</div>
            {saved.map((m) => (
              <button key={m.id} type="button" className="wm-option" disabled={busy} onClick={() => onLoadMap(m.id)}>
                <span className="wm-avatar"><MapIcon name="fit" size={14} /></span>
                <span className="wm-option-text"><span className="wm-option-label" dir="auto">{m.name || t("wmap.unnamedWorld")}</span></span>
                <UiIcon name="chevronRight" size={14} className="flip-rtl" style={{ opacity: 0.6 }} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MapSetup;
