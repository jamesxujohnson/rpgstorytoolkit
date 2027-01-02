import React from "react";
import { useLang } from "./i18n";
import { starterTextFor } from "./platform/starterText";
import { starterPlan, STARTER_TABLE_COLORS, type GameKind, type StarterAnswers } from "./platform/starterProject";
import { track } from "./analytics";
import type { EngineChoice } from "./types";

// First-run welcome: three short steps about the visitor's own game, then a
// short "building" screen, then the app opens on a project made from the answers
// (src/platform/starterProject.ts). Replaces the old persona pop-up for brand-new
// guests. Styles: the `wf-*` block at the end of src/index.css.

// Step 1 asks what kind of game (RPG Story Toolkit is for game developers).
type Card = { id: GameKind | "explore"; icon: string };
const CARDS: Card[] = [
  { id: "rpg", icon: "⚔️" },
  { id: "action", icon: "🕹️" },
  { id: "narrative", icon: "💬" },
  { id: "strategy", icon: "♟️" },
  { id: "other", icon: "🎮" },
  { id: "explore", icon: "🧭" },
];
const SETTINGS = ["highFantasy", "darkFantasy", "scifi", "horror", "cozy", "modern", "historical", "other"] as const;
// Engine names stay as they are in every language; "other" is translated.
const ENGINES = ["Godot", "Unity", "Unreal", "GameMaker", "RPG Maker", "other"] as const;
const ENGINE_IDS: Record<(typeof ENGINES)[number], EngineChoice> = {
  Godot: "godot", Unity: "unity", Unreal: "unreal", GameMaker: "gamemaker", "RPG Maker": "rpgmaker", other: "other",
};

// Gentle embers rising behind the page. Positions are fixed per mount.
const Embers: React.FC = () => {
  const dots = React.useMemo(
    () => Array.from({ length: 24 }, (_, i) => ({ left: (i * 37) % 100, dur: 8 + ((i * 7) % 9), delay: -((i * 5) % 13) })),
    [],
  );
  return (
    <div className="wf-embers" aria-hidden>
      {dots.map((d, i) => (
        <i key={i} style={{ left: `${d.left}%`, animationDuration: `${d.dur}s`, animationDelay: `${d.delay}s` }} />
      ))}
    </div>
  );
};

