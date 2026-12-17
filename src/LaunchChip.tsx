import React, { useEffect, useState } from "react";
import { useLang } from "./i18n";
import { track } from "./analytics";
import { PH_CHIP_CLOSED_KEY, PH_URL, phChipNextChange, phChipVisible } from "./launchNotice";

function readClosed(): boolean {
  try { return localStorage.getItem(PH_CHIP_CLOSED_KEY) === "1"; } catch { return false; }
}

// A small top-bar pill during Product Hunt launch week: "Live on Product Hunt".
// It never asks for votes; it links to the launch page and can be hidden for good.
export const LaunchChip: React.FC<{ isPro: boolean; openExternal: (url: string) => void }> = ({ isPro, openExternal }) => {
  const { t } = useLang();
  const [closed, setClosed] = useState(readClosed);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const wait = phChipNextChange(now);
    // setTimeout can't wait longer than ~24.8 days; re-check daily until then.
    if (wait == null) return;
    const id = window.setTimeout(() => setNow(Date.now()), Math.min(wait + 1000, 86_400_000));
    return () => window.clearTimeout(id);
  }, [now]);

  if (!phChipVisible(now, closed)) return null;
  return (
    <div className="ph-chip" data-testid="ph-chip" title={isPro ? t("ph.chipTitlePro") : t("ph.chipTitle")}>
      <button
        type="button"
        className="ph-chip-go"
        onClick={() => {
          track("click_producthunt", { from: "app" });
          openExternal(PH_URL);
        }}
      >
        <span className="ph-chip-dot" aria-hidden="true" />
        {t("ph.chipLive")}
        <span className="ph-chip-arrow" aria-hidden="true">↗</span>
      </button>
      <button
        type="button"
        className="ph-chip-x"
        aria-label={t("ph.chipDismiss")}
        onClick={() => {
          track("ph_chip_dismissed");
          setClosed(true);
          try { localStorage.setItem(PH_CHIP_CLOSED_KEY, "1"); } catch { /* storage unavailable */ }
        }}
      >
        ✕
      </button>
    </div>
  );
};
