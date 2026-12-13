// The wiki's look, as the author sets it: layout, colour theme, light/dark, accent,
// fonts, how tables show records, a cover image and a footer note. Used in the
// publish dialog and beside the full-screen visitor preview (WikiPreviewOverlay),
// where every change shows live.
import React, { useEffect, useState } from "react";
import { useLang } from "../i18n";
import PublicWiki from "./PublicWiki";
import {
  ACCENT_SWATCHES,
  FONT_STACKS,
  PALETTES,
  WIKI_FONTS,
  WIKI_LAYOUTS,
  WIKI_MODES,
  WIKI_PALETTES,
  WIKI_RECORD_VIEWS,
  normalizeAppearance,
  type WikiAppearance,
  type WikiLayout,
  type WikiRecordsView,
} from "./appearance";

export type WikiImageOption = { path: string; label: string };

// Small drawings of each layout.
const LayoutSketch: React.FC<{ layout: WikiLayout }> = ({ layout }) => {
  const line = "var(--text-dim)";
  const acc = "var(--accent)";
  return (
    <svg viewBox="0 0 96 60" width="96" height="60" aria-hidden="true">
      <rect x="0.5" y="0.5" width="95" height="59" rx="5" fill="var(--bg-surface)" stroke="var(--border-2)" />
      <rect x="0.5" y="0.5" width="95" height="8" rx="4" fill="var(--bg-elevated)" />
      {layout === "classic" && (
        <>
          <rect x="1" y="9" width="22" height="50" fill="var(--bg-elevated)" />
          {[15, 21, 27, 33].map((y) => <rect key={y} x="5" y={y} width="14" height="2.5" rx="1" fill={line} opacity="0.6" />)}
          <rect x="30" y="15" width="40" height="5" rx="1.5" fill={acc} />
          {[25, 31, 37, 43, 49].map((y) => <rect key={y} x="30" y={y} width={y === 49 ? 34 : 58} height="2.5" rx="1" fill={line} opacity="0.55" />)}
        </>
      )}
      {layout === "magazine" && (
        <>
          <rect x="1" y="9" width="94" height="6" fill="var(--bg-elevated)" />
          {[6, 20, 34, 48].map((x) => <rect key={x} x={x} y="11.2" width="10" height="2" rx="1" fill={line} opacity="0.6" />)}
          <rect x="6" y="19" width="84" height="18" rx="3" fill={acc} opacity="0.75" />
          <rect x="10" y="29" width="30" height="4" rx="1.5" fill="#fff" opacity="0.9" />
          {[6, 34, 62].map((x) => <rect key={x} x={x} y="41" width="24" height="15" rx="2.5" fill="var(--bg-elevated)" stroke="var(--border-2)" />)}
        </>
      )}
      {layout === "book" && (
        <>
          <rect x="34" y="15" width="28" height="4.5" rx="1.5" fill={acc} />
          <rect x="42" y="22" width="12" height="1" fill={acc} opacity="0.7" />
          <rect x="28" y="27" width="6" height="6" rx="1" fill={acc} opacity="0.8" />
          {[27, 31, 36, 41, 46, 51].map((y, i) => <rect key={y} x={i < 2 ? 36 : 28} y={y} width={i < 2 ? 32 : i === 5 ? 26 : 40} height="2.3" rx="1" fill={line} opacity="0.55" />)}
        </>
      )}
    </svg>
  );
};

const Seg = <T extends string>({ value, options, label, onPick }: { value: T; options: { id: T; label: string }[]; label: string; onPick: (v: T) => void }) => (
  <div className="wa-seg" role="radiogroup" aria-label={label}>
    {options.map((o) => (
      <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={"wa-seg-btn" + (value === o.id ? " is-on" : "")} onClick={() => onPick(o.id)}>
        {o.label}
      </button>
    ))}
  </div>
);

