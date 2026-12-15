import React from "react";
import { useLang } from "./i18n";
import { seedTextFor } from "./platform/seedText";

// File → Start over (web). Three ways to begin again: the welcome questions, a
// blank project or the Emberfall example. `replaces` = the current project is
// overwritten (guests / free accounts, who only have one project); otherwise a new
// project is made and the current one is kept. Styles: `so-*` in src/index.css.

export type StartOverChoice = "own" | "blank" | "example";

export const StartOverDialog: React.FC<{
  projectName: string;
  replaces: boolean;
  onChoose: (c: StartOverChoice) => void;
  onClose: () => void;
}> = ({ projectName, replaces, onChoose, onClose }) => {
  const { t } = useLang();
  const [sel, setSel] = React.useState<StartOverChoice>("own");
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const opts: { id: StartOverChoice; icon: string }[] = [
    { id: "own", icon: "✦" },
    { id: "blank", icon: "▢" },
    { id: "example", icon: "🧭" },
  ];
  return (
    <div className="so-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="so-modal" role="dialog" aria-modal="true" aria-labelledby="so-title" data-testid="start-over">
        <h3 id="so-title">{t("so.title")}</h3>
        <p className="so-sub">{(replaces ? t("so.subReplace") : t("so.subNew")).replace("{name}", projectName)}</p>
        <div role="radiogroup" aria-labelledby="so-title">
          {opts.map((o) => (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={sel === o.id}
              className={"so-opt" + (sel === o.id ? " is-sel" : "")}
              onClick={() => setSel(o.id)}
              onDoubleClick={() => onChoose(o.id)}
              data-testid={"start-over-" + o.id}
            >
              <span className="so-ic" aria-hidden>{o.icon}</span>
              <span><b>{t("so." + o.id)}</b><small>{t("so." + o.id + "Sub")}</small></span>
            </button>
          ))}
        </div>
        <div className="so-row">
          <button type="button" className="so-btn" onClick={onClose}>{t("common.cancel")}</button>
          <button type="button" className={"so-btn " + (replaces ? "is-danger" : "is-pri")} onClick={() => onChoose(sel)} data-testid="start-over-go">
            {replaces ? t("so.replace") : t("so.create")}
          </button>
        </div>
      </div>
    </div>
  );
};

// File → Getting started guide: the tour that used to be the example project's
// first document, readable from any project.
export const GuideDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t, lang } = useLang();
  const blocks = seedTextFor(lang).tutorial;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const bold = (s: string) => s.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <React.Fragment key={i}>{part}</React.Fragment>));
  return (
    <div className="so-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="so-modal so-guide" role="dialog" aria-modal="true" aria-label={t("file.guide")} data-testid="guide">
        <button type="button" className="so-close" onClick={onClose} aria-label={t("common.close")}>✕</button>
        <div className="so-guide-body">
          {blocks.map((b, i) =>
            "h1" in b ? <h2 key={i}>{b.h1}</h2> : "h2" in b ? <h3 key={i}>{b.h2}</h3> : <p key={i}>{bold(b.p)}</p>,
          )}
        </div>
      </div>
    </div>
  );
};
