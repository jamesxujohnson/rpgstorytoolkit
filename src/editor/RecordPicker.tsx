// The one record picker used everywhere text links to a record: "/" in documents,
// record descriptions and condition lines, the editor's Link button / Ctrl+L on a
// selection, and "Change…" on a link chip. Table tabs, recent and "used here"
// records, grouped results, search over name / ID / table / summary, and "Create …"
// when nothing matches. Logic: recordPickerLogic.ts. Styles: .rpk-* in index.css.
import React from "react";
import { createPortal } from "react-dom";
import { useLang } from "../i18n";
import {
  cycleTab, isSelectable, pickerRows, recKey,
  type PickerRecord, type PickerRow, type PickerTable,
} from "./recordPickerLogic";

export type PickerAnchor = { left: number; top: number; bottom: number };

/** Lets the editor (which keeps the keyboard focus in "/" mode) drive the picker. */
export type PickerHandle = { key: (e: { key: string; shiftKey?: boolean; preventDefault?: () => void }) => boolean };

/** App-wide hooks: create a record from the picker, and resolve a record's icon. */
export type LinkPickerServices = {
  createRecord?: (collectionId: string, name: string) => PickerRecord | null;
  iconUrl?: (rec: PickerRecord) => string | null | undefined;
  /** Every table in the project (so empty ones show as tabs and can be created in). */
  tables?: PickerTable[];
};
export const LinkPickerContext = React.createContext<LinkPickerServices>({});

type Props = {
  anchor: PickerAnchor;
  records: PickerRecord[];
  tables: PickerTable[];
  /** "/" mode: the editor owns the text and passes the query. Omit to show a search box. */
  query?: string;
  initialQuery?: string;
  title?: React.ReactNode;
  recent?: string[];
  context?: string[];
  suggest?: string[];
  onPick: (rec: PickerRecord, opts: { open: boolean }) => void;
  onClose: () => void;
  handleRef?: React.MutableRefObject<PickerHandle | null>;
  /** "/" mode: Esc leaves the typed text alone. */
  slash?: boolean;
};

const W = 392;
const MAX_H = 420;

const initial = (s: string) => (s.trim()[0] ?? "?").toUpperCase();

export const RecordAvatar: React.FC<{ rec: Pick<PickerRecord, "label" | "color">; url?: string | null; size?: number }> = ({ rec, url, size = 26 }) => (
  <span className="rpk-av" style={{ width: size, height: size, ["--c" as string]: rec.color || "var(--accent)", fontSize: Math.round(size * 0.46) }} aria-hidden="true">
    {url ? <img src={url} alt="" /> : initial(rec.label)}
  </span>
);

