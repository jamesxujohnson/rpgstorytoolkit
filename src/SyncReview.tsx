// Review screen for items edited in two places (16 Dec 2026, sync option B). A merge keeps
// both versions and lists the pair in project.syncReview; here the user compares them side
// by side and picks one, keeps both, or decides later. Pure logic: src/syncStatus.ts.
import { useMemo, useState } from "react";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import type { CollectionRow, Document, Project, SyncReviewItem } from "./types";
import type { ReviewChoice } from "./syncStatus";

interface Side { title: string; fields: { label: string; value: string }[]; text?: string }

const short = (s: string, n = 900) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s);

function sides(p: Project, r: SyncReviewItem, labelFor: (s: string) => string): [Side, Side] | null {
  if (r.kind === "document") {
    const a = p.documents.find((d) => d.id === r.keepId), b = p.documents.find((d) => d.id === r.otherId);
    if (!a || !b) return null;
    const doc = (d: Document): Side => ({ title: d.title, fields: [], text: d.content ?? "" });
    return [doc(a), { ...doc(b), title: b.title }];
  }
  if (r.kind === "record") {
    const c = p.collections.find((x) => x.id === r.collectionId);
    const a = c?.rows.find((x) => x.id === r.keepId), b = c?.rows.find((x) => x.id === r.otherId);
    if (!c || !a || !b) return null;
    const row = (x: CollectionRow): Side => ({
      title: String(x.values?.name || x.values?.id || ""),
      fields: c.schema
        .filter((f) => f.id !== "description")
        .map((f) => ({ label: f.label, value: String(x.values?.[f.id] ?? "") })),
      text: String(x.values?.description ?? ""),
    });
    return [row(a), row(b)];
  }
  const d = p.datasets.find((x) => x.id === r.datasetId);
  const a = d?.entries.find((x) => x.id === r.keepId), b = d?.entries.find((x) => x.id === r.otherId);
  if (!d || !a || !b) return null;
  const entry = (e: typeof a): Side => ({
    title: d.name,
    fields: d.fieldDefs.map((f) => ({ label: f.label, value: String(e.fields?.[f.id] ?? "") })),
    text: String((e.result as { value?: unknown } | undefined)?.value ?? ""),
  });
  void labelFor;
  return [entry(a), entry(b)];
}

export function SyncReview(props: {
  project: Project;
  items: SyncReviewItem[];
  platform: "desktop" | "web";
  onResolve: (itemId: string, choice: ReviewChoice) => void;
  onClose: () => void;
}) {
  const { t } = useLang();
  const [activeId, setActiveId] = useState(props.items[0]?.id ?? "");
  const [pick, setPick] = useState<"keep" | "other">("keep");
  const item = props.items.find((x) => x.id === activeId) ?? props.items[0];
  const pair = useMemo(() => (item ? sides(props.project, item, (s) => s) : null), [props.project, item]);
  if (!item || !pair) return null;

  const kindLabel = (r: SyncReviewItem) => (r.kind === "document" ? t("conflict.document") : r.kind === "record" ? t("conflict.record") : t("conflict.conditionEntry"));
  // Desktop keeps its own version; on web the kept one came from the desktop app (a sync)
  // or is this browser's own (an outside edit folded in here).
  const keepLabel = props.platform === "desktop" ? t("sp.computer") : item.source === "outside" ? t("sp.browser") : t("sp.desktopApp");
  const otherLabel = item.source === "outside" ? t("sp.vOutside") : t("sp.webCopy");
  const keepIcon = props.platform === "web" && item.source === "outside" ? "globe" : "laptop";
  const otherIcon = item.source === "outside" ? "sparkle" : "cloud";
  // Long texts that start the same: show both from just before the first difference.
  const [a, b] = (() => {
    const [x, y] = pair;
    const tx = x.text ?? "", ty = y.text ?? "";
    let i = 0;
    while (i < tx.length && i < ty.length && tx[i] === ty[i]) i++;
    if (i < 160 || tx === ty) return pair;
    const from = Math.max(0, tx.lastIndexOf(" ", i - 80) + 1);
    return [{ ...x, text: "…" + tx.slice(from) }, { ...y, text: "…" + ty.slice(from) }] as [Side, Side];
  })();
  const differs = (i: number) => (a.fields[i]?.value ?? "") !== (b.fields[i]?.value ?? "");
  const when = new Date(item.at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const choose = (choice: ReviewChoice) => {
    props.onResolve(item.id, choice);
    const next = props.items.find((x) => x.id !== item.id);
    setActiveId(next?.id ?? "");
    setPick("keep");
    if (!next) props.onClose();
  };

  const card = (side: Side, which: "keep" | "other", label: string, icon: "laptop" | "cloud" | "sparkle" | "globe") => (
    <button
      type="button"
      className={`sr-side ${pick === which ? "is-on" : ""}`}
      aria-pressed={pick === which}
      onClick={() => setPick(which)}
      data-testid={`sync-review-${which}`}
    >
      <div className="sr-sidehead">
        <UiIcon name={icon} size={15} />
        <b>{label}</b>
        <span className="sp-grow" />
        <span className="sr-radio" aria-hidden />
      </div>
      <div className="sr-name">{side.title}</div>
      {side.fields.length > 0 && (
        <dl className="sr-kv">
          {side.fields.map((f, i) => (
            <div key={i} className={differs(i) ? "is-diff" : ""}>
              <dt>{f.label}</dt>
              <dd>{f.value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
      {side.text && <div className={`sr-text ${a.text !== b.text ? "is-diff" : ""}`}>{short(side.text)}</div>}
    </button>
  );

  return (
    <div className="sp-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div className="sr-dialog" role="dialog" aria-modal="true" aria-label={t("sr.title")} data-testid="sync-review">
        <aside className="sr-list">
          <div className="sr-listhead">{t("sr.title")} · {props.items.length}</div>
          {props.items.map((r) => (
            <button key={r.id} type="button" className={`sr-li ${r.id === item.id ? "is-on" : ""}`} onClick={() => { setActiveId(r.id); setPick("keep"); }}>
              <b>{r.name}</b>
              <small>{kindLabel(r)} · {r.source === "outside" ? t("sp.vOutside") : t("sp.webCopy")}</small>
            </button>
          ))}
        </aside>
        <section className="sr-main">
          <div className="sr-head">
            <div>
              <h3>{item.name}</h3>
              <div className="sp-sub">{t("sr.sub").replace("{when}", when)}</div>
            </div>
            <button type="button" className="sp-x" onClick={props.onClose} aria-label={t("common.close")}><UiIcon name="x" size={15} /></button>
          </div>
          <div className="sr-cmp">
            {card(a, "keep", keepLabel, keepIcon)}
            {card(b, "other", otherLabel, otherIcon)}
          </div>
          <div className="sp-actions sr-actions">
            <button type="button" className="sp-btn" onClick={props.onClose}>{t("sp.later")}</button>
            <span className="sp-grow" />
            <button type="button" className="sp-btn" data-testid="sync-review-both" onClick={() => choose("both")}>{t("sr.keepBoth")}</button>
            <button type="button" className="sp-btn is-primary" data-testid="sync-review-apply" onClick={() => choose(pick)}>{t("sr.keepThis")}</button>
          </div>
        </section>
      </div>
    </div>
  );
}
