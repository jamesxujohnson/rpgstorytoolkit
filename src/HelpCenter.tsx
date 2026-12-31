import React from "react";
import { useLang } from "./i18n";
import { UiIcon, type UiIconName } from "./appMenu";
import { trackFeature } from "./analytics";
import {
  HELP_ARTICLES, HELP_CODE, searchHelp, inlinePieces,
  type HelpAction, type HelpArticleMeta, type HelpBlock, type HelpGroup,
} from "./help/helpContent";
import { helpArticlesFor } from "./help/helpText";

// Help → Help center: a guide for every feature and a setup guide per game engine.
// Left: search + topics in two groups; right: the article (or a start page of cards).
// Lazy-loaded from App.tsx. Content: src/help/. Styles: `hc-*` at the end of src/index.css.

export const SUPPORT_EMAIL = "hello@rpgstorytoolkit.com";

const GROUPS: { id: HelpGroup; label: string }[] = [
  { id: "features", label: "help.groupFeatures" },
  { id: "engines", label: "help.groupEngines" },
];

const ACTION_LABEL: Record<HelpAction, string> = {
  quickOpen: "help.doQuickOpen",
  conditions: "help.doConditions",
  assets: "help.doAssets",
  timeline: "help.doTimeline",
  worldmap: "help.doWorldmap",
  wiki: "help.doWiki",
  sync: "help.doSync",
  ai: "help.doAi",
  engineFiles: "help.doEngineFiles",
  guide: "help.doGuide",
  importFiles: "help.doImportFiles",
};

const ArticleIcon: React.FC<{ meta: HelpArticleMeta; size?: number }> = ({ meta, size = 16 }) => {
  if (meta.badge) {
    return (
      <span className="hc-badge" style={{ background: meta.badge.color, width: size + 8, height: size + 8, fontSize: meta.badge.text.length > 2 ? 8 : 10 }} aria-hidden>
        {meta.badge.text}
      </span>
    );
  }
  const name = (meta.icon === "doc" ? "file" : meta.icon) as UiIconName;
  return <span className="hc-icon" style={{ width: size + 8, height: size + 8 }} aria-hidden><UiIcon name={name} size={size} /></span>;
};

const Inline: React.FC<{ text: string }> = ({ text }) => (
  <>
    {inlinePieces(text).map((p, i) =>
      p.kind === "bold" ? <b key={i}>{p.text}</b> : p.kind === "code" ? <code key={i} dir="ltr">{p.text}</code> : <React.Fragment key={i}>{p.text}</React.Fragment>,
    )}
  </>
);

const CodeBlock: React.FC<{ id: keyof typeof HELP_CODE }> = ({ id }) => {
  const { t } = useLang();
  const { lang, code } = HELP_CODE[id];
  const [copied, setCopied] = React.useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }).catch(() => { /* clipboard blocked */ });
  };
  return (
    <div className="hc-code" dir="ltr">
      <div className="hc-code-head">
        <span>{lang}</span>
        <button type="button" onClick={copy} className="hc-copy" data-testid="help-copy">
          <UiIcon name={copied ? "check" : "copy"} size={13} />{copied ? t("help.copied") : t("help.copy")}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
};

const Block: React.FC<{ b: HelpBlock }> = ({ b }) => {
  if ("h" in b) return <h3>{b.h}</h3>;
  if ("p" in b) return <p><Inline text={b.p} /></p>;
  if ("tip" in b) return <div className="hc-tip"><UiIcon name="sparkle" size={15} /><p><Inline text={b.tip} /></p></div>;
  if ("steps" in b) return <ol className="hc-steps">{b.steps.map((s, i) => <li key={i}><Inline text={s} /></li>)}</ol>;
  if ("list" in b) return <ul className="hc-list">{b.list.map((s, i) => <li key={i}><Inline text={s} /></li>)}</ul>;
  return <CodeBlock id={b.code} />;
};