const RecordPicker: React.FC<Props> = ({ anchor, records, tables: ownTables, query: slashQuery, initialQuery = "", title, recent, context, suggest, onPick, onClose, handleRef, slash }) => {
  const { t } = useLang();
  const svc = React.useContext(LinkPickerContext);
  const searchMode = slashQuery === undefined;
  const tables = svc.tables?.length ? svc.tables : ownTables;
  const [ownQuery, setOwnQuery] = React.useState(initialQuery);
  const query = searchMode ? ownQuery : slashQuery!;
  const [tab, setTab] = React.useState("all");
  const [active, setActive] = React.useState(0);
  const boxRef = React.useRef<HTMLDivElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = React.useState<{ left: number; top: number; maxH: number; up: boolean } | null>(null);

  const { rows, counts, total } = React.useMemo(
    () => pickerRows({ records, tables, query, tab, recent, context, suggest, canCreate: !!svc.createRecord }),
    [records, tables, query, tab, recent, context, suggest, svc.createRecord]
  );
  const selectable = React.useMemo(() => rows.map((r, i) => (isSelectable(r) ? i : -1)).filter((i) => i >= 0), [rows]);
  React.useEffect(() => { setActive(0); }, [query, tab]);
  const activeRow = rows[selectable[Math.min(active, selectable.length - 1)] ?? -1];

  // Keep the active row in view.
  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(".rpk-row.is-on");
    el?.scrollIntoView({ block: "nearest" });
  }, [active, rows]);

  // Stay on screen: below the caret, or above it when there's no room; never past an edge.
  React.useLayoutEffect(() => {
    const vw = window.innerWidth, vh = window.innerHeight, pad = 8;
    const width = Math.min(W, vw - pad * 2);
    const left = Math.max(pad, Math.min(anchor.left - 14, vw - width - pad));
    const below = vh - anchor.bottom - pad - 6;
    const above = anchor.top - pad - 6;
    const up = below < 260 && above > below;
    const maxH = Math.max(160, Math.min(MAX_H, up ? above : below));
    setPos({ left, top: up ? anchor.top - 6 : anchor.bottom + 6, maxH, up });
  }, [anchor.left, anchor.top, anchor.bottom]);

  const choose = (row: PickerRow | undefined, open = false) => {
    if (!row) return;
    if (row.kind === "rec") onPick(row.rec, { open });
    else if (row.kind === "more") setTab(row.table.id);
    else if (row.kind === "create") {
      const rec = svc.createRecord?.(row.table.id, row.name);
      if (rec) onPick(rec, { open });
    }
  };

  const onKey = (e: { key: string; shiftKey?: boolean; preventDefault?: () => void }): boolean => {
    const n = selectable.length;
    switch (e.key) {
      case "ArrowDown": e.preventDefault?.(); setActive((a) => (n ? (a + 1) % n : 0)); return true;
      case "ArrowUp": e.preventDefault?.(); setActive((a) => (n ? (a - 1 + n) % n : 0)); return true;
      case "Tab": e.preventDefault?.(); setTab((tb) => cycleTab(tables, tb, e.shiftKey ? -1 : 1)); return true;
      case "Enter":
        if (!activeRow) return false;
        e.preventDefault?.(); choose(activeRow, !!e.shiftKey); return true;
      case "Escape": e.preventDefault?.(); onClose(); return true;
      default: return false;
    }
  };
  const onKeyRef = React.useRef(onKey);
  onKeyRef.current = onKey;
  React.useEffect(() => {
    if (!handleRef) return;
    handleRef.current = { key: (e) => onKeyRef.current(e) };
    return () => { handleRef.current = null; };
  }, [handleRef]);

  // Close on a click outside.
  React.useEffect(() => {
    const down = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) onClose(); };
    const id = window.setTimeout(() => document.addEventListener("mousedown", down), 0);
    return () => { window.clearTimeout(id); document.removeEventListener("mousedown", down); };
  }, [onClose]);

  const headLabel = (r: Extract<PickerRow, { kind: "head" }>) =>
    r.group === "recent" ? t("pick.recent") : r.group === "context" ? t("pick.usedHere") : r.group === "suggested" ? t("pick.suggested") : r.table?.name ?? "";

  const name = (r: PickerRecord, match?: [number, number]) =>
    match ? <>{r.label.slice(0, match[0])}<mark>{r.label.slice(match[0], match[1])}</mark>{r.label.slice(match[1])}</> : r.label;

  if (!pos) return null;
  const selIndex = selectable[Math.min(active, selectable.length - 1)];
  const exactNone = query.trim() && !rows.some((r) => r.kind === "rec");

  return createPortal(
    <div
      ref={boxRef}
      className={"rpk" + (pos.up ? " is-up" : "")}
      role="dialog"
      aria-label={t("pick.title")}
      data-slash-menu="1"
      data-testid="record-picker"
      style={{ left: pos.left, top: pos.top, width: Math.min(W, window.innerWidth - 16), maxHeight: pos.maxH }}
      onMouseDown={(e) => { if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault(); }}
    >
      {title && <div className="rpk-title">{title}</div>}
      {searchMode && (
        <div className="rpk-search">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            autoFocus
            value={ownQuery}
            placeholder={t("pick.search")}
            aria-label={t("pick.search")}
            data-testid="record-picker-search"
            onChange={(e) => setOwnQuery(e.target.value)}
            onKeyDown={(e) => { if (onKey(e)) e.stopPropagation(); }}
          />
        </div>
      )}
      <div className="rpk-tabs" role="tablist" aria-label={t("pick.tables")}>
        <button type="button" role="tab" aria-selected={tab === "all"} className={"rpk-tab" + (tab === "all" ? " is-on" : "")} onClick={() => setTab("all")}>
          {t("pick.all")} <small>{query.trim() ? Object.values(counts).reduce((s, n) => s + n, 0) : total}</small>
        </button>
        {tables.map((tb) => (
          <button key={tb.id} type="button" role="tab" aria-selected={tab === tb.id} className={"rpk-tab" + (tab === tb.id ? " is-on" : "")} onClick={() => setTab(tb.id)} style={{ ["--c" as string]: tb.color || "var(--accent)" }}>
            <i aria-hidden="true" />{tb.name} <small>{counts[tb.id] ?? 0}</small>
          </button>
        ))}
      </div>
      <div className="rpk-list" ref={listRef} role="listbox" aria-label={t("pick.title")}>
        {exactNone && <div className="rpk-head">{t("pick.noneCreate").replace("{q}", query.trim())}</div>}
        {!rows.length && <div className="rpk-empty">{query.trim() ? t("pick.none") : t("pick.noRecords")}</div>}
        {rows.map((r, i) => {
          if (r.kind === "head") {
            return (
              <div key={r.key} className="rpk-head">
                <span>{headLabel(r)}</span>
                {r.count != null && <span>{r.count}</span>}
              </div>
            );
          }
          const on = i === selIndex;
          const common = {
            role: "option",
            "aria-selected": on,
            className: "rpk-row" + (on ? " is-on" : "") + (r.kind !== "rec" ? " rpk-act" : ""),
            onMouseMove: () => { const k = selectable.indexOf(i); if (k >= 0 && k !== active) setActive(k); },
            onClick: (e: React.MouseEvent) => choose(r, e.shiftKey),
          };
          if (r.kind === "more") {
            return <div key={r.key} {...common} data-testid="record-picker-more"><span className="rpk-plus" aria-hidden="true">⋯</span><span className="rpk-main">{t("pick.showAll").replace("{n}", String(r.count)).replace("{table}", r.table.name)}</span><kbd>Tab</kbd></div>;
          }
          if (r.kind === "create") {
            return (
              <div key={r.key} {...common} data-testid="record-picker-create" style={{ ["--c" as string]: r.table.color || "var(--accent)" }}>
                <span className="rpk-plus" aria-hidden="true">+</span>
                <span className="rpk-main">
                  <span className="rpk-name">{t("pick.create").replace("{q}", r.name).replace("{table}", r.table.name)}</span>
                  {r.suggested && <span className="rpk-sub">{t("pick.suggestedTable")}</span>}
                </span>
              </div>
            );
          }
          const rec = r.rec;
          return (
            <div key={r.key} {...common} data-testid="record-picker-option" style={{ ["--c" as string]: rec.color || "var(--accent)" }}>
              <RecordAvatar rec={rec} url={svc.iconUrl?.(rec)} />
              <span className="rpk-main">
                <span className="rpk-name" dir="auto">{name(rec, r.match)}</span>
                <span className="rpk-sub" dir="auto">{rec.collectionName}{rec.summary ? ` · ${rec.summary}` : ""}</span>
              </span>
              {rec.displayId && rec.displayId !== rec.label && <span className="rpk-id" dir="ltr">{rec.displayId}</span>}
            </div>
          );
        })}
      </div>
      <div className="rpk-foot" aria-hidden="true">
        <span><kbd>↑↓</kbd>{t("pick.kChoose")}</span>
        <span><kbd>Tab</kbd>{t("pick.kTable")}</span>
        <span><kbd>↵</kbd>{t("pick.kLink")}</span>
        <span><kbd>Esc</kbd>{slash ? t("pick.kKeep") : t("pick.kClose")}</span>
      </div>
    </div>,
    document.body
  );
};

export default RecordPicker;
export { recKey };
