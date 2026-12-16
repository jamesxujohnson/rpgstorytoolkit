// Asset browser: every record's files in one table, grouped by record, with a text filter,
// type chips (images / sprites / audio / other) and a grid or list layout. Shown in place of
// the table rows when the table header's "Assets" view is on (or a table is clicked under
// Assets in the sidebar). Files are dropped straight onto a record's group.
import React, { useCallback, useMemo, useState } from "react";
import type { AssetFile, Collection, CollectionRow } from "./types";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { AssetGallery, AssetKindProbe, AssetThumb, type AssetKind, type AssetUrlFn } from "./AssetViewer";
import { buildAssetItems, type AssetItem } from "./sprite";
import { assetMatchesQuery, type AssetKindFilter } from "./assetBrowserLogic";

const LAYOUT_KEY = "rpgst_asset_layout";
const SIDECAR = /\.json$/i;

export interface AssetBrowserProps {
  collection: Collection;
  getUrl: AssetUrlFn;
  getRowLabel: (row: CollectionRow) => string;
  uploading?: number;
  onUpload: (rowId: string, files: FileList | File[] | null) => void;
  onPickUpload: () => void;
  onOpen: (rowId: string, key: string) => void;
  onOpenRecord: (rowId: string) => void;
  onSetIcon: (rowId: string, assetId: string) => void;
  onRename: (rowId: string, assetId: string, base: string) => void;
  onDelete: (rowId: string, assetId: string) => void;
}

