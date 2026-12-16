// A record's files: the gallery (record page and table popover), the thumbnails, and the
// full-screen viewer that plays sprite strips / sheets / numbered frame files.
// Prop-driven like Timeline / WorldMap: App.tsx owns the project and does the saving.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AssetFile, AssetSpriteSettings } from "./types";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import {
  buildAssetItems, findFrameSequences, frameSiblings, detectSpriteGrid, effectiveGrid, gridRects, frameAt, clampFps, DEFAULT_FPS,
  isImageAsset, isAudioAsset, isVideoAsset, looksLikePixelArt, formatBytes, parseSpriteSheetJson,
  type AssetItem, type FrameRect, type SpriteGrid,
} from "./sprite";
import { isModelAsset, isUnsupportedModel, modelFormat, formatLabel, formatCount, formatDims, formatClipTime, type ModelStats } from "./model3d";
import { useModelThumb, ModelStage3D } from "./ModelView";

/* ───────────────────────── image loading + detection ───────────────────────── */

const imageCache = new Map<string, Promise<HTMLImageElement>>();
function loadImage(url: string): Promise<HTMLImageElement> {
  let p = imageCache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image();
      // Signed storage URLs are cross-origin: ask for CORS so the pixels stay readable.
      if (/^https?:/i.test(url) && !url.startsWith(location.origin)) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => { imageCache.delete(url); reject(new Error("image failed")); };
      img.src = url;
    });
    imageCache.set(url, p);
  }
  return p;
}

const detectCache = new Map<string, SpriteGrid | null>();
function detectFor(img: HTMLImageElement, name: string, cacheKey: string): SpriteGrid | null {
  if (detectCache.has(cacheKey)) return detectCache.get(cacheKey)!;
  const w = img.naturalWidth, h = img.naturalHeight;
  let alpha: ((x: number, y: number) => number) | undefined;
  if (w * h <= 16_000_000) {
    try {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        alpha = (x, y) => data[(y * w + x) * 4 + 3];
      }
    } catch { /* tainted canvas: fall back to the shape + name */ }
  }
  const g = detectSpriteGrid(w, h, { name, alpha });
  detectCache.set(cacheKey, g);
  return g;
}

/** Load an image URL and work out whether it is a sprite. */
function useSpriteImage(url: string | undefined, name: string, cacheKey: string) {
  const [state, setState] = useState<{ url?: string; img?: HTMLImageElement; detected: SpriteGrid | null; failed?: boolean }>({ detected: null });
  useEffect(() => {
    if (!url) return;
    let live = true;
    loadImage(url).then(
      (img) => { if (live) setState({ url, img, detected: detectFor(img, name, cacheKey) }); },
      () => { if (live) setState({ url, detected: null, failed: true }); },
    );
    return () => { live = false; };
  }, [url, name, cacheKey]);
  return state.url === url ? state : { detected: null as SpriteGrid | null };
}

