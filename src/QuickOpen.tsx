// Ctrl/⌘+K: jump to any document, table, record or condition by typing part of its name, or
// find words inside documents, records and condition lines (projectSearch.ts) and go there.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLang } from "./i18n";
import { UiIcon, type UiIconName } from "./appMenu";
import type { Project } from "./types";
import { collectTextSources, foldText, markParts, queryTerms, searchText, snippetAround, type TextHit, type TextTarget } from "./projectSearch";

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
  const q = foldText(query.trim());
  if (!q) return items.filter((i) => i.group !== "record").slice(0, limit);
  const scored: { it: QuickItem; s: number }[] = [];
  for (const it of items) {
    const l = foldText(it.label);
    const extra = foldText(`${it.sub ?? ""} ${it.also ?? ""}`);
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

const TEXT_ICON: Record<TextTarget["kind"], UiIconName> = { doc: "file", record: "grid", line: "conditions" };
// With text results below, names stop here until "Show all"; each document, record or
// condition shows a few passages, then a row that opens up the rest.
const MAX_NAMES = 6;
const MAX_PER_GROUP = 3;
const MAX_TEXT_ROWS = 200;

type Row =
  | { kind: "item"; key: string; it: QuickItem }
  | { kind: "names"; key: string; n: number }
  | { kind: "hit"; key: string; hit: TextHit }
  | { kind: "more"; key: string; group: string; title: string; n: number };

// `beside`: picked items open in the second pane (View → Open beside…, Ctrl/⌘+\).
// Otherwise Alt+Enter or Alt+click opens the highlighted item beside.
export const QuickOpen: React.FC<{
  items: QuickItem[];
  project: Project;
  onClose: () => void;
  /** Something was opened by name, not from the text results. */
  onPickName?: () => void;
  onOpenHit: (hit: TextHit, query: string, beside: boolean) => void;
  /** Shown selected, so typing replaces it: the last search, or the text selected in the editor. */
  initialQuery?: string;
  /** Group of the page the focused pane already shows (left out when picking one to open beside). */
  hiddenGroup?: string;
  beside?: boolean;
}> = ({ items, project, onClose, onPickName, onOpenHit, initialQuery = "", hiddenGroup, beside }) => {
  const { t } = useLang();
  const [q, setQ] = useState(initialQuery);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const untitled = t("common.untitled");
  const sources = useMemo(() => collectTextSources(project, untitled), [project, untitled]);
  const names = useMemo(() => rankQuickItems(items, q), [items, q]);
  const groups = useMemo(() => searchText(sources, q).filter((g) => g.group !== hiddenGroup), [sources, q, hiddenGroup]);
  const terms = useMemo(() => queryTerms(q), [q]);
  const total = useMemo(() => groups.reduce((n, g) => n + g.hits.length, 0), [groups]);

  const { rows, firstText } = useMemo(() => {
    const out: Row[] = [];
    const cut = total > 0 && names.length > MAX_NAMES + 1 && !expanded.has("names");
    for (const it of cut ? names.slice(0, MAX_NAMES) : names) out.push({ kind: "item", key: it.key, it });
    if (cut) out.push({ kind: "names", key: "names", n: names.length });
    const start = out.length;
    for (const g of groups) {
      if (out.length - start >= MAX_TEXT_ROWS) break;
      // Never hide a single passage behind a "1 more" row.
      const all = expanded.has(g.group) || g.hits.length <= MAX_PER_GROUP + 1;
      const shown = all ? g.hits.slice(0, MAX_TEXT_ROWS) : g.hits.slice(0, MAX_PER_GROUP);
      for (const hit of shown) out.push({ kind: "hit", key: hit.key, hit });
      if (!all) out.push({ kind: "more", key: "more:" + g.group, group: g.group, title: g.title, n: g.hits.length - shown.length });
    }
    return { rows: out, firstText: start };
  }, [names, groups, total, expanded]);

  useEffect(() => { inputRef.current?.focus(); inputRef.current?.select(); }, []);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const open = (row?: Row, alt = false) => {
    if (!row) return;
    if (row.kind === "names" || row.kind === "more") {
      const g = row.kind === "names" ? "names" : row.group;
      setExpanded((prev) => new Set(prev).add(g));
      inputRef.current?.focus();
      return;
    }
    onClose();
    const aside = !!beside || alt;
    if (row.kind === "hit") { onOpenHit(row.hit, q.trim(), aside); return; }
    onPickName?.();
    if (aside && row.it.onOpenBeside) row.it.onOpenBeside();
    else row.it.onOpen();
  };
  const groupLabel: Record<QuickItem["group"], string> = { doc: t("qo.doc"), table: t("qo.table"), record: t("qo.record"), cond: t("qo.cond") };

  const renderRow = (row: Row) => {
    if (row.kind === "item") {
      const it = row.it;
      return (<>
        {it.color ? <span className="qo-dot" style={{ background: it.color }} /> : <UiIcon name={GROUP_ICON[it.group]} size={15} />}
        <span className="qo-label" dir="auto">{it.label}</span>
        {it.sub && <span className="qo-sub" dir="auto">{it.sub}</span>}
        <span className="qo-kind">{groupLabel[it.group]}</span>
      </>);
    }
    if (row.kind === "hit") {
      const { source: s, at, len } = row.hit;
      return (<>
        {s.color ? <span className="qo-dot" style={{ background: s.color }} /> : <UiIcon name={TEXT_ICON[s.target.kind]} size={15} />}
        <span className="qo-hit">
          <span className="qo-snip" dir="auto">
            {markParts(snippetAround(s.text, at, len), terms).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <React.Fragment key={i}>{p.text}</React.Fragment>))}
          </span>
          <span className="qo-from"><b dir="auto">{s.title}</b>{s.sub && <span dir="auto">{s.sub}</span>}</span>
        </span>
      </>);
    }
    return (<>
      <UiIcon name="chevronDown" size={14} />
      <span className="qo-more" dir="auto">
        {row.kind === "names" ? t("qo.allNames").replace("{n}", String(row.n)) : t("qo.moreIn").replace("{n}", String(row.n)).replace("{name}", row.title)}
      </span>
    </>);
  };

  return createPortal(
    <div className="qo-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"qo" + (beside ? " is-beside" : "")} role="dialog" aria-label={beside ? t("beside.openMenu") : t("qo.placeholder")} data-testid="quick-open">
        <div className="qo-input">
          <UiIcon name="search" size={17} />
          <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setActive(0); setExpanded(new Set()); }} placeholder={beside ? t("beside.pickPlaceholder") : t("qo.placeholderLong")}
            role="combobox" aria-expanded="true" aria-controls="qo-list" aria-activedescendant={rows[active] ? `qo-opt-${active}` : undefined} autoComplete="off" spellCheck={false}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") { e.preventDefault(); onClose(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); open(rows[active], e.altKey); }
            }} />
          <kbd>Esc</kbd>
        </div>
        <div className="qo-list" id="qo-list" role="listbox" ref={listRef}>
          {rows.length === 0 && <div className="qo-empty">{t("qo.none")}</div>}
          {rows.map((row, i) => (
            <React.Fragment key={row.key}>
              {total > 0 && i === 0 && firstText > 0 && <div className="qo-head" role="presentation">{t("qo.names")}</div>}
              {total > 0 && i === firstText && <div className="qo-head" role="presentation" data-testid="qo-text-head">{t("qo.inText")} <span>{total}</span></div>}
              <div role="option" id={`qo-opt-${i}`} aria-selected={i === active} data-idx={i} className={`qo-item is-${row.kind}${i === active ? " is-active" : ""}`}
                onMouseMove={() => setActive(i)} onClick={(e) => open(row, e.altKey)}>
                {renderRow(row)}
              </div>
            </React.Fragment>
          ))}
        </div>
        <div className="qo-foot"><span><kbd>↑</kbd><kbd>↓</kbd> {t("qo.move")}</span><span><kbd>Enter</kbd> {beside ? t("beside.open") : t("qo.open")}</span>{!beside && <span><kbd>Alt</kbd><kbd>Enter</kbd> {t("beside.open")}</span>}</div>
      </div>
    </div>,
    document.body,
  );
};