export const HelpCenter: React.FC<{
  /** The article to open, or null for the start page. */
  initial: string | null;
  isDesktop: boolean;
  onClose: () => void;
  /** Runs an article's button (closes the help center first). Actions not listed aren't shown. */
  onAction: (a: HelpAction) => void;
  available: HelpAction[];
}> = ({ initial, isDesktop, onClose, onAction, available }) => {
  const { t, lang } = useLang();
  const texts = React.useMemo(() => helpArticlesFor(lang), [lang]);
  const [current, setCurrent] = React.useState<string | null>(initial);
  const [query, setQuery] = React.useState("");
  const bodyRef = React.useRef<HTMLDivElement | null>(null);
  const searchRef = React.useRef<HTMLInputElement | null>(null);
  const navRef = React.useRef<HTMLDivElement | null>(null);

  const matches = React.useMemo(() => searchHelp(texts, query), [texts, query]);
  const searching = query.trim().length > 0;

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Esc in a filled search box clears it first (the input's own handler).
      if (e.target === searchRef.current && searchRef.current?.value) return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  React.useEffect(() => { searchRef.current?.focus(); }, []);
  React.useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
    if (current) trackFeature("help_article", { article: current });
  }, [current]);

  const open = (id: string | null) => setCurrent(id);
  const meta = current ? HELP_ARTICLES.find((a) => a.id === current) : undefined;
  const article = current ? texts[current] : undefined;

  const navKeys = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(navRef.current?.querySelectorAll<HTMLButtonElement>(".hc-nav-item") ?? []);
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? items[Math.min(items.length - 1, i + 1)] : i <= 0 ? null : items[i - 1];
    e.preventDefault();
    if (next) { next.focus(); open(next.dataset.id ?? null); } else searchRef.current?.focus();
  };

  const navItem = (m: HelpArticleMeta) => (
    <button
      key={m.id} type="button" data-id={m.id} data-testid={"help-nav-" + m.id}
      className={"hc-nav-item" + (m.id === current ? " is-current" : "")}
      aria-current={m.id === current ? "page" : undefined}
      onClick={() => open(m.id)}
    >
      <ArticleIcon meta={m} size={14} />
      <span>{texts[m.id]?.title}</span>
    </button>
  );

  const action = meta?.action && available.includes(meta.action) ? meta.action : null;

  return (
    <div className="so-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={"hc" + (current ? " has-article" : "")} role="dialog" aria-modal="true" aria-label={t("help.title")} data-testid="help-center">
        <aside className="hc-side">
          <div className="hc-side-head">
            <button type="button" className="hc-home" onClick={() => { open(null); setQuery(""); }}>
              <UiIcon name="help" size={18} />{t("help.title")}
            </button>
          </div>
          <label className="hc-search">
            <UiIcon name="search" size={15} />
            <input
              ref={searchRef} value={query} placeholder={t("help.search")} aria-label={t("help.search")}
              data-testid="help-search"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches[0]) { e.preventDefault(); open(matches[0]); }
                else if (e.key === "Escape" && query) { e.preventDefault(); e.stopPropagation(); setQuery(""); }
                else if (e.key === "ArrowDown") { e.preventDefault(); navRef.current?.querySelector<HTMLButtonElement>(".hc-nav-item")?.focus(); }
              }}
            />
          </label>
          <nav className="hc-nav" ref={navRef} onKeyDown={navKeys} aria-label={t("help.title")}>
            {searching ? (
              matches.length ? matches.map((id) => navItem(HELP_ARTICLES.find((a) => a.id === id)!))
                : <p className="hc-empty">{t("help.noMatch").replace("{q}", query.trim())}</p>
            ) : GROUPS.map((g) => (
              <div key={g.id} className="hc-group">
                <div className="hc-group-label">{t(g.label)}</div>
                {HELP_ARTICLES.filter((a) => a.group === g.id).map(navItem)}
              </div>
            ))}
          </nav>
        </aside>

        <div className="hc-main" ref={bodyRef}>
          <button type="button" className="so-close" onClick={onClose} aria-label={t("common.close")}>✕</button>
          {meta && article ? (
            <article className="hc-article" data-testid={"help-article-" + meta.id}>
              <button type="button" className="hc-back" onClick={() => open(null)}>
                <UiIcon name="chevronLeft" size={14} className="flip-rtl" />{t("help.allTopics")}
              </button>
              <div className="hc-eyebrow">{t(meta.group === "engines" ? "help.groupEngines" : "help.groupFeatures")}</div>
              <header className="hc-head">
                <ArticleIcon meta={meta} size={20} />
                <div>
                  <h2>{article.title}</h2>
                  <p className="hc-summary">{article.summary}</p>
                </div>
              </header>
              <div className="hc-body">
                {article.blocks.map((b, i) => <Block key={i} b={b} />)}
              </div>
              {action && (
                <div className="hc-actions">
                  <button type="button" className="hc-do" data-testid="help-action" onClick={() => onAction(action)}>
                    {t(ACTION_LABEL[action])}
                  </button>
                </div>
              )}
              <Footer />
            </article>
          ) : (
            <div className="hc-start" data-testid="help-start">
              <h2>{t("help.startTitle")}</h2>
              <p className="hc-summary">{t(isDesktop ? "help.startSubDesktop" : "help.startSub")}</p>
              {GROUPS.map((g) => (
                <section key={g.id}>
                  <h3>{t(g.label)}</h3>
                  <div className="hc-cards">
                    {HELP_ARTICLES.filter((a) => a.group === g.id).map((m) => (
                      <button key={m.id} type="button" className="hc-card" onClick={() => open(m.id)} data-testid={"help-card-" + m.id}>
                        <ArticleIcon meta={m} size={16} />
                        <span className="hc-card-title">{texts[m.id]?.title}</span>
                        <span className="hc-card-sub">{texts[m.id]?.summary}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <Footer />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Footer: React.FC = () => {
  const { t } = useLang();
  return (
    <div className="hc-foot">
      <UiIcon name="mail" size={15} />
      <span>{t("help.stuck")}</span>
      <a href={`mailto:${SUPPORT_EMAIL}`} target="_blank" rel="noopener noreferrer">{SUPPORT_EMAIL}</a>
    </div>
  );
};

export default HelpCenter;
