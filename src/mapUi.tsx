// Shared UI pieces for the world map toolbar: stroke icons, an icon tool button with a
// tooltip (label + shortcut), and a searchable picker popover used to choose what a new
// pin points at. Styles live in index.css under "World map toolbar" (wm-* classes).
import React, { useEffect, useMemo, useRef, useState } from "react";

type IconName =
  | "select" | "docPin" | "recordPin" | "text" | "measure" | "list" | "eye" | "player"
  | "fog" | "fit" | "search" | "chevron" | "close" | "check" | "file" | "database"
  | "lasso" | "brush" | "cover" | "undo" | "plus" | "minus";

const P: Record<IconName, React.ReactNode> = {
  select: <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z" />,
  docPin: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h5" />
      <path d="M14 2v4a2 2 0 0 0 2 2h4v2" />
      <path d="M8 9h2M8 13h4" />
      <path d="M21 17.5c0 2.6-3.2 5-3.9 5.5a.6.6 0 0 1-.7 0c-.7-.5-3.9-2.9-3.9-5.5a4.25 4.25 0 0 1 8.5 0" />
      <circle cx="16.75" cy="17.5" r="1.2" />
    </>
  ),
  recordPin: (
    <>
      <ellipse cx="10" cy="5" rx="7" ry="2.5" />
      <path d="M3 5v12c0 1.2 2.6 2.2 6 2.45" />
      <path d="M3 11c0 1.3 3 2.4 6.5 2.5" />
      <path d="M17 5v3" />
      <path d="M21 17.5c0 2.6-3.2 5-3.9 5.5a.6.6 0 0 1-.7 0c-.7-.5-3.9-2.9-3.9-5.5a4.25 4.25 0 0 1 8.5 0" />
      <circle cx="16.75" cy="17.5" r="1.2" />
    </>
  ),
  text: <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  measure: (
    <>
      <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" />
      <path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2" />
    </>
  ),
  list: <path d="M3 6h.01M3 12h.01M3 18h.01M8 6h13M8 12h13M8 18h13" />,
  eye: (
    <>
      <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  player: <path d="M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3M7 21l5-5 5 5M10 7.5v5l4-2.5z" />,
  fog: <path d="M17.5 15H9a6 6 0 1 1 5.75-7.7h1.75a3.85 3.85 0 1 1 1 7.6ZM4 19h10M8 22h12" />,
  fit: <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  check: <path d="M20 6 9 17l-5-5" />,
  file: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
      <path d="M14 2v6h6M8 13h8M8 17h5" />
    </>
  ),
  lasso: (
    <>
      <path d="M7 22a5 5 0 0 1-2-4" />
      <path d="M3.3 14A6.8 6.8 0 0 1 2 10c0-4.4 4.5-8 10-8s10 3.6 10 8-4.5 8-10 8a12 12 0 0 1-5-1" />
      <circle cx="5" cy="16" r="2" />
    </>
  ),
  brush: (
    <>
      <path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08" />
      <path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z" />
    </>
  ),
  cover: (
    <>
      <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
      <path d="M22 21H7M5 11l9 9" />
    </>
  ),
  undo: <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  database: (
    <>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0" />
    </>
  ),
};

export const MapIcon: React.FC<{ name: IconName; size?: number; style?: React.CSSProperties }> = ({ name, size = 16, style }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
    {P[name]}
  </svg>
);

// Tooltip that hangs under its anchor: a label and, optionally, a keyboard shortcut.
export const Tip: React.FC<{ label: string; keys?: string; align?: "center" | "start" | "end" }> = ({ label, keys, align = "center" }) => (
  <span className={`wm-tip wm-tip-${align}`} role="tooltip">
    {label}
    {keys && <kbd>{keys}</kbd>}
  </span>
);

export const ToolButton: React.FC<{
  icon: IconName;
  label: string;
  keys?: string;
  active?: boolean;
  onClick: () => void;
  children?: React.ReactNode;
  tipAlign?: "center" | "start" | "end";
}> = ({ icon, label, keys, active, onClick, children, tipAlign }) => (
  <button type="button" className={`wm-tool${active ? " is-active" : ""}`} aria-pressed={active} aria-label={label} onClick={onClick}>
    <MapIcon name={icon} size={17} />
    {children}
    <Tip label={label} keys={keys} align={tipAlign} />
  </button>
);

