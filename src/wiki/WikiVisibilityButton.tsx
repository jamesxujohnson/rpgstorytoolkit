// Small globe button (globe = the public wiki everywhere in the app; the eye would read as
// "hide this column") that sets how a table property appears on the public wiki:
// shown, a spoiler (blurred until clicked), redacted (a black bar) or hidden. Used on a table's column headers (every
// record) and on a record page's properties (that record only, can follow the column).
import React from "react";
import { createPortal } from "react-dom";
import type { WikiFieldVisibility } from "../types";
import { useLang } from "../i18n";
import { menuKeyNav } from "../menuKeys";
import { UiIcon } from "../appMenu";

const ALL: WikiFieldVisibility[] = ["shown", "spoiler", "redacted", "hidden"];

const ICONS: Record<WikiFieldVisibility, React.ReactNode> = {
  shown: (
    <>
      <path d="M2.1 12.3a1 1 0 0 1 0-.6 10.7 10.7 0 0 1 19.8 0 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-19.8 0" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  spoiler: (
    <>
      <path d="M2.1 12.3a1 1 0 0 1 0-.6 10.7 10.7 0 0 1 19.8 0 1 1 0 0 1 0 .6 10.7 10.7 0 0 1-19.8 0" strokeDasharray="2.6 2.6" />
      <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity="0.35" />
    </>
  ),
  redacted: (
    <>
      <rect x="3" y="7" width="12" height="4" rx="1" fill="currentColor" stroke="none" />
      <rect x="7" y="13" width="14" height="4" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  hidden: (
    <>
      <path d="M10.7 5.1A10.7 10.7 0 0 1 21.9 11.7a1 1 0 0 1 0 .7 10.8 10.8 0 0 1-1.4 2.5M14.1 14.2a3 3 0 0 1-4.2-4.2" />
      <path d="M17.5 17.5a10.7 10.7 0 0 1-15.4-5.1 1 1 0 0 1 0-.7 10.8 10.8 0 0 1 4.4-5.2M2 2l20 20" />
    </>
  ),
};

const Icon = ({ v, size = 14 }: { v: WikiFieldVisibility; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[v]}
  </svg>
);

type Props = {
  /** This level's own setting; undefined = follows `inherited` (record level) or shown. */
  value: WikiFieldVisibility | undefined;
  onChange: (v: WikiFieldVisibility | undefined) => void;
  /** Record level only: the column's setting, offered as "Same as the column". */
  inherited?: WikiFieldVisibility;
  /** Column level: the note under the heading says it applies to every record. */
  scope: "column" | "record";
  /** Which settings to offer; default all four. */
  choices?: WikiFieldVisibility[];
};

export function WikiVisibilityButton({ value, onChange, inherited, scope, choices = ALL }: Props) {
  const { t } = useLang();
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const effective: WikiFieldVisibility = value ?? inherited ?? "shown";
  const label = (v: WikiFieldVisibility) => t(`wv.${v}`);

  const place = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const W = 270;
    const rtl = document.documentElement.dir === "rtl";
    let left = rtl ? r.right - W : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - W - 8));
    setPos({ top: r.bottom + 6, left });
  };

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (menuRef.current?.contains(tgt) || btnRef.current?.contains(tgt)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); } };
    const onMove = () => setOpen(false);
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>(".app-menu-item.is-active, .app-menu-item")?.focus());
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const pick = (v: WikiFieldVisibility | undefined) => { onChange(v); setOpen(false); btnRef.current?.focus(); };

  const options: { key: string; v: WikiFieldVisibility | undefined; text: string; hint: string; icon: WikiFieldVisibility }[] = [];
  if (scope === "record") {
    const col = inherited ?? "shown";
    options.push({ key: "inherit", v: undefined, text: t("wv.column").replace("{v}", label(col)), hint: t("wv.columnHint"), icon: col });
  }
  for (const v of choices) {
    options.push({ key: v, v, text: label(v), hint: t(`wv.${v}Hint`), icon: v });
  }
  const selected = scope === "record" ? (value === undefined ? "inherit" : value) : effective;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-testid="wiki-visibility"
        className={`wv-btn is-${effective}${value !== undefined && scope === "record" ? " is-own" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={t("wv.tip").replace("{v}", label(effective))}
        aria-label={t("wv.tip").replace("{v}", label(effective))}
        onClick={(e) => { e.stopPropagation(); if (!open) place(); setOpen((o) => !o); }}
      >
        <UiIcon name="globe" size={14} />
        {effective !== "shown" && <span className="wv-word">{label(effective)}</span>}
      </button>
      {open && pos && createPortal(
        <div
          ref={menuRef}
          className="app-menu wv-menu"
          role="menu"
          style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto", width: 270, zIndex: 4000 }}
          onKeyDown={(e) => menuKeyNav(e)}
        >
          <div className="app-menu-heading">{t("wv.title")}</div>
          <div className="wv-note">{t("wv.onlyWiki")}{choices === ALL && <> {scope === "column" ? t("wv.columnNote") : t("wv.recordNote")}</>}</div>
          {options.map((o) => (
            <button
              key={o.key}
              type="button"
              role="menuitemradio"
              aria-checked={selected === o.key}
              className={`app-menu-item wv-item${selected === o.key ? " is-active" : ""}`}
              onClick={() => pick(o.v)}
            >
              <span className={`wv-ico is-${o.icon}`}><Icon v={o.icon} size={15} /></span>
              <span className="wv-text">
                <span>{o.text}</span>
                <small>{o.hint}</small>
              </span>
              {selected === o.key && (
                <svg className="wv-check" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              )}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