export const AssetBrowser: React.FC<AssetBrowserProps> = ({
  collection, getUrl, getRowLabel, uploading = 0, onUpload, onPickUpload, onOpen, onOpenRecord, onSetIcon, onRename, onDelete,
}) => {
  const { t } = useLang();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<AssetKindFilter>("all");
  const [layout, setLayoutState] = useState<"grid" | "list">(() => {
    try { return localStorage.getItem(LAYOUT_KEY) === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const setLayout = (v: "grid" | "list") => {
    setLayoutState(v);
    try { localStorage.setItem(LAYOUT_KEY, v); } catch { /* private mode */ }
  };
  const [kinds, setKinds] = useState<Record<string, AssetKind>>({});
  const onKind = useCallback((key: string, k: AssetKind) => {
    setKinds((prev) => (prev[key] === k ? prev : { ...prev, [key]: k }));
  }, []);
  const [dropRow, setDropRow] = useState<string | null>(null);

  // Item keys are only unique within a record, so the kind map is keyed rowId + item key.
  const groups = useMemo(() => collection.rows.map((row) => {
    const assets: AssetFile[] = row.assets ?? [];
    return { row, assets, items: buildAssetItems(assets), sidecars: assets.filter((a) => SIDECAR.test(a.name)) };
  }), [collection.rows]);

  const kindOf = (rowId: string, it: AssetItem): AssetKind | undefined => kinds[rowId + "|" + it.key];
  const matches = (rowId: string, label: string, it: AssetItem, k: AssetKindFilter) => {
    if (!assetMatchesQuery(it, label, query)) return false;
    if (k === "all") return true;
    return kindOf(rowId, it) === k;
  };

  const counts: Record<AssetKindFilter, number> = { all: 0, image: 0, sprite: 0, model: 0, audio: 0, other: 0 };
  for (const g of groups) {
    const label = getRowLabel(g.row) + " " + String(g.row.values["id"] ?? "");
    for (const it of g.items) {
      if (!assetMatchesQuery(it, label, query)) continue;
      counts.all++;
      const k = kindOf(g.row.id, it);
      if (k) counts[k]++;
    }
  }
  const filtering = query.trim() !== "" || kind !== "all";
  const withFiles = groups.filter((g) => g.items.length > 0);
  const empty = groups.filter((g) => g.items.length === 0);
  const chips: { k: AssetKindFilter; label: string; icon?: React.ComponentProps<typeof UiIcon>["name"] }[] = [
    { k: "all", label: t("ab.all") },
    { k: "image", label: t("ab.images"), icon: "image" },
    { k: "sprite", label: t("ab.sprites"), icon: "film" },
    { k: "model", label: t("ab.models"), icon: "cube" },
    { k: "audio", label: t("ab.audio"), icon: "music" },
    { k: "other", label: t("ab.other"), icon: "file" },
  ];
  let shownGroups = 0;

  return (
    <div className="ab" data-testid="asset-browser">
      {/* Probes work out each item's kind (sprite detection reads the pixels). */}
      {groups.map((g) => g.items.map((it) => (
        <AssetKindProbe key={g.row.id + "|" + it.key} item={it} getUrl={getUrl} sidecars={g.sidecars}
          onKind={(key, k) => onKind(g.row.id + "|" + key, k)} />
      )))}
      <div className="ab-bar">
        <div className="ab-search">
          <UiIcon name="search" size={15} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("ab.filter")} aria-label={t("ab.filter")} data-testid="asset-browser-filter" />
          {query && <button type="button" className="av-ib" onClick={() => setQuery("")} aria-label={t("ab.clear")}><UiIcon name="x" size={14} /></button>}
        </div>
        <div className="ab-chips" role="tablist">
          {chips.filter((c) => c.k === "all" || counts[c.k] > 0 || kind === c.k).map((c) => (
            <button key={c.k} type="button" role="tab" aria-selected={kind === c.k} className={"ab-chip" + (kind === c.k ? " is-on" : "")}
              data-testid={"asset-kind-" + c.k} onClick={() => setKind(c.k)}>
              {c.icon && <UiIcon name={c.icon} size={14} />}{c.label}<span className="ab-chip-n">{counts[c.k]}</span>
            </button>
          ))}
        </div>
        <div className="ab-seg" role="group" aria-label={t("ab.layout")}>
          <button type="button" className={layout === "grid" ? "is-on" : ""} onClick={() => setLayout("grid")} title={t("ab.grid")} aria-label={t("ab.grid")} aria-pressed={layout === "grid"} data-testid="asset-layout-grid"><UiIcon name="tiles" size={15} /></button>
          <button type="button" className={layout === "list" ? "is-on" : ""} onClick={() => setLayout("list")} title={t("ab.list")} aria-label={t("ab.list")} aria-pressed={layout === "list"} data-testid="asset-layout-list"><UiIcon name="list" size={15} /></button>
        </div>
        <button type="button" className="ag-btn is-primary" onClick={onPickUpload}><UiIcon name="upload" size={15} />{t("ag.upload")}</button>
      </div>
      {uploading > 0 && <div className="ab-note">{t("asset.uploading")} {uploading}…</div>}

      {withFiles.map((g) => {
        const label = getRowLabel(g.row) + " " + String(g.row.values["id"] ?? "");
        const visible = (it: AssetItem) => matches(g.row.id, label, it, kind);
        if (filtering && !g.items.some(visible)) return null;
        shownGroups++;
        const icon = g.assets.find((a) => a.id === g.row.profileAssetId);
        const shownCount = filtering ? g.items.filter(visible).length : g.items.length;
        return (
          <section key={g.row.id} className="ab-group" data-testid="asset-group" data-row={String(g.row.values["id"] ?? "")}>
            <AssetGallery
              assets={g.assets}
              profileId={g.row.profileAssetId}
              compact
              layout={layout}
              visible={filtering ? visible : undefined}
              hideDrop={filtering}
              header={
                <div className="ab-group-head">
                  <button type="button" className="ab-rec" onClick={() => onOpenRecord(g.row.id)} title={t("ag.openRecord")}>
                    {icon ? <AssetThumb item={{ kind: "file", key: icon.id, asset: icon }} getUrl={getUrl} size={26} radius={6} checker={false} />
                      : <span className="ab-rec-dot" style={{ background: collection.color }} />}
                    <b dir="auto">{getRowLabel(g.row) || String(g.row.values["id"] ?? "")}</b>
                    {getRowLabel(g.row) && getRowLabel(g.row) !== String(g.row.values["id"] ?? "") && <span className="ab-rec-id">{String(g.row.values["id"] ?? "")}</span>}
                  </button>
                  <span className="ag-count">{shownCount}</span>
                </div>
              }
              getUrl={getUrl}
              onUpload={(files) => onUpload(g.row.id, files)}
              onOpen={(key) => onOpen(g.row.id, key)}
              onSetIcon={(id) => onSetIcon(g.row.id, id)}
              onRename={(id, base) => onRename(g.row.id, id, base)}
              onDelete={(id) => onDelete(g.row.id, id)}
            />
          </section>
        );
      })}

      {filtering && shownGroups === 0 && <div className="ab-empty">{t("ab.noMatch")}</div>}

      {!filtering && empty.length > 0 && (
        <section className="ab-group">
          <div className="ab-group-head"><b>{t("ab.noFiles")}</b><span className="ag-count">{empty.length}</span><span className="ab-hint">{t("ab.noFilesTip")}</span></div>
          <div className="ab-empty-recs">
            {empty.map((g) => (
              <button key={g.row.id} type="button" className={"ab-empty-rec" + (dropRow === g.row.id ? " is-drop" : "")}
                data-testid="asset-empty-record"
                onClick={() => onUpload(g.row.id, null)}
                onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDropRow(g.row.id); } }}
                onDragLeave={() => setDropRow((r) => (r === g.row.id ? null : r))}
                onDrop={(e) => { e.preventDefault(); setDropRow(null); if (e.dataTransfer.files?.length) onUpload(g.row.id, e.dataTransfer.files); }}>
                <UiIcon name="upload" size={14} /><span dir="auto">{getRowLabel(g.row) || String(g.row.values["id"] ?? "")}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