function useImages(urls: (string | undefined)[]) {
  const [imgs, setImgs] = useState<(HTMLImageElement | undefined)[]>([]);
  const key = urls.join("|");
  useEffect(() => {
    let live = true;
    Promise.all(urls.map((u) => (u ? loadImage(u).catch(() => undefined) : Promise.resolve(undefined)))).then((r) => { if (live) setImgs(r); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return imgs;
}

/** Play/pause clock: returns the frame index to show. */
function usePlayback(count: number, fps: number, playing: boolean, durations?: (number | undefined)[]) {
  const [frame, setFrame] = useState(0);
  const startRef = useRef<number>(0);
  const frameRef = useRef(0);
  frameRef.current = frame;
  useEffect(() => {
    if (!playing || count <= 1) return;
    // Resume from the frame we stopped on.
    const spf = 1000 / clampFps(fps);
    startRef.current = performance.now() - frameRef.current * spf;
    let raf = 0;
    const tick = (now: number) => {
      const f = frameAt(now - startRef.current, count, fps, durations);
      if (f !== frameRef.current) setFrame(f);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, count, fps, durations?.join(",")]);
  useEffect(() => { if (frame >= count) setFrame(0); }, [count, frame]);
  return [Math.min(frame, Math.max(0, count - 1)), setFrame] as const;
}

/* ───────────────────────── drawing ───────────────────────── */

type Source = { img?: HTMLImageElement; rect?: FrameRect };

/** Draws one frame scaled into a box. Pixel art keeps hard edges. */
const FrameCanvas: React.FC<{
  src: Source;
  box: { w: number; h: number };
  zoom?: number | "fit";
  smooth: boolean;
  className?: string;
  style?: React.CSSProperties;
  grid?: { cols: number; rows: number } | null;
}> = ({ src, box, zoom = "fit", smooth, className, style, grid }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = src.rect ?? (src.img ? { x: 0, y: 0, w: src.img.naturalWidth, h: src.img.naturalHeight } : null);
  let scale = 1;
  if (r) {
    if (zoom === "fit") {
      scale = Math.min(box.w / r.w, box.h / r.h);
      if (!smooth && scale >= 1) scale = Math.floor(scale);
    } else scale = zoom;
  }
  const cw = r ? Math.max(1, Math.round(r.w * scale)) : 0;
  const ch = r ? Math.max(1, Math.round(r.h * scale)) : 0;
  const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
  useEffect(() => {
    const c = ref.current;
    if (!c || !r || !src.img) return;
    c.width = Math.round(cw * dpr);
    c.height = Math.round(ch * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = smooth;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(src.img, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
    if (grid && (grid.cols > 1 || grid.rows > 1)) {
      ctx.strokeStyle = "rgba(79,140,255,0.85)";
      ctx.lineWidth = Math.max(1, dpr);
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      for (let i = 1; i < grid.cols; i++) { const x = Math.round((c.width * i) / grid.cols) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
      for (let i = 1; i < grid.rows; i++) { const y = Math.round((c.height * i) / grid.rows) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }
    }
  });
  if (!r) return null;
  return <canvas ref={ref} className={className} style={{ width: cw, height: ch, display: "block", imageRendering: smooth ? "auto" : "pixelated", ...style }} />;
};

/* ───────────────────────── one item, resolved ───────────────────────── */

export type AssetUrlFn = (path: string) => string | undefined;

/** Everything the thumb / viewer need to draw an item, with detection applied. */
function useResolvedItem(item: AssetItem | null, getUrl: AssetUrlFn, sidecars: AssetFile[], siblings: AssetFile[] = [], opts?: { noModelThumb?: boolean }) {
  const first = item ? (item.kind === "file" ? item.asset : item.frames[0]) : null;
  const isImg = !!first && isImageAsset(first);
  const isModel = !!first && item?.kind === "file" && isModelAsset(first);
  const model = useModelThumb(isModel && !opts?.noModelThumb ? first : null, siblings, getUrl);
  const modelImg = useSpriteImage(model.thumb?.url, "", model.thumb?.url ?? "");
  const url = first && isImg ? getUrl(first.path) : undefined;
  const info = useSpriteImage(item?.kind === "file" && isImg ? url : undefined, first?.name ?? "", first ? first.path + ":" + first.size : "");
  const seqUrls = item?.kind === "seq" ? item.frames.map((f) => getUrl(f.path)) : [];
  const seqImgs = useImages(seqUrls);
  const firstImg = item?.kind === "seq" ? seqImgs[0] : info.img;

  // Aseprite / TexturePacker JSON with the same base name (or naming the image).
  const sidecar = useMemo(() => {
    if (!first || item?.kind !== "file" || !isImg) return null;
    const base = first.name.replace(/\.[^.]+$/, "").toLowerCase();
    return sidecars.find((s) => /\.json$/i.test(s.name) && s.name.replace(/\.json$/i, "").toLowerCase() === base) ?? null;
  }, [first, item, isImg, sidecars]);
  const [sheetJson, setSheetJson] = useState<{ path: string; frames: FrameRect[] } | null>(null);
  const sidecarUrl = sidecar ? getUrl(sidecar.path) : undefined;
  useEffect(() => {
    if (!sidecar || !sidecarUrl) return;
    let live = true;
    fetch(sidecarUrl).then((r) => r.text()).then((txt) => {
      const parsed = parseSpriteSheetJson(txt);
      if (live && parsed) setSheetJson({ path: sidecar.path, frames: parsed.frames });
    }).catch(() => {});
    return () => { live = false; };
  }, [sidecar, sidecarUrl]);

  const settings: AssetSpriteSettings | undefined = first?.sprite;
  const fromJson = sidecar && sheetJson?.path === sidecar.path && !settings?.notSprite && !(settings?.cols && settings?.rows) ? sheetJson.frames : null;
  const grid = item?.kind === "file" ? effectiveGrid(settings, info.detected) : null;
  const w = firstImg?.naturalWidth ?? 0;
  const h = firstImg?.naturalHeight ?? 0;

  let sources: Source[] = [];
  let durations: (number | undefined)[] | undefined;
  if (isModel) {
    const th = model.thumb;
    if (th && modelImg.img) {
      sources = gridRects(th.size * th.frames, th.size, th.frames, 1).map((rect) => ({ img: modelImg.img, rect }));
      if (th.frameMs) durations = sources.map(() => th.frameMs);
    }
  }
  else if (item?.kind === "seq") sources = seqImgs.map((img) => ({ img }));
  else if (info.img && fromJson) { sources = fromJson.map((rect) => ({ img: info.img, rect })); durations = fromJson.map((f) => f.duration); }
  else if (info.img && grid) sources = gridRects(w, h, grid.cols, grid.rows, grid.frames).map((rect) => ({ img: info.img, rect }));
  else if (info.img) sources = [{ img: info.img }];

  const animated = sources.length > 1;
  const smooth = isModel ? true : settings?.smooth ?? !(w && h && looksLikePixelArt(item?.kind === "seq" ? w : (sources[0]?.rect?.w ?? w), item?.kind === "seq" ? h : (sources[0]?.rect?.h ?? h)));
  const fps = clampFps(settings?.fps ?? DEFAULT_FPS);
  const kind: "model" | "sprite" | "image" | "audio" | "video" | "file" = !first ? "file" : isModel ? "model" : animated ? "sprite" : isImg ? "image" : isAudioAsset(first) ? "audio" : isVideoAsset(first) ? "video" : "file";
  return { first, url, w, h, sources, durations, animated, smooth, fps, kind, grid, detected: info.detected, fromJson: !!fromJson, failed: !!info.failed || !!model.failed, settings, modelStats: model.thumb?.stats ?? null, modelFps: model.thumb && !model.thumb.frameMs ? 12 : null };
}

/* ───────────────────────── thumbnail ───────────────────────── */

const typeLabel = (name: string) => (name.split(".").pop() || "").toUpperCase().slice(0, 4);

export const AssetThumb: React.FC<{
  item: AssetItem;
  getUrl: AssetUrlFn;
  sidecars?: AssetFile[];
  /** The record's other files (textures a 3D model uses). */
  siblings?: AssetFile[];
  size: number;
  play?: boolean;
  radius?: number;
  checker?: boolean;
}> = ({ item, getUrl, sidecars = [], siblings, size, play = false, radius = 8, checker = true }) => {
  const r = useResolvedItem(item, getUrl, sidecars, siblings ?? sidecars);
  const [frame] = usePlayback(r.sources.length, r.fps, play && r.animated, r.durations);
  const icon = r.kind === "audio" ? "music" : r.kind === "video" ? "video" : r.kind === "model" ? "cube" : "file";
  return (
    <div className={checker && (r.kind === "image" || r.kind === "sprite") ? "ag-checker" : r.kind === "model" ? "m3-thumbbg" : undefined}
      style={{ width: size, height: size, borderRadius: radius, display: "grid", placeItems: "center", overflow: "hidden", flexShrink: 0 }}>
      {r.sources.length > 0 ? (
        <FrameCanvas src={r.sources[frame] ?? r.sources[0]} box={{ w: size - 8, h: size - 8 }} smooth={r.smooth} />
      ) : (
        <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, color: "var(--text-dim)" }}>
          <UiIcon name={r.kind === "image" ? "image" : icon} size={Math.max(14, Math.round(size / 4))} />
          {size >= 64 && <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: ".04em" }}>{r.first ? typeLabel(r.first.name) : ""}</span>}
        </span>
      )}
    </div>
  );
};

/** Overlapping thumbnails for the table's Assets cell. */
export const AssetStack: React.FC<{ assets: AssetFile[]; profileId?: string; getUrl: AssetUrlFn; max?: number }> = ({ assets, profileId, getUrl, max = 3 }) => {
  const items = useMemo(() => {
    const all = buildAssetItems(assets);
    const iconIdx = all.findIndex((i) => i.kind === "file" && i.asset.id === profileId);
    if (iconIdx > 0) all.unshift(all.splice(iconIdx, 1)[0]);
    return all;
  }, [assets, profileId]);
  const shown = items.slice(0, max);
  const more = items.length - shown.length;
  return (
    <span className="ag-stack">
      {shown.map((it) => (
        <span key={it.key} className="ag-stack-item"><AssetThumb item={it} getUrl={getUrl} siblings={assets} size={28} radius={6} checker={false} /></span>
      ))}
      {more > 0 && <span className="ag-stack-item ag-stack-more">+{more}</span>}
    </span>
  );
};

/* ───────────────────────── gallery ───────────────────────── */

export interface AssetActions {
  getUrl: AssetUrlFn;
  onUpload: (files: FileList | File[]) => void;
  onOpen: (key: string) => void;
  onSetIcon: (assetId: string) => void;
  onRename: (assetId: string, newBase: string) => void;
  onDelete: (assetId: string) => void;
}

const SIDECAR = /\.json$/i;

export const AssetGallery: React.FC<AssetActions & {
  assets: AssetFile[];
  profileId?: string;
  uploading?: number;
  compact?: boolean;
  /** Shown in the header (record page) or left out (popover supplies its own). */
  header?: React.ReactNode;
  /** Only show the items this returns true for (the asset browser's filters). */
  visible?: (item: AssetItem) => boolean;
  hideDrop?: boolean;
  layout?: "grid" | "list";
}> = ({ assets, profileId, uploading = 0, compact, header, visible, hideDrop, layout = "grid", getUrl, onUpload, onOpen, onSetIcon, onRename, onDelete }) => {
  const { t } = useLang();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const sidecars = useMemo(() => assets.filter((a) => SIDECAR.test(a.name)), [assets]);
  const allItems = useMemo(() => buildAssetItems(assets), [assets]);
  const items = visible ? allItems.filter(visible) : allItems;
  const isList = layout === "list";
  const size = compact ? 92 : 128;

  const pick = () => inputRef.current?.click();
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) onUpload(e.dataTransfer.files);
  };

  return (
    <div
      className={"ag" + (dragOver ? " is-drop" : "") + (compact ? " is-compact" : "")}
      data-testid="asset-gallery"
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes("Files")) { e.preventDefault(); setDragOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false); }}
      onDrop={onDrop}
    >
      <input ref={inputRef} type="file" multiple hidden data-testid="asset-file-input"
        onChange={(e) => { const f = e.target.files; if (f?.length) onUpload(Array.from(f)); e.currentTarget.value = ""; }} />
      {header !== undefined ? header : (
        <div className="ag-head">
          <span className="ag-title">{t("nav.assets")}</span>
          <span className="ag-count">{items.length}</span>
          {uploading > 0 && <span className="ag-count">{t("asset.uploading")} {uploading}…</span>}
          <button type="button" className="ag-btn" onClick={pick} style={{ marginInlineStart: "auto" }}>
            <UiIcon name="upload" size={15} />{t("ag.upload")}
          </button>
        </div>
      )}
      <div className={isList ? "ag-list" : "ag-grid"} style={isList ? undefined : { gridTemplateColumns: `repeat(auto-fill, minmax(${size + 14}px, 1fr))` }}>
        {items.map((it) => {
          const a = it.kind === "file" ? it.asset : it.frames[0];
          const isIcon = it.kind === "file" && a.id === profileId;
          const isImg = isImageAsset(a);
          const name = it.kind === "seq" ? it.name : a.name;
          return (
            <div key={it.key} className={(isList ? "ag-row" : "ag-tile") + (hover === it.key ? " is-hover" : "")}
              data-testid="asset-tile" data-name={name}
              onMouseEnter={() => setHover(it.key)} onMouseLeave={() => setHover((h) => (h === it.key ? null : h))}
              onContextMenu={(e) => { if (it.kind !== "file") return; e.preventDefault(); setMenu({ id: a.id, x: e.clientX, y: e.clientY }); }}>
              <button type="button" className="ag-tile-img ag-checker" onClick={() => onOpen(it.key)} aria-label={t("common.open") + " " + name}>
                <AssetThumb item={it} getUrl={getUrl} sidecars={sidecars} siblings={assets} size={isList ? 44 : size} play={hover === it.key} checker={false} />
                {!isList && <TileBadge item={it} getUrl={getUrl} sidecars={sidecars} siblings={assets} isIcon={isIcon} />}
              </button>
              {it.kind === "file" && (
                <span className="ag-qa">
                  {isImg && !isIcon && (
                    <button type="button" className="ag-qa-btn" title={t("asset.setAsIcon")} aria-label={t("asset.setAsIcon")} onClick={() => onSetIcon(a.id)}><UiIcon name="star" size={14} /></button>
                  )}
                  <button type="button" className="ag-qa-btn" title={t("common.rename")} aria-label={t("common.rename")} onClick={() => setRenaming(a.id)}><UiIcon name="pencil" size={14} /></button>
                  <button type="button" className="ag-qa-btn" title={t("common.actions")} aria-label={t("common.actions")}
                    onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ id: a.id, x: r.left, y: r.bottom }); }}><UiIcon name="more" size={14} /></button>
                </span>
              )}
              <div className="ag-meta">
                {renaming === a.id ? (
                  <RenameInput name={a.name} onDone={(v) => { setRenaming(null); if (v !== null) onRename(a.id, v); }} />
                ) : (
                  <b dir="auto" onDoubleClick={() => it.kind === "file" && setRenaming(a.id)}>{name}</b>
                )}
                <span><TileMeta item={it} getUrl={getUrl} sidecars={sidecars} siblings={assets} /></span>
              </div>
              {isList && <span className="ag-row-badge"><TileBadge item={it} getUrl={getUrl} sidecars={sidecars} siblings={assets} isIcon={isIcon} /></span>}
            </div>
          );
        })}
        {!hideDrop && <button type="button" className={"ag-drop" + (isList ? " is-row" : "")} onClick={pick} data-testid="asset-drop">
          <UiIcon name="upload" size={18} />
          <b>{t("ag.dropHere")}</b>
          <span>{t("ag.orBrowse")}</span>
        </button>}
      </div>
      {menu && (() => {
        const a = assets.find((x) => x.id === menu.id);
        if (!a) return null;
        const close = () => setMenu(null);
        const isIcon = a.id === profileId;
        return createPortal(
          <>
            <div style={{ position: "fixed", inset: 0, zIndex: 390 }} onMouseDown={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
            <div className="app-menu" role="menu" style={{ position: "fixed", top: Math.min(menu.y + 4, window.innerHeight - 220), left: Math.max(8, Math.min(menu.x, window.innerWidth - 240)), zIndex: 391, minWidth: 210 }}>
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { close(); onOpen(a.id); }}><UiIcon name="externalLink" /><span className="app-menu-label">{t("common.open")}</span></button>
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { close(); setRenaming(a.id); }}><UiIcon name="pencil" /><span className="app-menu-label">{t("common.rename")}</span></button>
              {isImageAsset(a) && (
                <button type="button" role="menuitem" className="app-menu-item" disabled={isIcon} onClick={() => { close(); onSetIcon(a.id); }}><UiIcon name="star" /><span className="app-menu-label">{isIcon ? t("asset.currentIcon") : t("asset.setAsIcon")}</span></button>
              )}
              <button type="button" role="menuitem" className="app-menu-item" onClick={() => { close(); void downloadAsset(a, getUrl); }}><UiIcon name="download" /><span className="app-menu-label">{t("ag.download")}</span></button>
              <div className="app-menu-sep" />
              <button type="button" role="menuitem" className="app-menu-item is-danger" onClick={() => { close(); onDelete(a.id); }}><UiIcon name="trash" /><span className="app-menu-label">{t("common.delete")}</span></button>
            </div>
          </>,
          document.body,
        );
      })()}
    </div>
  );
};