export interface PickerItem {
  id: string;
  label: string;
  sub?: string; // secondary text (folder path, table name)
  group?: string; // filter key (table id)
  color?: string; // dot / avatar colour
  tag?: string; // small right-hand tag, e.g. "On map"
}

// Searchable list popover: type to filter, arrows to move, Enter to pick, Esc to close.
export const PickerPopover: React.FC<{
  title: string;
  icon: IconName;
  placeholder: string;
  items: PickerItem[];
  filters?: { id: string; label: string; color?: string }[];
  allLabel?: string;
  emptyText: string;
  noMatchText: string;
  footer: string;
  onPick: (item: PickerItem) => void;
  onClose: () => void;
}> = ({ title, icon, placeholder, items, filters, allLabel, emptyText, noMatchText, footer, onPick, onClose }) => {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("");
  const [hi, setHi] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((it) => (!filter || it.group === filter) && (!s || it.label.toLowerCase().includes(s) || (it.sub ?? "").toLowerCase().includes(s)));
  }, [items, q, filter]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hi]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); const it = shown[hi]; if (it) onPick(it); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); }
  };
  return (
    <>
      <div className="wm-scrim" onMouseDown={onClose} />
      <div className="wm-popover wm-picker" role="dialog" aria-label={title} onKeyDown={onKey} onMouseDown={(e) => e.stopPropagation()}>
        <div className="wm-picker-head">
          <MapIcon name={icon} size={15} style={{ color: "var(--accent)" }} />
          <span>{title}</span>
        </div>
        <label className="wm-search">
          <MapIcon name="search" size={15} />
          <input autoFocus value={q} placeholder={placeholder} onChange={(e) => { setQ(e.target.value); setHi(0); }} />
        </label>
        {filters && filters.length > 1 && (
          <div className="wm-chips">
            <button type="button" className={`wm-chip${filter === "" ? " is-active" : ""}`} onClick={() => { setFilter(""); setHi(0); }}>{allLabel}</button>
            {filters.map((f) => (
              <button key={f.id} type="button" className={`wm-chip${filter === f.id ? " is-active" : ""}`} onClick={() => { setFilter(filter === f.id ? "" : f.id); setHi(0); }}>
                {f.color && <span className="wm-dot" style={{ background: f.color }} />}
                {f.label}
              </button>
            ))}
          </div>
        )}
        <div className="wm-picker-list" ref={listRef}>
          {items.length === 0 && <div className="wm-empty">{emptyText}</div>}
          {items.length > 0 && shown.length === 0 && <div className="wm-empty">{noMatchText}</div>}
          {shown.map((it, i) => (
            <button
              key={it.id}
              type="button"
              data-idx={i}
              className={`wm-option${i === hi ? " is-hi" : ""}`}
              onMouseMove={() => setHi(i)}
              onClick={() => onPick(it)}
            >
              <span className="wm-avatar" style={it.color ? { background: it.color } : undefined}>
                {it.color ? (it.label.trim()[0] ?? "?").toUpperCase() : <MapIcon name="file" size={14} />}
              </span>
              <span className="wm-option-text">
                <span className="wm-option-label">{it.label}</span>
                {it.sub && <span className="wm-option-sub">{it.sub}</span>}
              </span>
              {it.tag && <span className="wm-tag">{it.tag}</span>}
            </button>
          ))}
        </div>
        <div className="wm-picker-foot">{footer}</div>
      </div>
    </>
  );
};

// Dropdown menu (View menu). Items are buttons with an icon, label, hint and optional shortcut.
export const MenuItem: React.FC<{ icon: IconName; label: string; hint?: string; keys?: string; on?: string; onClick: () => void }> = ({ icon, label, hint, keys, on, onClick }) => (
  <button type="button" className="wm-menu-item" role="menuitem" onClick={onClick}>
    <MapIcon name={icon} size={16} />
    <span className="wm-option-text">
      <span className="wm-option-label">
        {label}
        {on && <span className="wm-on">{on}</span>}
      </span>
      {hint && <span className="wm-option-sub wm-wrap">{hint}</span>}
    </span>
    {keys && <kbd>{keys}</kbd>}
  </button>
);
