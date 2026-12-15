// Ctrl/⌘+K: jump to any document, table, record or condition by typing part of its name.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "./i18n";
import { UiIcon, type UiIconName } from "./appMenu";

export interface QuickItem {
  key: string;
  group: "doc" | "table" | "record" | "cond";
  label: string;
  /** Second line: folder path, table name, … */
  sub?: string;
  /** Extra text that matches but isn't shown (e.g. a record's ID). */
  also?: string;
  color?: string;
  onOpen: () => void;
  /** Open it in the second pane (Open beside). */
  onOpenBeside?: () => void;
}

const GROUP_ICON: Record<QuickItem["group"], UiIconName> = { doc: "file", table: "table", record: "grid", cond: "conditions" };

/** Rank: label starts with the query > a word in it does > anywhere > only in sub/also. */
export function rankQuickItems(items: QuickItem[], query: string, limit = 60): QuickItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.filter((i) => i.group !== "record").slice(0, limit);
  const scored: { it: QuickItem; s: number }[] = [];
  for (const it of items) {
    const l = it.label.toLowerCase();
    const extra = `${it.sub ?? ""} ${it.also ?? ""}`.toLowerCase();
    let sc = -1;
    if (l === q) sc = 0;
    else if (l.startsWith(q)) sc = 1;
    else if (l.split(/[\s_\-:/]+/).some((w) => w.startsWith(q))) sc = 2;
    else if (l.includes(q)) sc = 3;
    else if (extra.includes(q)) sc = 4;
    if (sc >= 0) scored.push({ it, s: sc });
  }
  scored.sort((a, b) => a.s - b.s || a.it.label.localeCompare(b.it.label));
  return scored.slice(0, limit).map((x) => x.it);
}

// `beside`: picked items open in the second pane (View → Open beside…, Ctrl/⌘+\).
// Otherwise Alt+Enter or Alt+click opens the highlighted item beside.
export const QuickOpen: React.FC<{ items: QuickItem[]; onClose: () => void; beside?: boolean }> = ({ items, onClose, beside }) => {
  const { t } = useLang();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => rankQuickItems(items, q), [items, q]);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const open = (it?: QuickItem, alt = false) => {
    if (!it) return;
    onClose();
    if ((beside || alt) && it.onOpenBeside) it.onOpenBeside();
    else it.onOpen();
  };
  const groupLabel: Record<QuickItem["group"], string> = { doc: t("qo.doc"), table: t("qo.table"), record: t("qo.record"), cond: t("qo.cond") };

  return createPortal(
    <div className="qo-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"qo" + (beside ? " is-beside" : "")} role="dialog" aria-label={beside ? t("beside.openMenu") : t("qo.placeholder")} data-testid="quick-open">
        <div className="qo-input">
          <UiIcon name="search" size={17} />
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); }} placeholder={beside ? t("beside.pickPlaceholder") : t("qo.placeholderLong")}
            role="combobox" aria-expanded="true" aria-controls="qo-list"
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); onClose(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); open(results[active], e.altKey); }
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="qo-list" id="qo-list" role="listbox" ref={listRef}>
          {results.length === 0 && <div className="qo-empty">{t("qo.none")}</div>}
          {results.map((it, i) => {
            return (
              <React.Fragment key={it.key}>
                <div role="option" aria-selected={i === active} data-idx={i} className={"qo-item" + (i === active ? " is-active" : "")}
                  onMouseMove={() => setActive(i)} onClick={(e) => open(it, e.altKey)}>
                  {it.color ? <span className="qo-dot" style={{ background: it.color }} /> : <UiIcon name={GROUP_ICON[it.group]} size={15} />}
                  <span className="qo-label" dir="auto">{it.label}</span>
                  {it.sub && <span className="qo-sub" dir="auto">{it.sub}</span>}
                  <span className="qo-kind">{groupLabel[it.group]}</span>
                </div>
              </React.Fragment>
            );
          })}
        </div>
        <div className="qo-foot"><span><kbd>↑</kbd><kbd>↓</kbd> {t("qo.move")}</span><span><kbd>Enter</kbd> {beside ? t("beside.open") : t("qo.open")}</span>{!beside && <span><kbd>Alt</kbd><kbd>Enter</kbd> {t("beside.open")}</span>}</div>
      </div>
    </div>,
    document.body,
  );
};
