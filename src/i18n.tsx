// Lightweight i18n layer. A LanguageProvider holds the active language (persisted in
// localStorage), exposes a `t(key)` helper, and applies the document dir/lang (RTL for
// Arabic). Translations are a curated set; anything missing falls back to English, so
// the UI keeps working as keys get filled in over time.
import { fetchAgain } from "./fetchAgain";
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import en from "./i18n/en";

export interface LangDef {
  code: string;
  native: string; // shown in the selector
  english: string;
  rtl?: boolean;
}

export const LANGS: LangDef[] = [
  { code: "en", native: "English", english: "English" },
  { code: "zh", native: "中文", english: "Chinese" },
  { code: "es", native: "Español", english: "Spanish" },
  { code: "de", native: "Deutsch", english: "German" },
  { code: "pt", native: "Português", english: "Portuguese" },
  { code: "hi", native: "हिन्दी", english: "Hindi" },
  { code: "ar", native: "العربية", english: "Arabic", rtl: true },
  { code: "ja", native: "日本語", english: "Japanese" },
];

const LANG_KEY = "evenstory_lang";

// One dictionary per language in src/i18n/. English comes with the app (every other
// language falls back to it); the others are separate files, so a visitor only
// downloads the one they read.
type Dict = Record<string, string>;
const LOADERS: Record<string, () => Promise<{ default: Dict }>> = {
  zh: fetchAgain(() => import("./i18n/zh")),
  es: fetchAgain(() => import("./i18n/es")),
  de: fetchAgain(() => import("./i18n/de")),
  pt: fetchAgain(() => import("./i18n/pt")),
  hi: fetchAgain(() => import("./i18n/hi")),
  ar: fetchAgain(() => import("./i18n/ar")),
  ja: fetchAgain(() => import("./i18n/ja")),
};
const DICTS: Record<string, Dict> = { en };
const isLang = (code: string) => code === "en" || code in LOADERS;

/** Get a language ready to show. main.tsx waits for the first one before drawing. */
export async function loadLanguage(code: string): Promise<boolean> {
  if (DICTS[code]) return true;
  if (!isLang(code)) return false;
  try {
    DICTS[code] = (await LOADERS[code]()).default;
    return true;
  } catch {
    return false; // offline, or an old tab after an update
  }
}

// Strings that belong to one screen and arrive with it (the affiliates page).
const EXTRA: Record<string, Dict> = {};
export function addStrings(byLang: Record<string, Dict>) {
  for (const [code, strings] of Object.entries(byLang)) EXTRA[code] = { ...EXTRA[code], ...strings };
}
const lookUp = (lang: string, key: string) =>
  DICTS[lang]?.[key] ?? EXTRA[lang]?.[key] ?? en[key] ?? EXTRA.en?.[key];

export function detectInitialLang(): string {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem(LANG_KEY);
  if (saved && isLang(saved)) return saved;
  const nav = (navigator.language || "en").slice(0, 2).toLowerCase();
  return isLang(nav) ? nav : "en";
}

interface LangCtx {
  lang: string;
  setLang: (code: string) => void;
  t: (key: string, fallback?: string) => string;
}

const Ctx = createContext<LangCtx | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<string>(() => { const l = detectInitialLang(); return DICTS[l] ? l : "en"; });
  const wanted = useRef(lang);

  useEffect(() => {
    const def = LANGS.find((l) => l.code === lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = def?.rtl ? "rtl" : "ltr";
  }, [lang]);

  const setLang = (code: string) => {
    if (!isLang(code)) return;
    wanted.current = code;
    void loadLanguage(code).then((ok) => {
      if (!ok || wanted.current !== code) return; // couldn't load it, or another one was picked since
      window.localStorage.setItem(LANG_KEY, code);
      setLangState(code);
    });
  };

  const t = useMemo(() => {
    return (key: string, fallback?: string) => lookUp(lang, key) ?? fallback ?? key;
  }, [lang]);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
};

export function useLang(): LangCtx {
  const ctx = useContext(Ctx);
  // Safe fallback if a component renders outside a provider (returns English).
  if (!ctx) return { lang: "en", setLang: () => {}, t: (k, f) => lookUp("en", k) ?? f ?? k };
  return ctx;
}

// Compact language picker: a quiet button (globe + language) that opens an app-menu list.
// Used on screens outside the main app (desktop launcher, sign-in, affiliates page).
export const LanguageSelect: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { lang, setLang, t } = useLang();
  const [open, setOpen] = useState(false);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const btnRef = React.useRef<HTMLButtonElement | null>(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    // Focus the current language when the menu opens, so arrows start from there.
    requestAnimationFrame(() => wrapRef.current?.querySelector<HTMLElement>(".app-menu-item.is-active")?.focus());
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); btnRef.current?.focus(); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(".app-menu-item"));
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    let n = 0;
    if (e.key === "End") n = items.length - 1;
    else if (e.key === "ArrowDown") n = (i + 1) % items.length;
    else if (e.key === "ArrowUp") n = (i - 1 + items.length) % items.length;
    items[n]?.focus();
  };
  return (
    <div ref={wrapRef} className="lang-pick">
      <button
        ref={btnRef}
        type="button"
        className={"lang-pick-btn" + (compact ? " is-compact" : "")}
        aria-label={t("lang.label")}
        title={t("lang.label")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" />
        </svg>
        <span>{current.native}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="app-menu lang-pick-menu" role="menu" aria-label={t("lang.label")} onKeyDown={onMenuKey}>
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === lang}
              lang={l.code}
              className={"app-menu-item" + (l.code === lang ? " is-active" : "")}
              onClick={() => { setLang(l.code); setOpen(false); btnRef.current?.focus(); }}
            >
              <span className="app-menu-label">{l.native}</span>
              {l.code === lang && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
