// The wiki cover: a small slot in the publish dialog (the cover as the wiki draws it,
// Change / Remove, Fill / Fit, drag to move) and the picker it opens, which browses
// every asset in the project (search, kind chips, tables and records down the side).
// Animations and sprite sheets show as one item; picking one uses its first frame.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Collection } from "../types";
import { useLang } from "../i18n";
import { UiIcon } from "../appMenu";
import { AssetThumb, coverFrameInfo, type AssetUrlFn } from "../AssetViewer";
import { CoverImage } from "./CoverImage";
import {
  coverCandidates, cropFromRect, filterCovers, findCover, isPixelSized, kindOf, sortCovers,
  type CoverCandidate, type CoverKindFilter,
} from "./coverPickerLogic";
import { normalizeAppearance, type WikiAppearance, type WikiCoverCrop, type WikiCoverFit } from "./appearance";

const PAGE = 60;

export type CoverChoice = { path: string; crop?: WikiCoverCrop; fit: WikiCoverFit };

/** Works out the crop (a sheet's first frame) and a sensible Fill / Fit for a picked item. */
async function choiceFor(c: CoverCandidate, getUrl: AssetUrlFn, currentFit: WikiCoverFit): Promise<CoverChoice> {
  const info = await coverFrameInfo(c.item, getUrl, c.sidecars).catch(() => null);
  if (!info) return { path: c.path, fit: c.kind === "sprite" ? "fit" : currentFit };
  const crop = info.frame ? cropFromRect(info.frame, info.w, info.h) ?? undefined : undefined;
  const fw = info.frame?.w ?? info.w;
  const fh = info.frame?.h ?? info.h;
  const fit: WikiCoverFit = info.sprite || c.kind === "sprite" || isPixelSized(fw, fh) ? "fit" : "fill";
  return { path: c.path, crop, fit };
}

