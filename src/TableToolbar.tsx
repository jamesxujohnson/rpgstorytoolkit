// The table view's toolbar pieces: the find box, the "Show" menu (Assets / Description
// columns), the table colour popover and the per-column ⋯ menu (sort, delete).
// Menus use the shared app-menu look and render in a portal so the scrolling table never clips them.
import React from "react";
import { createPortal } from "react-dom";
import { useLang } from "./i18n";
import { menuKeyNav } from "./menuKeys";
import { UiIcon } from "./appMenu";
import { TABLE_COLOR_PRESETS, type TableSort } from "./tableView";

function usePopover(width: number, align: "start" | "end" = "start") {
  const [open, setOpen] = React.useState(false);
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const popRef = React.useRef<HTMLDivElement>(null);

  const place = React.useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const rtl = document.documentElement.dir === "rtl";
    const atEnd = (align === "end") !== rtl;
    let left = atEnd ? r.right - width : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    setPos({ top: r.bottom + 6, left });
  }, [width, align]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const tgt = e.target as Node;
      if (popRef.current?.contains(tgt) || btnRef.current?.contains(tgt)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btnRef.current?.focus(); }
    };
    const onMove = (e: Event) => { if (!popRef.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    requestAnimationFrame(() => {
      const pop = popRef.current;
      (pop?.querySelector<HTMLElement>('[role="menuitemradio"].is-active') ?? pop?.querySelector<HTMLElement>(".app-menu-item:not(:disabled), button"))?.focus();
    });
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const toggle = () => { if (!open) place(); setOpen((o) => !o); };
  const close = () => { setOpen(false); btnRef.current?.focus(); };
  return { open, pos, btnRef, popRef, toggle, close };
}

const Arrow = ({ dir }: { dir: "asc" | "desc" }) => (
  <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === "asc" ? <path d="M12 19V5M5 12l7-7 7 7" /> : <path d="M12 5v14M19 12l-7 7-7-7" />}
  </svg>
);

const Check = () => (
  <svg className="tt-check" width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
);

/** Find box: filters the table's records as you type. Esc clears it. */
export const TableFind: React.FC<{
  value: string;
  onChange: (v: string) => void;
  shown: number;
  total: number;
}> = ({ value, onChange, shown, total }) => {
  const { t } = useLang();
  const active = value.trim().length > 0;
  return (
    <label className={`tt-find${active ? " is-active" : ""}`}>
      <UiIcon name="search" size={14} />
      <input
        type="search"
        value={value}
        data-testid="table-find"
        placeholder={t("tv.find")}
        aria-label={t("tv.find")}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.preventDefault(); e.stopPropagation(); onChange(""); } }}
      />
      {active && (
        <>
          <span className="tt-count" data-testid="table-find-count" aria-live="polite">
            {t("tv.count").replace("{n}", String(shown)).replace("{m}", String(total))}
          </span>
          <button type="button" className="tt-clear" title={t("tv.clear")} aria-label={t("tv.clear")} onClick={() => onChange("")}>
            <UiIcon name="x" size={12} />
          </button>
        </>
      )}
    </label>
  );
};

const ShowItem = ({ on, label, hint, onClick, testId }: { on: boolean; label: string; hint: string; onClick: () => void; testId: string }) => (
  <button type="button" role="menuitemcheckbox" aria-checked={on} data-testid={testId}
    className={`app-menu-item tt-item${on ? " is-active" : ""}`} onClick={onClick}>
    <span className="tt-box" aria-hidden="true">{on && <Check />}</span>
    <span className="tt-text"><span>{label}</span><small>{hint}</small></span>
  </button>
);

/** "Show" menu: turn the Assets and Description columns on or off. */
export const TableShowMenu: React.FC<{
  assets: boolean;
  description: boolean;
  onToggleAssets: () => void;
  onToggleDescription: () => void;
}> = ({ assets, description, onToggleAssets, onToggleDescription }) => {
  const { t } = useLang();
  const { open, pos, btnRef, popRef, toggle } = usePopover(240, "end");
  const hiddenCount = (assets ? 0 : 1) + (description ? 0 : 1);
  return (
    <>
      <button ref={btnRef} type="button" className="tt-btn" aria-haspopup="menu" aria-expanded={open}
        data-testid="table-show" title={t("tv.showTip")} onClick={toggle}>
        <UiIcon name={hiddenCount ? "eyeOff" : "eye"} size={15} />
        <span>{t("tv.show")}</span>
        {hiddenCount > 0 && <span className="tt-badge">{t("tv.hiddenN").replace("{n}", String(hiddenCount))}</span>}
        <UiIcon name="chevronDown" size={12} />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="app-menu tt-menu" role="menu" onKeyDown={(e) => menuKeyNav(e)}
          style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto", width: 240, zIndex: 4000 }}>
          <div className="app-menu-heading">{t("tv.columns")}</div>
          <ShowItem on={assets} label={t("nav.assets")} hint={t("table.assetsTip")} onClick={onToggleAssets} testId="table-show-assets" />
          <ShowItem on={description} label={t("tv.description")} hint={t("table.descTip")} onClick={onToggleDescription} testId="table-show-description" />
        </div>,
        document.body,
      )}
    </>
  );
};

