import { describe, expect, it } from "vitest";
import { LANGS, loadLanguage } from "../i18n";
import en from "../i18n/en";

const files = import.meta.glob<{ default: Record<string, string> }>("../i18n/*.ts", { eager: true });
const dict = (code: string) => files[`../i18n/${code}.ts`]?.default;

describe("app languages", () => {
  it("has a file with every string for each language in the menu", () => {
    const keys = Object.keys(en);
    for (const { code } of LANGS) {
      const d = dict(code);
      expect(d, code).toBeTruthy();
      expect(keys.filter((k) => d[k] === undefined), `missing in ${code}`).toEqual([]);
    }
  });

  it("keeps the same {placeholders} as English", () => {
    const marks = (s: string) => [...new Set(s.match(/\{[a-z]+\}/gi) ?? [])].sort().join(" ");
    const off: string[] = [];
    for (const { code } of LANGS) for (const [k, v] of Object.entries(en)) if (marks(dict(code)[k]) !== marks(v)) off.push(`${code}:${k}`);
    expect(off).toEqual([]);
  });

  it("loads a language on demand, and turns down one it doesn't have", async () => {
    expect(await loadLanguage("ja")).toBe(true);
    expect(await loadLanguage("xx")).toBe(false);
  });
});