const TileBadge: React.FC<{ item: AssetItem; getUrl: AssetUrlFn; sidecars: AssetFile[]; siblings: AssetFile[]; isIcon: boolean }> = ({ item, getUrl, sidecars, siblings, isIcon }) => {
  const { t } = useLang();
  const r = useResolvedItem(item, getUrl, sidecars, siblings);
  if (isIcon) return <span className="ag-badge is-icon"><UiIcon name="star" size={10} />{t("asset.iconTag")}</span>;
  if (r.kind === "model") return <span className="ag-badge is-3d"><UiIcon name="cube" size={10} />3D{r.modelStats && r.modelStats.clips.length > 0 ? <> · <UiIcon name="play" size={8} />{r.modelStats.clips.length}</> : null}</span>;
  if (r.animated) return <span className="ag-badge"><UiIcon name="play" size={9} />{t("ag.frames").replace("{n}", String(r.sources.length))}</span>;
  return null;
};

const TileMeta: React.FC<{ item: AssetItem; getUrl: AssetUrlFn; sidecars: AssetFile[]; siblings: AssetFile[] }> = ({ item, getUrl, sidecars, siblings }) => {
  const { t } = useLang();
  const r = useResolvedItem(item, getUrl, sidecars, siblings);
  const a = r.first!;
  if (r.kind === "model") {
    const f = modelFormat(a.name);
    const st = r.modelStats;
    return <>{f ? formatLabel(f) : typeLabel(a.name)}{st ? <> · <bdi>{t("m3.trisN").replace("{n}", formatCount(st.triangles))}</bdi></> : <> · <bdi>{formatBytes(a.size)}</bdi></>}</>;
  }
  if (item.kind === "seq") return <>{t("ag.seqMeta").replace("{n}", String(item.frames.length))}</>;
  if (r.animated) {
    const f = r.sources[0]?.rect;
    return <>{t("ag.sprite")}{f ? <> · <bdi>{Math.round(f.w)}×{Math.round(f.h)}</bdi></> : null}</>;
  }
  if (r.w && r.h) return <><bdi>{r.w}×{r.h}</bdi> · {typeLabel(a.name)}</>;
  return <>{typeLabel(a.name)} · <bdi>{formatBytes(a.size)}</bdi></>;
};

