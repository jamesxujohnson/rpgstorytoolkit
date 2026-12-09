// Tiny GA4 wrapper. gtag is only loaded by index.html on the live web domains
// (never in the Tauri desktop app or on localhost), so every call here is a
// silent no-op elsewhere and can never throw.
type Gtag = (...args: unknown[]) => void;

export function track(event: string, params: Record<string, unknown> = {}): void {
  try {
    const gtag = (window as unknown as { gtag?: Gtag }).gtag;
    if (typeof gtag === "function") gtag("event", event, params);
  } catch {
    /* analytics must never break the app */
  }
}

// Feature usage: one `feature_used` event the first time each feature is used
// in a page load, so GA4 shows which features people actually reach without
// flooding it. Extra params (e.g. an export format) make a separate key, so
// each format is counted once too.
const featuresSeen = new Set<string>();

export function trackFeature(feature: string, params: Record<string, unknown> = {}): void {
  const key = feature + JSON.stringify(params);
  if (featuresSeen.has(key)) return;
  featuresSeen.add(key);
  track("feature_used", { feature, ...params });
}

// Activation: the first time this browser links story text to a record (the
// app's core idea). Fires once per browser and is marked as a GA4 key event.
export function trackFirstLink(): void {
  trackFeature("link");
  try {
    if (localStorage.getItem("rpgst_first_link")) return;
    localStorage.setItem("rpgst_first_link", "1");
  } catch {
    return;
  }
  track("first_link_created");
}