export const CoverPicker: React.FC<{
  collections: Collection[];
  getUrl: AssetUrlFn;
  current?: string;
  currentFit: WikiCoverFit;
  onPick: (choice: CoverChoice) => void;
  onClose: () => void;
}> = ({ collections, getUrl, current, currentFit, onPick, onClose }) => {
  const { t } = useLang();
  const all = useMemo(() => coverCandidates(collections), [collections]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<CoverKindFilter>("all");
  const [scope, setScope] = useState<{ collectionId?: string; rowId?: string }>({});
  const [selected, setSelected] = useState<string | null>(() => findCover(all, current)?.key ?? null);
  const [shown, setShown] = useState(PAGE);
  const [choice, setChoice] = useState<CoverChoice | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  // Closing hands the keyboard back to where it was (or its dialog, when that button is gone).
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    const dialog = from?.closest<HTMLElement>('[role="dialog"]');
    searchRef.current?.focus();
    // Straight away, not on a timer: a quick second Esc has to reach the dialog underneath.
    return () => { (from?.isConnected ? from : dialog)?.focus(); };
  }, []);
  useEffect(() => { setShown(PAGE); gridRef.current?.scrollTo({ top: 0 }); }, [query, kind, scope.collectionId, scope.rowId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // Text + kind apply to everything; the side list narrows to a table or record.
  const textMatched = useMemo(() => filterCovers(all, { query }), [all, query]);
  const scoped = useMemo(() => filterCovers(textMatched, { collectionId: scope.collectionId, rowId: scope.rowId }), [textMatched, scope]);
  const counts = { all: scoped.length, image: scoped.filter((c) => kindOf(c) === "image").length, sprite: scoped.filter((c) => kindOf(c) === "sprite").length };
  const list = useMemo(() => sortCovers(filterCovers(scoped, { kind })), [scoped, kind]);
  const visible = list.slice(0, shown);

  // Load more as the grid scrolls (projects can have hundreds of files).
  useEffect(() => {
    const el = moreRef.current;
    if (!el || shown >= list.length) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setShown((n) => n + PAGE); }, { root: gridRef.current, rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, list.length]);

  // Side list: tables, then records that have files (with counts after the text filter).
  const side = useMemo(() => {
    const out: { id: string; name: string; color?: string; n: number; rows: { id: string; name: string; n: number }[] }[] = [];
    for (const c of collections) {
      const rows: { id: string; name: string; n: number }[] = [];
      for (const r of c.rows) {
        const n = textMatched.filter((x) => x.rowId === r.id).length;
        if (n) rows.push({ id: r.id, name: textMatched.find((x) => x.rowId === r.id)!.recordName, n });
      }
      if (rows.length) out.push({ id: c.id, name: c.name, color: c.color, n: rows.reduce((s, r) => s + r.n, 0), rows });
    }
    return out;
  }, [collections, textMatched]);

  const sel = selected ? all.find((c) => c.key === selected) ?? null : null;
  useEffect(() => {
    setChoice(null);
    if (!sel || !sel.usable) return;
    let live = true;
    choiceFor(sel, getUrl, currentFit).then((ch) => { if (live) setChoice(ch); });
    return () => { live = false; };
    // getUrl changes identity as URLs arrive; the choice only depends on the item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const use = (c: CoverCandidate | null) => {
    if (!c || !c.usable) return;
    if (choice && choice.path === c.path) { onPick(choice); return; }
    choiceFor(c, getUrl, currentFit).then(onPick);
  };

  const chips: { k: CoverKindFilter; label: string; icon?: React.ComponentProps<typeof UiIcon>["name"] }[] = [
    { k: "all", label: t("cp.all") },
    { k: "image", label: t("cp.images"), icon: "image" },
    { k: "sprite", label: t("cp.sprites"), icon: "film" },
  ];
  const selUrl = sel && sel.usable ? getUrl(sel.path) : undefined;

  return createPortal(
    <div className="cp-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cp" role="dialog" aria-modal="true" aria-label={t("cp.title")} data-testid="cover-picker">
        <div className="cp-head">
          <b className="cp-title">{t("cp.title")}</b>
          <div className="cp-search">
            <UiIcon name="search" size={15} />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("cp.search")} aria-label={t("cp.search")} data-testid="cover-search"
              onKeyDown={(e) => { if (e.key === "Enter" && list[0]?.usable) { e.preventDefault(); setSelected(list[0].key); } }} />
            {query && <button type="button" className="av-ib" onClick={() => setQuery("")} aria-label={t("ab.clear")}><UiIcon name="x" size={14} /></button>}
          </div>
          <div className="cp-chips" role="tablist">
            {chips.map((c) => (
              <button key={c.k} type="button" role="tab" aria-selected={kind === c.k} className={"ab-chip" + (kind === c.k ? " is-on" : "")} onClick={() => setKind(c.k)} data-testid={"cover-kind-" + c.k}>
                {c.icon && <UiIcon name={c.icon} size={14} />}{c.label}<span className="ab-chip-n">{counts[c.k]}</span>
              </button>
            ))}
          </div>
          <button type="button" className="av-ib cp-close" onClick={onClose} aria-label={t("cp.close")} title={t("cp.close")}><UiIcon name="x" size={16} /></button>
        </div>

        <div className="cp-body">
          <nav className="cp-side" aria-label={t("cp.recordsLabel")}>
            <button type="button" className={"cp-side-row" + (!scope.collectionId && !scope.rowId ? " is-on" : "")} onClick={() => setScope({})}>
              <span dir="auto">{t("cp.allAssets")}</span><span className="cp-n">{textMatched.length}</span>
            </button>
            {side.map((c) => (
              <div key={c.id} className="cp-side-group">
                <button type="button" className={"cp-side-head" + (scope.collectionId === c.id && !scope.rowId ? " is-on" : "")} onClick={() => setScope({ collectionId: c.id })}>
                  <span className="cp-dot" style={{ background: c.color || "var(--text-dim)" }} /><span dir="auto">{c.name}</span><span className="cp-n">{c.n}</span>
                </button>
                {c.rows.map((r) => (
                  <button key={r.id} type="button" className={"cp-side-row is-rec" + (scope.rowId === r.id ? " is-on" : "")} onClick={() => setScope({ rowId: r.id })}>
                    <span dir="auto">{r.name}</span><span className="cp-n">{r.n}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>

          <div className="cp-grid-wrap" ref={gridRef}>
            {list.length === 0 ? (
              <div className="ab-empty">{all.length === 0 ? t("wa.coverNone") : t("cp.noMatch")}</div>
            ) : (
              <div className="cp-grid" role="listbox" aria-label={t("cp.title")}>
                {visible.map((c) => {
                  const on = c.key === selected;
                  return (
                    <button key={c.key} type="button" role="option" aria-selected={on} aria-disabled={!c.usable}
                      className={"cp-tile" + (on ? " is-on" : "") + (!c.usable ? " is-off" : "")}
                      title={c.usable ? `${c.name} · ${c.recordName}` : t("cp.cantUse")}
                      data-testid="cover-tile" data-name={c.name}
                      onClick={() => { if (c.usable) setSelected(c.key); }}
                      onDoubleClick={() => use(c)}>
                      <span className="cp-thumb">
                        <AssetThumb item={c.item} getUrl={getUrl} sidecars={c.sidecars} size={112} play={on} radius={0} />
                        {c.item.kind === "seq" && <span className="cp-badge"><UiIcon name="film" size={11} />{t("cp.frames").replace("{n}", String(c.item.frames.length))}</span>}
                        {c.item.kind === "file" && c.kind === "sprite" && <span className="cp-badge"><UiIcon name="film" size={11} />{t("cp.sheet")}</span>}
                      </span>
                      <span className="cp-name" dir="auto">{c.name}</span>
                      <span className="cp-sub" dir="auto">{c.recordName} · {c.tableName}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {shown < list.length && <div ref={moreRef} className="cp-more" />}
          </div>
        </div>

        <div className="cp-foot">
          {sel && sel.usable ? (
            <>
              <span className="cp-foot-label">{t("cp.onWiki")}</span>
              <span className={"cp-mini" + (choice?.fit === "fit" ? " is-fit" : "")} data-testid="cover-mini">
                {selUrl && choice && <CoverImage url={selUrl} fit={choice.fit} focus={50} crop={choice.crop} />}
              </span>
              <span className="cp-foot-name" dir="auto">
                <b>{sel.name}</b>
                <span>{sel.recordName} · {sel.tableName}{choice?.crop || sel.item.kind === "seq" ? " · " + t("cp.firstFrame") : ""}</span>
              </span>
            </>
          ) : (
            <span className="cp-foot-label">{t("cp.pickOne")}</span>
          )}
          <span className="cp-spacer" />
          <button type="button" className="ag-btn" onClick={onClose}>{t("cp.cancel")}</button>
          <button type="button" className="ag-btn is-primary" disabled={!sel || !sel.usable} onClick={() => use(sel)} data-testid="cover-use">{t("cp.use")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

/** The cover slot in the look settings. */
export const CoverSlot: React.FC<{
  value: WikiAppearance;
  onChange: (patch: Partial<WikiAppearance>) => void;
  collections: Collection[];
  getUrl: AssetUrlFn;
  compact?: boolean;
}> = ({ value, onChange, collections, getUrl, compact }) => {
  const { t } = useLang();
  const a = normalizeAppearance(value);
  const [open, setOpen] = useState(false);
  const all = useMemo(() => coverCandidates(collections), [collections]);
  const usable = all.some((c) => c.usable);
  const cur = findCover(all, a.coverPath);
  const url = a.coverPath ? getUrl(a.coverPath) : undefined;
  const drag = useRef<{ x: number; y: number; focus: number; w: number; h: number } | null>(null);
  const horizontal = a.coverFit === "fit";

  const setFocus = (n: number) => onChange({ coverFocus: Math.max(0, Math.min(100, Math.round(n))) });

  return (
    <div className="wa-group">
      <div className="wa-label">{t("wa.cover")}</div>
      {!usable && !a.coverPath ? (
        <div className="wa-hint">{t("wa.coverNone")}</div>
      ) : a.coverPath ? (
        <>
          <div className={"cs-banner" + (horizontal ? " is-fit" : "") + (compact ? " is-compact" : "")}
            role="slider" tabIndex={0} aria-label={t("wa.coverPosition")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.coverFocus}
            aria-orientation={horizontal ? "horizontal" : "vertical"} title={t("wa.coverDrag")} data-testid="cover-slot"
            onKeyDown={(e) => {
              const back = horizontal ? "ArrowLeft" : "ArrowUp";
              const fwd = horizontal ? "ArrowRight" : "ArrowDown";
              if (e.key === back || e.key === fwd) { e.preventDefault(); setFocus(a.coverFocus + (e.key === fwd ? 5 : -5)); }
            }}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              drag.current = { x: e.clientX, y: e.clientY, focus: a.coverFocus, w: r.width, h: r.height };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              // Dragging the picture down shows more of its top, like moving a photo in a frame.
              const delta = horizontal ? -(e.clientX - d.x) / d.w : -(e.clientY - d.y) / d.h;
              setFocus(d.focus + delta * 100 * (horizontal ? 1 : 1.6));
            }}
            onPointerUp={() => { drag.current = null; }}
            onPointerCancel={() => { drag.current = null; }}>
            {url ? <CoverImage url={url} fit={a.coverFit} focus={a.coverFocus} crop={a.coverCrop} /> : <span className="wa-image-wait" />}
            <span className="cs-drag" aria-hidden="true"><UiIcon name="move" size={12} />{t("wa.coverDrag")}</span>
          </div>
          <div className="cs-row">
            <span className="cs-name" dir="auto">
              <b>{cur?.name ?? a.coverPath.split("/").pop()}</b>
              {cur && <span>{cur.recordName} · {cur.tableName}</span>}
            </span>
            <div className="wa-seg" role="radiogroup" aria-label={t("wa.coverFitLabel")}>
              {(["fill", "fit"] as const).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={a.coverFit === f} className={"wa-seg-btn" + (a.coverFit === f ? " is-on" : "")} onClick={() => onChange({ coverFit: f, coverFocus: 50 })} data-testid={"cover-fit-" + f}>
                  {t(f === "fill" ? "wa.coverFill" : "wa.coverFit")}
                </button>
              ))}
            </div>
          </div>
          <div className="cs-actions">
            <button type="button" className="ag-btn" onClick={() => setOpen(true)} data-testid="cover-change">{t("wa.coverChange")}</button>
            <button type="button" className="ag-btn" onClick={() => onChange({ coverPath: undefined, coverFocus: undefined, coverFit: undefined, coverCrop: undefined })} data-testid="cover-remove">{t("wa.coverRemove")}</button>
          </div>
          <div className="wa-hint">{t("wa.coverFitHint")}</div>
        </>
      ) : (
        <>
          <button type="button" className={"cs-empty" + (compact ? " is-compact" : "")} onClick={() => setOpen(true)} data-testid="cover-choose">
            <UiIcon name="image" size={18} />
            <span>{t("wa.coverChoose")}</span>
          </button>
          <div className="wa-hint">{t("wa.coverHint")}</div>
        </>
      )}
      {open && (
        <CoverPicker collections={collections} getUrl={getUrl} current={a.coverPath} currentFit={a.coverFit}
          onClose={() => setOpen(false)}
          onPick={(ch) => { setOpen(false); onChange({ coverPath: ch.path, coverCrop: ch.crop, coverFit: ch.fit, coverFocus: 50 }); }} />
      )}
    </div>
  );
};
