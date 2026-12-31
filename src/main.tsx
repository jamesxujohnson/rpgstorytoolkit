import React from "react";
import ReactDOM from "react-dom/client";
import { AuthGate } from "./AuthGate";
import { AppModalProvider } from "./AppModal";
import { LanguageProvider } from "./i18n";
import { TimelineWindow } from "./TimelineWindow";
import { isTimelineView } from "./platform/timelineWindow";
import { WorldMapWindow } from "./WorldMapWindow";
import { isWorldMapView } from "./platform/worldMapWindow";
import { UpdateBanner } from "./UpdateBanner";
import { captureReferralFromUrl } from "./referral";
import { captureAffiliateFromUrl } from "./affiliate";
import "./index.css";

// An invite link (?ref=CODE) is remembered until there's an account to attach it to.
captureReferralFromUrl();
// A creator's link (?via=CODE, affiliate programme) counts for 60 days.
captureAffiliateFromUrl();

// In the popped-out desktop windows a file dropped outside a drop zone must not
// replace the page (the main window has its own handler in App.tsx).
if (isTimelineView() || isWorldMapView()) {
  const ignore = (e: DragEvent) => {
    if (e.defaultPrevented || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "none";
  };
  window.addEventListener("dragover", ignore);
  window.addEventListener("drop", ignore);
}

const root = ReactDOM.createRoot(document.getElementById("root") as HTMLElement);

const view = isTimelineView() ? <TimelineWindow /> : isWorldMapView() ? <WorldMapWindow /> : <AuthGate />;
// In-app updates only run in the main desktop window (not the popped-out tools, never on web).
const showUpdater = "__TAURI_INTERNALS__" in window && !isTimelineView() && !isWorldMapView();

root.render(
  <React.StrictMode>
    <LanguageProvider>
      <AppModalProvider>
        {view}
        {showUpdater && <UpdateBanner />}
      </AppModalProvider>
    </LanguageProvider>
  </React.StrictMode>
);
