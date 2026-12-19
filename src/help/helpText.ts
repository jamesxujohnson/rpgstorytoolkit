// All help article translations. Only the Help center (a lazy chunk) imports this.
import type { HelpArticleText } from "./helpContent";
import en from "./text/en";
import zh from "./text/zh";
import es from "./text/es";
import de from "./text/de";
import pt from "./text/pt";
import hi from "./text/hi";
import ar from "./text/ar";
import ja from "./text/ja";

const ALL: Record<string, Record<string, HelpArticleText>> = { en, zh, es, de, pt, hi, ar, ja };

/** The articles in a language, with any article it lacks taken from English. */
export function helpArticlesFor(lang: string): Record<string, HelpArticleText> {
  return { ...en, ...(ALL[lang] ?? {}) };
}

export const HELP_LANGS = Object.keys(ALL);