export const WelcomeFlow: React.FC<{
  /** "first" = brand-new visitor; "restart" = File → Start over (shows Cancel). */
  mode: "first" | "restart";
  onDone: (answers: StarterAnswers) => void;
  onExplore: () => void;
  onBlank: () => void;
  onCancel?: () => void;
  onSignIn?: () => void;
}> = ({ mode, onDone, onExplore, onBlank, onCancel, onSignIn }) => {
  const { t, lang } = useLang();
  const T = starterTextFor(lang);
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [kind, setKind] = React.useState<GameKind | null>(null);
  const [world, setWorld] = React.useState("");
  const [premise, setPremise] = React.useState("");
  const [setting, setSetting] = React.useState<(typeof SETTINGS)[number] | null>(null);
  const [engine, setEngine] = React.useState<(typeof ENGINES)[number] | null>(null);
  const [character, setCharacter] = React.useState("");
  const [who, setWho] = React.useState("");
  const [place, setPlace] = React.useState("");
  const [placeKind, setPlaceKind] = React.useState("");
  const firstFieldRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => { track("welcome_step", { step }); }, [step]);
  React.useEffect(() => {
    if (step !== 2 && step !== 3) return;
    const timer = window.setTimeout(() => {
      // Already typing in another box: moving the cursor would put their words in the wrong one.
      if (document.activeElement instanceof HTMLInputElement) return;
      firstFieldRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [step]);
  React.useEffect(() => {
    if (mode !== "restart" || !onCancel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, onCancel]);

  const settingLabel = setting && setting !== "other" ? t("wf.setting." + setting) : "";
  const engineLabel = engine === "other" ? t("wf.engine.other") : engine ?? "";
  const answers = (skipWho = false): StarterAnswers => ({
    kind: kind ?? "other",
    world, premise, setting: settingLabel, engine: engineLabel, engineId: engine ? ENGINE_IDS[engine] : undefined,
    character: skipWho ? "" : character, characterWho: skipWho ? "" : who,
    place: skipWho ? "" : place, placeKind: skipWho ? "" : placeKind,
  });

  const build = (skipWho = false) => {
    const a = answers(skipWho);
    setStep(4);
    // Real work happens after; the short pause lets the checklist play.
    window.setTimeout(() => onDone(a), 2300);
  };

  const pick = (id: Card["id"]) => {
    if (id === "explore") { onExplore(); return; }
    setKind(id);
    window.setTimeout(() => setStep(2), 220);
  };

  // Same tables and first document as the project this builds (starterPlan).
  const plan = starterPlan(kind ?? "other");
  const tables = {
    people: T.tables[plan.tables[0]],
    places: T.tables[plan.tables[1]],
    extra: plan.tables.slice(2).map((k) => ({ name: T.tables[k], color: STARTER_TABLE_COLORS[k] })),
  };
  const mainTitle = T.docs[plan.mainDoc];
  const placeIsLevel = plan.tables[1] === "levels";
  const worldName = world.trim() || t("wf.yourWorld");

  // ── Building screen ──────────────────────────────────────────────────────
  if (step === 4) {
    const items = [
      t("wf.b.doc").replace("{doc}", mainTitle),
      character.trim() ? t("wf.b.added").replace("{name}", character.trim()).replace("{table}", tables.people) : t("wf.b.tables"),
      place.trim() ? t("wf.b.added").replace("{name}", place.trim()).replace("{table}", tables.places) : null,
      character.trim() || place.trim() ? t("wf.b.linked") : null,
      t("wf.b.dialogue"),
      engine && engine !== "other" ? t("wf.b.engine").replace("{engine}", engine) : null,
    ].filter(Boolean) as string[];
    return (
      <div className="wf wf-build" role="status" aria-live="polite" data-testid="welcome-building">
        <Embers />
        <div className="wf-build-in">
          <div className="wf-orb" aria-hidden />
          <h1 className="wf-h1 wf-in">{t("wf.building").replace("{name}", worldName)}</h1>
          <ul className="wf-blist">
            {items.map((s, i) => (
              <li key={i} style={{ animationDelay: `${0.25 + i * 0.35}s` }}><span className="wf-ok" aria-hidden>✓</span>{s}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const progress = (
    <div className="wf-steps" aria-label={t("wf.stepOf").replace("{n}", String(step)).replace("{m}", "3")}>
      {[1, 2, 3].map((n) => <span key={n} className={n < step ? "is-done" : n === step ? "is-cur" : ""} />)}
    </div>
  );
  const top = (
    <div className="wf-top">
      <img src="/rpgst_logo.png" alt="" />
      <b>RPG Story Toolkit</b>
      {progress}
      {mode === "restart" && onCancel && (
        <button type="button" className="wf-x" onClick={onCancel} aria-label={t("common.cancel")}>✕</button>
      )}
    </div>
  );

  const onEnter = (e: React.KeyboardEvent, go: () => void) => {
    if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement && e.shiftKey)) { e.preventDefault(); go(); }
  };

  // ── Live preview (wide screens) ──────────────────────────────────────────
  const chip = (s: string) => <span className="wf-lk">{s}</span>;
  const beginsLine = () => {
    const c = character.trim(); const p = place.trim();
    const tpl = c && p ? T.begins.both : p ? T.begins.place : c ? T.begins.character : "";
    if (!tpl) return null;
    return (
      <p className="wf-pop" key={tpl}>
        {tpl.split(/(\{place\}|\{character\})/).map((part, i) =>
          part === "{place}" ? <React.Fragment key={i}>{chip(p)}</React.Fragment>
          : part === "{character}" ? <React.Fragment key={i}>{chip(c)}</React.Fragment>
          : <React.Fragment key={i}>{part}</React.Fragment>)}
      </p>
    );
  };
  const preview = step >= 2 && (
    <div className="wf-right" aria-hidden>
      <div className="wf-pv">
        <div className="wf-pv-sb">
          <div className="wf-pv-it wf-pv-name"><img src="/rpgst_logo.png" alt="" /><span key={worldName} className="wf-pop">{worldName}</span></div>
          <div className="wf-pv-h">{t("nav.documents")}</div>
          <div className="wf-pv-it is-cur">📄 {mainTitle}</div>
          <div className="wf-pv-it">📄 {T.docs.worldNotes}</div>
          <div className="wf-pv-h">{t("nav.database")}</div>
          <div className="wf-pv-it"><i className="wf-dot" style={{ background: "#4f8cff" }} />{tables.people}{character.trim() && <span className="wf-n wf-pop">1</span>}</div>
          <div className="wf-pv-it"><i className="wf-dot" style={{ background: "#22b07d" }} />{tables.places}{place.trim() && <span className="wf-n wf-pop">1</span>}</div>
          {tables.extra.map((x) => <div key={x.name} className="wf-pv-it"><i className="wf-dot" style={{ background: x.color }} />{x.name}</div>)}
        </div>
        <div className="wf-pv-main" dir="auto">
          <div className="wf-pv-ttl">{step === 2 ? worldName : mainTitle}</div>
          {settingLabel && <div className="wf-tag wf-pop" key={settingLabel}>{settingLabel}</div>}
          {engineLabel && <div className="wf-tag wf-pop" key={"e-" + engineLabel}>{engineLabel}</div>}
          {premise.trim() ? <p>{premise.trim()}</p> : <div className="wf-shim" style={{ width: "88%" }} />}
          {step === 3 && beginsLine()}
          <div className="wf-shim" style={{ width: "92%" }} />
          <div className="wf-shim" style={{ width: "78%" }} />
          <div className="wf-shim" style={{ width: "40%" }} />
        </div>
      </div>
    </div>
  );

  return (
    <div className={"wf" + (step === 1 ? " is-one" : "") + (mode === "first" ? " is-first" : "")} data-testid="welcome-flow" role="dialog" aria-modal="true" aria-label={t("wf.title1")}>
      <Embers />
      <div className="wf-left" key={step}>
        {top}
        {step === 1 && (
          <>
            <div className="wf-eyebrow wf-in d1">{t("wf.eyebrow1")}</div>
            <h1 className="wf-h1 wf-in d2" id="wf-making">{t("wf.title1")}</h1>
            <p className="wf-sub wf-in d3">{mode === "restart" ? t("wf.subRestart") : t("wf.sub1")}</p>
            <div className="wf-grid" role="radiogroup" aria-labelledby="wf-making">
              {CARDS.filter((c) => mode === "first" || c.id !== "explore").map((c, i) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={kind === c.id}
                  className={"wf-card wf-in" + (kind === c.id ? " is-sel" : "")}
                  style={{ animationDelay: `${0.24 + i * 0.05}s` }}
                  onClick={() => pick(c.id)}
                  data-testid={"welcome-kind-" + c.id}
                >
                  <span className="wf-ic" aria-hidden>{c.icon}</span>
                  <span><b>{t("wf.kind." + c.id)}</b><small>{t("wf.kindSub." + c.id)}</small></span>
                </button>
              ))}
            </div>
            <div className="wf-alt wf-in d6">
              {mode === "first" && onSignIn && (
                <span>{t("wf.haveAccount")} <button type="button" className="wf-link" onClick={onSignIn}>{t("wf.signIn")}</button></span>
              )}
              <button type="button" className="wf-link" onClick={onBlank} data-testid="welcome-blank">{t("wf.blank")}</button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="wf-eyebrow wf-in">{t("wf.eyebrow2")}</div>
            <h1 className="wf-h1 wf-in d1">{t("wf.title2")}</h1>
            <p className="wf-sub wf-in d2">{t("wf.sub2")}</p>
            <div className="wf-fg wf-in d2">
              <input
                ref={firstFieldRef}
                className="wf-field wf-big"
                value={world}
                maxLength={80}
                onChange={(e) => setWorld(e.target.value)}
                onKeyDown={(e) => onEnter(e, () => setStep(3))}
                placeholder={t("wf.worldPh")}
                aria-label={t("wf.title2")}
                data-testid="welcome-world"
              />
            </div>
            <div className="wf-fg wf-in d3">
              <label className="wf-label" htmlFor="wf-premise">{t("wf.premise")}</label>
              <textarea
                id="wf-premise"
                className="wf-field"
                rows={2}
                value={premise}
                maxLength={600}
                onChange={(e) => setPremise(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); setStep(3); } }}
                placeholder={t("wf.premisePh")}
                data-testid="welcome-premise"
              />
              <div className="wf-hint">{t("wf.premiseHint").replace("{doc}", mainTitle)}</div>
            </div>
            <div className="wf-fg wf-in d4">
              <div className="wf-label" id="wf-setting">{t("wf.settingLabel")}</div>
              <div className="wf-chips" role="radiogroup" aria-labelledby="wf-setting">
                {SETTINGS.map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={setting === s} className={"wf-chip" + (setting === s ? " is-sel" : "")} onClick={() => setSetting(setting === s ? null : s)}>
                    {t("wf.setting." + s)}
                  </button>
                ))}
              </div>
            </div>
            <div className="wf-fg wf-in d4">
              <div className="wf-label" id="wf-engine">{t("wf.engineLabel")}</div>
              <div className="wf-chips" role="radiogroup" aria-labelledby="wf-engine">
                {ENGINES.map((en) => (
                  <button key={en} type="button" role="radio" aria-checked={engine === en} className={"wf-chip" + (engine === en ? " is-sel" : "")} onClick={() => setEngine(engine === en ? null : en)} dir={en === "other" ? undefined : "ltr"}>
                    {en === "other" ? t("wf.engine.other") : en}
                  </button>
                ))}
              </div>
            </div>
            <div className="wf-row wf-in d5">
              <button type="button" className="wf-btn wf-ghost" onClick={() => setStep(1)}>{t("common.back")}</button>
              <button type="button" className="wf-btn wf-pri" onClick={() => setStep(3)} data-testid="welcome-next">{t("common.continue")}</button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="wf-eyebrow wf-in">{t("wf.eyebrow3")}</div>
            <h1 className="wf-h1 wf-in d1">{t("wf.title3")}</h1>
            <p className="wf-sub wf-in d2">{t("wf.sub3").replace("{doc}", mainTitle)}</p>
            <div className="wf-two wf-in d3">
              <div className="wf-fg">
                <label className="wf-label" htmlFor="wf-char">{t("wf.character")}</label>
                <input id="wf-char" ref={firstFieldRef} className="wf-field" value={character} maxLength={80} onChange={(e) => setCharacter(e.target.value)} onKeyDown={(e) => onEnter(e, () => build())} placeholder={t("wf.characterPh")} data-testid="welcome-character" />
              </div>
              <div className="wf-fg">
                <label className="wf-label" htmlFor="wf-who">{t("wf.who")}</label>
                <input id="wf-who" className="wf-field" value={who} maxLength={160} onChange={(e) => setWho(e.target.value)} onKeyDown={(e) => onEnter(e, () => build())} placeholder={t("wf.whoPh")} />
              </div>
            </div>
            <div className="wf-two wf-in d4">
              <div className="wf-fg">
                <label className="wf-label" htmlFor="wf-place">{placeIsLevel ? t("wf.placeLevel") : t("wf.place")}</label>
                <input id="wf-place" className="wf-field" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} onKeyDown={(e) => onEnter(e, () => build())} placeholder={t("wf.placePh")} data-testid="welcome-place" />
              </div>
              <div className="wf-fg">
                <label className="wf-label" htmlFor="wf-pkind">{t("wf.placeKind")}</label>
                <input id="wf-pkind" className="wf-field" value={placeKind} maxLength={160} onChange={(e) => setPlaceKind(e.target.value)} onKeyDown={(e) => onEnter(e, () => build())} placeholder={t("wf.placeKindPh")} />
              </div>
            </div>
            <div className="wf-hint wf-in d4">
              <button type="button" className="wf-link" onClick={() => build(true)}>{t("wf.skip")}</button>
            </div>
            <div className="wf-row wf-in d5">
              <button type="button" className="wf-btn wf-ghost" onClick={() => setStep(2)}>{t("common.back")}</button>
              <button type="button" className="wf-btn wf-pri" onClick={() => build()} data-testid="welcome-create">{t("wf.create")} <span aria-hidden>✦</span></button>
            </div>
          </>
        )}
      </div>
      {preview}
    </div>
  );
};