/** Labelled colour dot that opens preset swatches plus a custom colour picker. */
export const TableColorButton: React.FC<{ color: string; onChange: (c: string) => void }> = ({ color, onChange }) => {
  const { t } = useLang();
  const { open, pos, btnRef, popRef, toggle, close } = usePopover(216, "end");
  const lc = (color || "").toLowerCase();
  return (
    <>
      <button ref={btnRef} type="button" className="tt-btn tt-color" aria-haspopup="dialog" aria-expanded={open}
        data-testid="table-color" title={t("table.color")} aria-label={t("table.color")} onClick={toggle}>
        <span className="tt-dot" style={{ background: color }} />
        <span className="tt-color-label">{t("tv.colour")}</span>
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="app-menu tt-swatches" role="dialog" aria-label={t("table.color")}
          style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto", width: 216, zIndex: 4000 }}>
          <div className="app-menu-heading">{t("table.color")}</div>
          <div className="tt-grid">
            {TABLE_COLOR_PRESETS.map((c) => (
              <button key={c} type="button" className={`tt-swatch${lc === c ? " is-on" : ""}`} style={{ background: c }}
                aria-label={c} aria-pressed={lc === c} data-testid="table-color-swatch"
                onClick={() => { onChange(c); close(); }} />
            ))}
          </div>
          <label className="tt-custom">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#888888"} onChange={(e) => onChange(e.target.value)} />
            <span>{t("tv.customColour")}</span>
          </label>
        </div>,
        document.body,
      )}
    </>
  );
};

/** Column header ⋯ menu: sort the view by this column, or delete the column. */
export const ColumnMenuButton: React.FC<{
  label: string;
  sort: TableSort["dir"] | null;
  canDelete: boolean;
  onSort: (dir: TableSort["dir"] | null) => void;
  onDelete: () => void;
}> = ({ label, sort, canDelete, onSort, onDelete }) => {
  const { t } = useLang();
  const { open, pos, btnRef, popRef, toggle, close } = usePopover(220, "end");
  const run = (fn: () => void) => { close(); fn(); };
  return (
    <>
      <button ref={btnRef} type="button" className="tt-colbtn" aria-haspopup="menu" aria-expanded={open}
        data-testid="column-menu" title={t("tv.columnMenu").replace("{c}", label)} aria-label={t("tv.columnMenu").replace("{c}", label)}
        onClick={(e) => { e.stopPropagation(); toggle(); }}>
        <UiIcon name="more" size={14} />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="app-menu tt-menu" role="menu" onKeyDown={(e) => menuKeyNav(e)}
          style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto", width: 220, zIndex: 4000 }}>
          <div className="app-menu-heading">{label}</div>
          <button type="button" role="menuitemradio" aria-checked={sort === "asc"} className={`app-menu-item${sort === "asc" ? " is-active" : ""}`}
            onClick={() => run(() => onSort("asc"))}>
            <Arrow dir="asc" /><span className="tt-grow">{t("tv.sortAsc")}</span>{sort === "asc" && <Check />}
          </button>
          <button type="button" role="menuitemradio" aria-checked={sort === "desc"} className={`app-menu-item${sort === "desc" ? " is-active" : ""}`}
            onClick={() => run(() => onSort("desc"))}>
            <Arrow dir="desc" /><span className="tt-grow">{t("tv.sortDesc")}</span>{sort === "desc" && <Check />}
          </button>
          {sort && (
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => run(() => onSort(null))}>
              <UiIcon name="x" size={15} /><span className="tt-grow">{t("tv.clearSort")}</span>
            </button>
          )}
          {canDelete && (
            <>
              <div className="app-menu-sep" />
              <button type="button" role="menuitem" className="app-menu-item is-danger" data-testid="column-delete" onClick={() => run(onDelete)}>
                <UiIcon name="trash" size={15} /><span className="tt-grow">{t("table.deleteColumn")}</span>
              </button>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
};

/** Small arrow beside a sorted column's name; clicking it clears the sort. */
export const SortMark: React.FC<{ dir: TableSort["dir"]; onClear: () => void }> = ({ dir, onClear }) => {
  const { t } = useLang();
  return (
    <button type="button" className="tt-sortmark" data-testid="column-sorted" data-dir={dir}
      title={t("tv.clearSort")} aria-label={t("tv.clearSort")} onClick={(e) => { e.stopPropagation(); onClear(); }}>
      <Arrow dir={dir} />
    </button>
  );
};

/** A toolbar choice (filter, grouping) as an app-menu instead of the browser's own dropdown. */
export const ToolbarSelect: React.FC<{
  label: string; // named in the tooltip and for screen readers
  showLabel?: boolean; // also written before the value
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  testId?: string;
}> = ({ label, showLabel, value, options, onChange, testId }) => {
  const { open, pos, btnRef, popRef, toggle, close } = usePopover(220);
  const current = options.find((o) => o.value === value) ?? options[0];
  return (
    <>
      <button ref={btnRef} type="button" className="tt-btn" aria-haspopup="menu" aria-expanded={open}
        title={label} aria-label={`${label}: ${current?.label ?? ""}`} data-testid={testId} onClick={toggle}>
        {showLabel && <span className="ts-label">{label}</span>}
        <span className="ts-value" dir="auto">{current?.label}</span>
        <UiIcon name="chevronDown" size={12} />
      </button>
      {open && pos && createPortal(
        <div ref={popRef} className="app-menu ts-menu" role="menu" aria-label={label} onKeyDown={(e) => menuKeyNav(e)}
          style={{ position: "fixed", top: pos.top, left: pos.left, right: "auto", width: 220, zIndex: 4000 }}>
          {options.map((o) => (
            <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value}
              className={`app-menu-item${o.value === value ? " is-active" : ""}`} onClick={() => { close(); onChange(o.value); }}>
              <span className="tt-grow" dir="auto">{o.label}</span>{o.value === value && <Check />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
};
