import { describe, expect, it } from "vitest";
import { PH_LIVE_FROM, PH_LIVE_UNTIL, phChipNextChange, phChipVisible } from "../launchNotice";

describe("Product Hunt launch week chip", () => {
  it("shows from 00:01 PT on 5 Jan 2027 until 12 Jan", () => {
    expect(PH_LIVE_FROM).toBe(Date.parse("2027-01-05T08:01:00Z"));
    expect(phChipVisible(Date.parse("2027-01-05T08:00:59Z"), false)).toBe(false);
    expect(phChipVisible(Date.parse("2027-01-05T08:01:00Z"), false)).toBe(true);
    expect(phChipVisible(Date.parse("2027-01-11T23:00:00Z"), false)).toBe(true);
    expect(phChipVisible(PH_LIVE_UNTIL, false)).toBe(false);
    expect(phChipVisible(Date.parse("2026-12-17T10:00:00Z"), false)).toBe(false);
  });

  it("stays hidden once dismissed", () => {
    expect(phChipVisible(Date.parse("2027-01-06T10:00:00Z"), true)).toBe(false);
  });

  it("knows when it next turns on or off", () => {
    expect(phChipNextChange(PH_LIVE_FROM - 5000)).toBe(5000);
    expect(phChipNextChange(PH_LIVE_FROM + 1000)).toBe(PH_LIVE_UNTIL - PH_LIVE_FROM - 1000);
    expect(phChipNextChange(PH_LIVE_UNTIL)).toBe(null);
  });
});
