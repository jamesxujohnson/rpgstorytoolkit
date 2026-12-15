import { describe, expect, it } from "vitest";
import { chipModeFor, chipTextFor, growOverLabelOverlap } from "../editor/chipText";

const grow = (text: string, word: string, label: string) => {
  const start = text.indexOf(word);
  const r = growOverLabelOverlap(text, start, start + word.length, label);
  return text.slice(0, r.start) + `[${label}]` + text.slice(r.end);
};

describe("chip text rules", () => {
  it("keeps the author's words when the selection isn't the record's name", () => {
    expect(chipModeFor("Blade", "The Severance Blade")).toBe("text");
    expect(chipTextFor("Blade", "The Severance Blade")).toBe("Blade");
    expect(chipTextFor("Essence Stone", "Essence Stone (Amulet)")).toBe("Essence Stone");
  });

  it("follows the record when the selection is its name or ID", () => {
    expect(chipModeFor("Aria", "Aria")).toBe("label");
    expect(chipTextFor("ARIA", "Aria", "ARIA")).toBe("Aria");
    expect(chipModeFor("aria", "Aria")).toBe("text");
  });

  it("'/' doesn't leave the record's own words twice", () => {
    expect(grow("taking the /Blade home", "/Blade", "The Severance Blade")).toBe("taking [The Severance Blade] home");
    expect(grow("the blade and /Stone (Amulet) (Zin)", "/Stone", "Essence Stone (Amulet)")).toBe("the blade and [Essence Stone (Amulet)] (Zin)");
    expect(grow("He met /Aria today", "/Aria", "Aria")).toBe("He met [Aria] today");
  });

  it("only swallows whole words on the same line", () => {
    expect(grow("bathe /Blade", "/Blade", "The Severance Blade")).toBe("bathe [The Severance Blade]");
    expect(grow("The\n\n/Blade", "/Blade", "The Severance Blade")).toBe("The\n\n[The Severance Blade]");
    expect(grow("/Stone Amuletish", "/Stone", "Essence Stone Amulet")).toBe("[Essence Stone Amulet] Amuletish");
  });
});
