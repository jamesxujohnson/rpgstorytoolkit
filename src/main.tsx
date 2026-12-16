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
import "./index.css";

// An invite link (?ref=CODE) is remembered until there's an account to attach it to.
captureReferralFromUrl();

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
