import { describe, it, expect } from "vitest";
import { editingSid, mergeSessions, describeBrowser, type OpenSession } from "../openHere";

const s = (sid: string, claimAt: number, extra: Partial<OpenSession> = {}): OpenSession => ({
  sid, where: "web", openedAt: claimAt, claimAt, ...extra,
});

describe("open in two places", () => {
  it("the latest claim edits; ties go to the higher sid so every copy agrees", () => {
    expect(editingSid([])).toBeNull();
    expect(editingSid([s("a", 1), s("b", 5), s("c", 3)])).toBe("b");
    expect(editingSid([s("a", 5), s("b", 5)])).toBe("b");
    expect(editingSid([s("b", 5), s("a", 5)])).toBe("b");
  });

  it("joins the two transports' views of the same copy", () => {
    const merged = mergeSessions(
      [s("a", 1), s("b", 2, { where: "desktop" })],
      [s("a", 4, { local: true })],
    );
    expect(merged.map((x) => x.sid)).toEqual(["a", "b"]);
    expect(merged[0].claimAt).toBe(4);
    expect(merged[0].local).toBe(true);
    expect(merged[1].where).toBe("desktop");
  });

  it("names the browser and system", () => {
    expect(describeBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"))
      .toEqual({ browser: "Chrome", os: "Mac" });
    expect(describeBrowser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"))
      .toEqual({ browser: "Edge", os: "Windows" });
    expect(describeBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"))
      .toEqual({ browser: "Safari", os: "iPhone" });
    expect(describeBrowser("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"))
      .toEqual({ browser: "Firefox", os: "Linux" });
  });
});
