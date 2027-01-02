import { describe, expect, it } from "vitest";
import { fetchAgain, importedPath } from "../fetchAgain";

describe("fetching a part of the app again", () => {
  it("finds the file's address in the built code", () => {
    expect(importedPath(new Function('return () => p(() => import("./HelpCenter-Dkp5.js"), d([1]))')())).toBe("./HelpCenter-Dkp5.js");
    expect(importedPath(() => Promise.resolve({}))).toBeNull();
  });
  it("keeps working when the address can't be found", async () => {
    let n = 0;
    const get = fetchAgain(async () => { if (++n === 1) throw new Error("offline"); return { ok: n }; });
    await expect(get()).rejects.toThrow("offline");
    await expect(get()).resolves.toEqual({ ok: 2 });
  });
});
