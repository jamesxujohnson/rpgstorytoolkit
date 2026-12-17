// Product Hunt launch week notice (5 Jan 2027). Pure, so the dates are tested.
// Same window as the landing page's launch-week pill (landing/index.html):
// on from 5 Jan 08:01 UTC (00:01 PT, when the launch goes live) until 12 Jan 08:00 UTC.

export const PH_URL = "https://www.producthunt.com/posts/rpg-story-toolkit";
export const PH_LIVE_FROM = Date.UTC(2027, 0, 5, 8, 1);
export const PH_LIVE_UNTIL = Date.UTC(2027, 0, 12, 8, 0);
export const PH_CHIP_CLOSED_KEY = "rpgst_ph_chip_closed";

export function phChipVisible(now: number, dismissed: boolean): boolean {
  return !dismissed && now >= PH_LIVE_FROM && now < PH_LIVE_UNTIL;
}

// Milliseconds until the chip next changes (turns on or off), or null when it never will again.
// Lets the app switch it at the right moment when it stays open over the launch.
export function phChipNextChange(now: number): number | null {
  if (now < PH_LIVE_FROM) return PH_LIVE_FROM - now;
  if (now < PH_LIVE_UNTIL) return PH_LIVE_UNTIL - now;
  return null;
}