export const WikiAppearanceControls: React.FC<{
  value: WikiAppearance;
  onChange: (next: WikiAppearance) => void;
  images: WikiImageOption[];
  getUrl: (path: string) => Promise<string | null>;
  compact?: boolean;
}> = ({ value, onChange, images, getUrl, compact }) => {
  const { t } = useLang();
  const a = normalizeAppearance(value);
  const set = (patch: Partial<WikiAppearance>) => onChange({ ...value, ...patch });
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [showAllImages, setShowAllImages] = useState(false);
  const shownImages = showAllImages ? images : images.slice(0, compact ? 8 : 11);

  useEffect(() => {
    let cancelled = false;
    for (const img of shownImages) {
      if (thumbs[img.path]) continue;
      getUrl(img.path).then((u) => {
        if (!cancelled && u) setThumbs((p) => ({ ...p, [img.path]: u }));
      }).catch(() => {});
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownImages.map((i) => i.path).join("|")]);

  return (
    <div className={"wa" + (compact ? " is-compact" : "")}>
      <div className="wa-group">
        <div className="wa-label">{t("wa.layout")}</div>
        <div className="wa-layouts" role="radiogroup" aria-label={t("wa.layout")}>
          {WIKI_LAYOUTS.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={a.layout === l} className={"wa-card" + (a.layout === l ? " is-on" : "")} onClick={() => set({ layout: l })}>
              <LayoutSketch layout={l} />
              <span className="wa-card-name">{t(`wa.layout.${l}`)}</span>
              <span className="wa-card-desc">{t(`wa.layout.${l}Desc`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="wa-group">
        <div className="wa-label">{t("wa.theme")}</div>
        <div className="wa-palettes" role="radiogroup" aria-label={t("wa.theme")}>
          {WIKI_PALETTES.map((p) => {
            const d = PALETTES[p].dark;
            const l = PALETTES[p].light;
            return (
              <button key={p} type="button" role="radio" aria-checked={a.palette === p} className={"wa-palette" + (a.palette === p ? " is-on" : "")} onClick={() => set({ palette: p })}>
                <span className="wa-palette-swatch" aria-hidden="true">
                  <span style={{ background: d.bg }}><i style={{ background: d.accent }} /><b style={{ background: d.text2 }} /></span>
                  <span style={{ background: l.bg }}><i style={{ background: l.accent }} /><b style={{ background: l.text2 }} /></span>
                </span>
                <span className="wa-palette-name">{t(`wa.palette.${p}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={compact ? "wa-group" : "wa-row"}>
        <div className="wa-group">
          <div className="wa-label">{t("wa.mode")}</div>
          <Seg value={a.mode} label={t("wa.mode")} options={WIKI_MODES.map((m) => ({ id: m, label: t(`wa.mode.${m}`) }))} onPick={(m) => set({ mode: m })} />
          <div className="wa-hint">{a.mode === "auto" ? t("wa.mode.autoHint") : t("wa.mode.fixedHint")}</div>
        </div>
        <div className="wa-group">
          <div className="wa-label">{t("wa.accent")}</div>
          <div className="wa-accents">
            <button type="button" className={"wa-accent wa-accent-auto" + (!a.accent ? " is-on" : "")} onClick={() => set({ accent: undefined })} title={t("wa.accentTheme")} aria-label={t("wa.accentTheme")} aria-pressed={!a.accent}>
              <span style={{ background: PALETTES[a.palette].dark.accent }} />
            </button>
            {ACCENT_SWATCHES.map((c) => (
              <button key={c} type="button" className={"wa-accent" + (a.accent === c ? " is-on" : "")} onClick={() => set({ accent: c })} aria-label={c} aria-pressed={a.accent === c}>
                <span style={{ background: c }} />
              </button>
            ))}
            <label className={"wa-accent wa-accent-custom" + (a.accent && !ACCENT_SWATCHES.includes(a.accent) ? " is-on" : "")} title={t("wa.accentCustom")}>
              <input type="color" value={a.accent ?? PALETTES[a.palette].dark.accent} onChange={(e) => set({ accent: e.target.value })} aria-label={t("wa.accentCustom")} />
              <span style={{ background: a.accent && !ACCENT_SWATCHES.includes(a.accent) ? a.accent : undefined }}>+</span>
            </label>
          </div>
        </div>
      </div>

      <div className="wa-group">
        <div className="wa-label">{t("wa.font")}</div>
        <div className="wa-fonts" role="radiogroup" aria-label={t("wa.font")}>
          {WIKI_FONTS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={a.font === f} className={"wa-font" + (a.font === f ? " is-on" : "")} onClick={() => set({ font: f })}>
              <span className="wa-font-aa" style={{ fontFamily: FONT_STACKS[f].head }}>Aa</span>
              <span className="wa-font-name">{t(`wa.font.${f}`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="wa-group">
        <div className="wa-label">{t("wa.records")}</div>
        <Seg<WikiRecordsView> value={a.records} label={t("wa.records")} options={WIKI_RECORD_VIEWS.map((r) => ({ id: r, label: t(`wa.records.${r}`) }))} onPick={(r) => set({ records: r })} />
      </div>

      <div className="wa-group">
        <div className="wa-label">{t("wa.cover")}</div>
        {images.length === 0 ? (
          <div className="wa-hint">{t("wa.coverNone")}</div>
        ) : (
          <>
            <div className="wa-images" role="radiogroup" aria-label={t("wa.cover")}>
              <button type="button" role="radio" aria-checked={!a.coverPath} className={"wa-image wa-image-none" + (!a.coverPath ? " is-on" : "")} onClick={() => set({ coverPath: undefined, coverFocus: undefined })}>
                {t("wa.coverOff")}
              </button>
              {shownImages.map((img) => (
                <button key={img.path} type="button" role="radio" aria-checked={a.coverPath === img.path} className={"wa-image" + (a.coverPath === img.path ? " is-on" : "")} onClick={() => set({ coverPath: img.path })} title={img.label}>
                  {thumbs[img.path] ? <img src={thumbs[img.path]} alt={img.label} loading="lazy" /> : <span className="wa-image-wait" />}
                </button>
              ))}
              {!showAllImages && images.length > shownImages.length && (
                <button type="button" className="wa-image wa-image-none" onClick={() => setShowAllImages(true)}>
                  {t("wa.coverMore").replace("{n}", String(images.length - shownImages.length))}
                </button>
              )}
            </div>
            {a.coverPath && (
              <label className="wa-slider">
                <span>{t("wa.coverFocus")}</span>
                <input type="range" min={0} max={100} value={a.coverFocus} onChange={(e) => set({ coverFocus: Number(e.target.value) })} />
              </label>
            )}
            <div className="wa-hint">{t("wa.coverHint")}</div>
          </>
        )}
      </div>

      <div className="wa-group">
        <div className="wa-label">{t("wa.footer")}</div>
        <input className="wa-input" value={value.footerText ?? ""} maxLength={280} placeholder={t("wa.footerPlaceholder")} onChange={(e) => set({ footerText: e.target.value })} />
      </div>
    </div>
  );
};

/** Full-screen "as a visitor" preview with the look controls beside it. */
export const WikiPreviewOverlay: React.FC<{
  row: Record<string, unknown>;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ row, onClose, children }) => {
  const { t } = useLang();
  return (
    <div className="wa-overlay" role="dialog" aria-modal="true" aria-label={t("wa.previewTitle")}>
      <div className="wa-overlay-stage">
        <PublicWiki preview={{ row }} />
      </div>
      <aside className="wa-overlay-panel">
        <div className="wa-overlay-head">
          <div>
            <div className="wa-overlay-title">{t("wa.previewTitle")}</div>
            <div className="wa-hint">{t("wa.previewHint")}</div>
          </div>
          <button type="button" className="wa-done" onClick={onClose}>{t("wa.done")}</button>
        </div>
        <div className="wa-overlay-body">{children}</div>
      </aside>
    </div>
  );
};