const RenameInput: React.FC<{ name: string; onDone: (base: string | null) => void }> = ({ name, onDone }) => {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  const [v, setV] = useState(base);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const finish = (val: string | null) => { if (done.current) return; done.current = true; onDone(val === null || !val.trim() || val.trim() === base ? null : val.trim()); };
  return (
    <span className="ag-rename" dir="ltr">
      <input ref={ref} value={v} onChange={(e) => setV(e.target.value)} data-testid="asset-rename-input"
        onKeyDown={(e) => { if (e.key === "Enter") finish(v); if (e.key === "Escape") finish(null); e.stopPropagation(); }}
        onBlur={() => finish(v)} />
      <span className="ag-ext">{ext}</span>
    </span>
  );
};

async function downloadAsset(a: AssetFile, getUrl: AssetUrlFn) {
  const url = getUrl(a.path);
  if (!url) return;
  try {
    const blobUrl = url.startsWith("data:") ? url : URL.createObjectURL(await (await fetch(url)).blob());
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = a.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (blobUrl !== url) setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

/* ───────────────────────── viewer ───────────────────────── */

const ZOOMS: (number | "fit")[] = ["fit", 1, 2, 4, 8];
// Desktop asset paths are the file's place in the vault (worth showing); web paths are storage keys.
const IS_DESKTOP = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const AssetViewer: React.FC<AssetActions & {
  assets: AssetFile[];
  profileId?: string;
  recordLabel: string;
  openKey: string;
  onNavigate: (key: string) => void;
  onClose: () => void;
  onUpdateSprite: (assetId: string, patch: Partial<AssetSpriteSettings> | null) => void;
}> = ({ assets, profileId, recordLabel, openKey, onNavigate, onClose, getUrl, onSetIcon, onRename, onDelete, onUpdateSprite }) => {
  const { t, lang } = useLang();
  const rtl = lang === "ar";
  const sidecars = useMemo(() => assets.filter((a) => SIDECAR.test(a.name)), [assets]);
  const items = useMemo(() => buildAssetItems(assets), [assets]);
  const idx = Math.max(0, items.findIndex((i) => i.key === openKey || (i.kind === "seq" && i.frames.some((f) => f.id === openKey))));
  const item = items[idx] ?? null;
  const r = useResolvedItem(item, getUrl, sidecars, assets);
  // A model's thumbnail is a strip of frames too; only sprites get the sprite transport.
  const spriteAnim = r.animated && r.kind === "sprite";
  const [modelStats, setModelStats] = useState<ModelStats | null>(null);
  const [clipPick, setClipPick] = useState<{ index: number; n: number } | null>(null);
  const [activeClip, setActiveClip] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [sheetView, setSheetView] = useState(false);
  const [frame, setFrame] = usePlayback(r.sources.length, r.fps, playing && spriteAnim && !sheetView, r.durations);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 600, h: 400 });
  const iconAsset = assets.find((a) => a.id === profileId);

  useEffect(() => { setZoom("fit"); setSheetView(false); setFrame(0); setPlaying(true); }, [item?.key, setFrame]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth - 48, h: el.clientHeight - 48 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = (d: number) => { if (items.length > 1) onNavigate(items[(idx + d + items.length) % items.length].key); };
  const step = (d: number) => { setPlaying(false); setFrame((f) => (f + d + r.sources.length) % Math.max(1, r.sources.length)); };
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyRef.current = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") { if (e.key === "Escape") (e.target as HTMLElement).blur(); return; }
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(rtl ? -1 : 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(rtl ? 1 : -1); }
    else if (e.key === " " && spriteAnim) { e.preventDefault(); setPlaying((p) => !p); }
    else if (e.key === "," && spriteAnim) step(-1);
    else if (e.key === "." && spriteAnim) step(1);
  };
  useEffect(() => {
    const h = (e: KeyboardEvent) => keyRef.current(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!item || !r.first) return null;
  const a = r.first;
  const isFile = item.kind === "file";
  const name = item.kind === "seq" ? item.name : a.name;
  const fullSheet: Source | null = r.sources[0]?.img && isFile && spriteAnim ? { img: r.sources[0].img } : null;
  const showSheet = sheetView && !!fullSheet;
  const cur = showSheet ? fullSheet! : r.sources[frame] ?? r.sources[0];
  const reasonText = r.fromJson ? t("ag.detJson") : r.grid?.reason === "manual" ? t("ag.detManual") : r.grid?.reason === "gaps" ? t("ag.detGaps") : r.grid?.reason === "name" ? t("ag.detName") : t("ag.detShape");
  const frameW = r.sources[0]?.rect?.w ?? r.w;
  const frameH = r.sources[0]?.rect?.h ?? r.h;
  const setSprite = (patch: Partial<AssetSpriteSettings> | null) => onUpdateSprite(a.id, patch);
  // Numbered files this one would play with, if the user split them apart earlier.
  const siblings = isFile ? frameSiblings(assets, a.id) : [];
  const seqKeyOf = (id: string) => findFrameSequences(assets, { includeMarked: true }).find((sq) => sq.assetIds.includes(id))?.key ?? "";
  const cols = r.grid?.cols ?? 1;
  const rows = r.grid?.rows ?? 1;

  return createPortal(
    <div className="av-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="av" role="dialog" aria-label={name} data-testid="asset-viewer">
        <div className="av-head">
          {iconAsset && <span className="av-recicon"><AssetThumb item={{ kind: "file", key: iconAsset.id, asset: iconAsset }} getUrl={getUrl} size={26} radius={6} checker={false} /></span>}
          <b dir="auto">{recordLabel}</b>
          <span className="muted">/</span>
          <b dir="auto" className="av-name">{name}</b>
          {spriteAnim && <span className="av-pill"><UiIcon name="film" size={13} />{t("ag.sprite")}</span>}
          <span style={{ marginInlineStart: "auto" }} className="muted">{t("ag.nOfM").replace("{n}", String(idx + 1)).replace("{m}", String(items.length))}</span>
          <button type="button" className="av-ib" onClick={() => go(-1)} title={t("ag.prevFile")} aria-label={t("ag.prevFile")}><UiIcon name="chevronLeft" className="flip-rtl" /></button>
          <button type="button" className="av-ib" onClick={() => go(1)} title={t("ag.nextFile")} aria-label={t("ag.nextFile")}><UiIcon name="chevronRight" className="flip-rtl" /></button>
          <button type="button" className="av-ib" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}><UiIcon name="x" /></button>
        </div>
        <div className="av-body">
          <div className="av-strip">
            {items.map((it, i) => (
              <button key={it.key} type="button" className={"av-strip-t" + (i === idx ? " is-on" : "")} onClick={() => onNavigate(it.key)}
                title={it.kind === "seq" ? it.name : it.asset.name}>
                <AssetThumb item={it} getUrl={getUrl} sidecars={sidecars} siblings={assets} size={64} radius={6} />
              </button>
            ))}
          </div>
          <div className="av-stage-col">
            <div className={"av-stage " + (r.kind === "model" ? "m3-stagebg" : "ag-checker")} ref={stageRef}>
              {r.kind === "model" ? (
                <ModelStage3D asset={a} assets={assets} getUrl={getUrl} onStats={setModelStats} clipPick={clipPick} onClipChange={setActiveClip} />
              ) : r.kind === "audio" ? (
                <div className="av-media"><UiIcon name="music" size={42} /><audio controls src={getUrl(a.path)} style={{ width: 420 }} /></div>
              ) : r.kind === "video" ? (
                <video controls src={getUrl(a.path)} style={{ maxWidth: "100%", maxHeight: "100%" }} />
              ) : r.kind === "file" ? (
                <div className="av-media"><UiIcon name={isUnsupportedModel(a) ? "cube" : "file"} size={42} /><span>{typeLabel(a.name)} · {formatBytes(a.size)}</span>
                  {isUnsupportedModel(a) && <span className="m3-unsup" data-testid="m3-unsupported">{t("m3.unsupported")}</span>}
                  <button type="button" className="ag-btn" onClick={() => void downloadAsset(a, getUrl)}><UiIcon name="download" size={15} />{t("ag.download")}</button></div>
              ) : cur ? (
                <div className="av-canvas-wrap" data-testid="asset-viewer-canvas" data-frame={showSheet ? "sheet" : String(frame)} data-frames={r.sources.length}>
                  <FrameCanvas src={cur} box={stage} zoom={zoom} smooth={r.smooth} grid={showSheet ? { cols, rows } : null} style={{ outline: spriteAnim && !showSheet ? "1px dashed rgba(79,140,255,.55)" : undefined }} />
                </div>
              ) : r.failed ? (
                <div className="av-media"><UiIcon name="image" size={42} /><span>{t("alert.openAssetFailed")}</span></div>
              ) : (
                <div className="av-media muted">{t("common.loading")}</div>
              )}
              {(r.kind === "image" || r.kind === "sprite") && (
                <div className="av-float av-float-start">
                  <span className="av-seg" role="group" aria-label={t("ag.zoom")}>
                    {ZOOMS.map((z) => <button key={String(z)} type="button" className={zoom === z ? "is-on" : ""} onClick={() => setZoom(z)}>{z === "fit" ? t("ag.fit") : `${z}×`}</button>)}
                  </span>
                </div>
              )}
              {fullSheet && (
                <div className="av-float av-float-end">
                  <span className="av-seg">
                    <button type="button" className={!sheetView ? "is-on" : ""} onClick={() => setSheetView(false)}>{t("ag.play")}</button>
                    <button type="button" className={sheetView ? "is-on" : ""} onClick={() => setSheetView(true)}>{t("ag.sheet")}</button>
                  </span>
                </div>
              )}
            </div>
            {spriteAnim && (
              <div className="av-trans" dir="ltr">
                <button type="button" className="av-ib" onClick={() => step(-1)} title={t("ag.prevFrame") + " (,)"} aria-label={t("ag.prevFrame")}><UiIcon name="stepBack" /></button>
                <button type="button" className="av-play" onClick={() => { setSheetView(false); setPlaying((p) => !p); }} aria-label={playing ? t("ag.pause") : t("ag.play")} title={(playing ? t("ag.pause") : t("ag.play")) + " (Space)"} data-testid="asset-play">
                  <UiIcon name={playing && !sheetView ? "pause" : "play"} size={15} />
                </button>
                <button type="button" className="av-ib" onClick={() => step(1)} title={t("ag.nextFrame") + " (.)"} aria-label={t("ag.nextFrame")}><UiIcon name="stepForward" /></button>
                <span className="av-fc">{t("ag.frameNofM").replace("{n}", String(frame + 1)).replace("{m}", String(r.sources.length))}</span>
                <span className="av-frames">
                  {r.sources.slice(0, 32).map((s, i) => (
                    <button key={i} type="button" className={"av-fthumb" + (i === frame ? " is-on" : "")} onClick={() => { setPlaying(false); setSheetView(false); setFrame(i); }} aria-label={t("ag.frameNofM").replace("{n}", String(i + 1)).replace("{m}", String(r.sources.length))}>
                      <FrameCanvas src={s} box={{ w: 22, h: 22 }} smooth={r.smooth} />
                    </button>
                  ))}
                </span>
                <label className="av-fps">
                  <span>FPS</span>
                  <input type="range" min={1} max={60} value={r.fps} onChange={(e) => setSprite({ fps: clampFps(Number(e.target.value)) })} aria-label="FPS" />
                  <input type="number" min={1} max={60} value={r.fps} onChange={(e) => setSprite({ fps: clampFps(Number(e.target.value)) })} data-testid="asset-fps" aria-label="FPS" />
                </label>
              </div>
            )}
          </div>
          <div className="av-insp">
            <div className="av-field">
              <span className="av-lbl">{t("ag.name")}</span>
              {isFile ? <ViewerRename key={a.id + a.name} name={a.name} onRename={(v) => onRename(a.id, v)} /> : <div className="av-inp" dir="auto">{name}</div>}
            </div>
            <div className="av-info" dir="ltr">
              {r.w && r.h ? <>{r.w}×{r.h} px · </> : null}{typeLabel(a.name)} · {formatBytes(item.kind === "seq" ? item.frames.reduce((s, f) => s + (f.size || 0), 0) : a.size)}
              {IS_DESKTOP && <><br /><span className="av-path">{a.path}</span></>}
            </div>
            {r.kind === "model" && (() => {
              const fmt = modelFormat(a.name);
              const st = modelStats;
              const row = (label: string, value: React.ReactNode) => <><dt>{label}</dt><dd dir="ltr">{value}</dd></>;
              return (
                <>
                  <div className="av-det"><UiIcon name="cube" size={15} /><span><b>{t("m3.detTitle").replace("{format}", fmt ? formatLabel(fmt) : typeLabel(a.name))}</b><br />{t("m3.controlsTip")}</span></div>
                  {st ? (
                    <dl className="m3-stats" data-testid="m3-stats">
                      {row(t("m3.triangles"), formatCount(st.triangles))}
                      {row(t("m3.vertices"), formatCount(st.vertices))}
                      {row(t("m3.meshes"), st.meshes)}
                      {row(t("m3.materials"), st.materials)}
                      {row(t("m3.textures"), st.textures)}
                      {st.bones > 0 && row(t("m3.bonesN"), st.bones)}
                      {row(t("m3.size"), formatDims(st.size))}
                    </dl>
                  ) : <div className="av-note">{t("m3.loading")}</div>}
                  {st && st.missing.length > 0 && (
                    <div className="m3-warn" role="note" data-testid="m3-missing">
                      <b>{t("m3.missingTitle").replace("{n}", String(st.missing.length))}</b>
                      <ul dir="ltr">{st.missing.slice(0, 6).map((m) => <li key={m}>{m}</li>)}{st.missing.length > 6 && <li>…</li>}</ul>
                      <span>{t("m3.missingTip")}</span>
                    </div>
                  )}
                  {st && st.clips.length > 0 && (
                    <div className="av-field">
                      <span className="av-lbl">{t("m3.animations").replace("{n}", String(st.clips.length))}</span>
                      <div className="m3-clips" data-testid="m3-clips">
                        {st.clips.map((c, i) => (
                          <button key={i} type="button" className={"m3-cliprow" + (i === activeClip ? " is-on" : "")} aria-current={i === activeClip || undefined} onClick={() => setClipPick({ index: i, n: Date.now() })}>
                            <UiIcon name="play" size={11} /><span dir="auto">{c.name}</span><span className="muted" dir="ltr">{formatClipTime(c.duration)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}
            {item.kind === "seq" && (
              <>
                <div className="av-det"><UiIcon name="wand" size={15} /><span><b>{t("ag.detSeqTitle").replace("{n}", String(item.frames.length))}</b><br />{t("ag.detSeq")}</span></div>
                <label className="av-tr"><span>{t("ag.notAnimation")}</span>
                  <input type="checkbox" className="av-tog" checked={false} data-testid="asset-not-animation"
                    onChange={() => {
                      // Split the animation back into pictures; keep showing its first file.
                      for (const f of item.frames) onUpdateSprite(f.id, { notSprite: true });
                      onNavigate(item.frames[0].id);
                    }} /></label>
              </>
            )}
            {isFile && a.sprite?.notSprite && siblings.length >= 3 && (
              <button type="button" className="av-link" data-testid="asset-play-as-animation"
                onClick={() => { for (const id of siblings) onUpdateSprite(id, { notSprite: undefined }); onNavigate("seq:" + seqKeyOf(a.id)); }}>
                {t("ag.playAsAnimation").replace("{n}", String(siblings.length))}
              </button>
            )}
            {isFile && isImageAsset(a) && (
              <>
                {spriteAnim ? (
                  <div className="av-det" data-testid="asset-detected"><UiIcon name="wand" size={15} /><span><b>{t("ag.detTitle").replace("{n}", String(r.sources.length)).replace("{w}", String(Math.round(frameW))).replace("{h}", String(Math.round(frameH)))}</b><br />{reasonText}</span></div>
                ) : (
                  <div className="av-note">{r.settings?.notSprite ? t("ag.markedPicture") : t("ag.notDetected")}</div>
                )}
                {!r.fromJson && !r.settings?.notSprite && (
                  <div className="av-field">
                    <span className="av-lbl">{t("ag.framesLabel")}</span>
                    <div className="av-two">
                      <label className="av-inp"><span className="muted">{t("ag.cols")}</span>
                        <input type="number" min={1} max={256} value={cols} data-testid="asset-cols"
                          onChange={(e) => { const c = Math.max(1, Math.min(256, Number(e.target.value) || 1)); setSprite({ cols: c, rows, frames: undefined }); }} /></label>
                      <label className="av-inp"><span className="muted">{t("ag.rows")}</span>
                        <input type="number" min={1} max={256} value={rows} data-testid="asset-rows"
                          onChange={(e) => { const rr = Math.max(1, Math.min(256, Number(e.target.value) || 1)); setSprite({ cols, rows: rr, frames: undefined }); }} /></label>
                    </div>
                    {r.settings?.cols && <button type="button" className="av-link" onClick={() => setSprite({ cols: undefined, rows: undefined, frames: undefined })}>{t("ag.useDetected")}</button>}
                  </div>
                )}
                <label className="av-tr"><span>{t("ag.pixelArt")}</span>
                  <input type="checkbox" className="av-tog" checked={!r.smooth} onChange={(e) => setSprite({ smooth: !e.target.checked })} /></label>
                <label className="av-tr"><span>{t("ag.notSprite")}</span>
                  <input type="checkbox" className="av-tog" checked={!!r.settings?.notSprite} onChange={(e) => setSprite({ notSprite: e.target.checked || undefined })} data-testid="asset-not-sprite" /></label>
              </>
            )}
            {spriteAnim && <div className="av-hint">{t("ag.fpsNote")}</div>}
            <div className="av-acts">
              {isImageAsset(a) && (
                <button type="button" className="app-menu-item" disabled={a.id === profileId} onClick={() => onSetIcon(a.id)}>
                  <UiIcon name="star" /><span className="app-menu-label">{a.id === profileId ? t("asset.currentIcon") : t("ag.setRecordIcon")}</span>
                </button>
              )}
              <button type="button" className="app-menu-item" onClick={() => void downloadAsset(a, getUrl)}><UiIcon name="download" /><span className="app-menu-label">{t("ag.download")}</span></button>
              {isFile && (
                <button type="button" className="app-menu-item is-danger" onClick={() => onDelete(a.id)}><UiIcon name="trash" /><span className="app-menu-label">{t("common.delete")}</span></button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

const ViewerRename: React.FC<{ name: string; onRename: (base: string) => void }> = ({ name, onRename }) => {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  const [v, setV] = useState(base);
  const commit = () => { const n = v.trim(); if (n && n !== base) onRename(n); else setV(base); };
  return (
    <label className="av-inp" dir="ltr">
      <input value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} data-testid="asset-viewer-name"
        onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") { setV(base); } }} />
      <span className="muted">{ext}</span>
    </label>
  );
};

/** Renders nothing; tells the asset browser what an item turned out to be (sprite detection is async). */
export type AssetKind = "image" | "sprite" | "model" | "audio" | "other";
export const AssetKindProbe: React.FC<{ item: AssetItem; getUrl: AssetUrlFn; sidecars: AssetFile[]; onKind: (key: string, kind: AssetKind) => void }> = ({ item, getUrl, sidecars, onKind }) => {
  const r = useResolvedItem(item, getUrl, sidecars, [], { noModelThumb: true });
  const kind: AssetKind = r.kind === "sprite" ? "sprite" : r.kind === "image" ? "image" : r.kind === "model" ? "model" : r.kind === "audio" ? "audio" : "other";
  useEffect(() => { onKind(item.key, kind); }, [item.key, kind, onKind]);
  return null;
};

/** For the wiki cover: an image item's size and, for a sprite sheet, the first frame's rect
 *  (same rules as the viewer: the user's grid, an Aseprite / TexturePacker JSON, then detection).
 *  A frame sequence uses its first file whole. Null when the image can't be loaded. */
export async function coverFrameInfo(item: AssetItem, getUrl: AssetUrlFn | ((path: string) => Promise<string | null | undefined>), sidecars: AssetFile[] = []): Promise<{ w: number; h: number; frame: FrameRect | null; sprite: boolean } | null> {
  const first = item.kind === "file" ? item.asset : item.frames[0];
  if (!first || !isImageAsset(first)) return null;
  const url = await getUrl(first.path);
  if (!url) return null;
  let img: HTMLImageElement;
  try { img = await loadImage(url); } catch { return null; }
  const w = img.naturalWidth, h = img.naturalHeight;
  if (item.kind === "seq") return { w, h, frame: null, sprite: true };
  const settings = first.sprite;
  if (!settings?.notSprite && !(settings?.cols && settings?.rows)) {
    const base = first.name.replace(/\.[^.]+$/, "").toLowerCase();
    const sc = sidecars.find((s) => /\.json$/i.test(s.name) && s.name.replace(/\.json$/i, "").toLowerCase() === base);
    const scUrl = sc ? await getUrl(sc.path) : undefined;
    if (scUrl) {
      try {
        const parsed = parseSpriteSheetJson(await (await fetch(scUrl)).text());
        if (parsed?.frames.length) return { w, h, frame: parsed.frames[0], sprite: parsed.frames.length > 1 };
      } catch { /* fall through to the grid */ }
    }
  }
  const grid = effectiveGrid(settings, detectFor(img, first.name, first.path + ":" + first.size));
  if (!grid || grid.frames < 2) return { w, h, frame: null, sprite: false };
  return { w, h, frame: gridRects(w, h, grid.cols, grid.rows, grid.frames)[0], sprite: true };
}
