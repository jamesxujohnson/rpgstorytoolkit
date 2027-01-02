// Screens that are downloaded when they're first opened (Vite makes one file per
// dynamic import). Unlike React.lazy: a screen that has already been fetched draws
// at once, with no blank moment, and one that couldn't be fetched says so and can
// be tried again instead of taking the whole app down.
import React, { useEffect, useState } from "react";
import { useLang } from "./i18n";
import { fetchAgain } from "./fetchAgain";

type Options = {
  /** Shown while it loads. Default: a small spinner that only appears if it takes a while. */
  waiting?: React.ReactNode;
  /** It opens over the app, so its "couldn't load" message does too. */
  dialog?: boolean;
  /** Leave it out of preloadScreens: few people ever open it. */
  rare?: boolean;
  /** A whole page with nothing open to lose: trying again reloads. Needed for App and
   *  PublicWiki, whose files other files share, so they can't be fetched under a second address. */
  page?: boolean;
};

const screens: (() => Promise<unknown>)[] = [];

export function lazyScreen<M extends object, P extends object>(load: () => Promise<M>, pick: (m: M) => React.ComponentType<P>, { waiting, dialog, rare, page }: Options = {}): React.FC<P> & { preload: () => void } {
  let Screen: React.ComponentType<P> | null = null;
  let loading: Promise<unknown> | null = null;
  const fetchIt = page ? load : fetchAgain(load);
  const get = () => {
    loading ??= fetchIt().then((m) => { Screen = pick(m); if (!Screen) throw new Error("screen missing from its file"); }).catch((e) => { loading = null; throw e; });
    return loading;
  };
  if (!rare) screens.push(get);

  function LazyScreen(props: P) {
    const [, redraw] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (Screen || failed) return;
      let gone = false;
      get().then(() => { if (!gone) redraw((n) => n + 1); }, () => { if (!gone) setFailed(true); });
      return () => { gone = true; };
    }, [failed]);

    if (Screen) return <Screen {...props} />;
    if (failed) {
      const close = (props as { onClose?: () => void }).onClose;
      return <LoadFailed dialog={dialog} onRetry={page ? undefined : () => setFailed(false)} onClose={close} />;
    }
    return <>{waiting ?? <div className={"ls-wait" + (dialog ? " is-dialog" : "")} role="status"><i /></div>}</>;
  }
  // Start fetching before it's drawn.
  return Object.assign(LazyScreen, { preload: () => { get().catch(() => {}); } });
}

const LoadFailed: React.FC<{ dialog?: boolean; onRetry?: () => void; onClose?: () => void }> = ({ dialog, onRetry, onClose }) => {
  const { t } = useLang();
  return (
    <div className={"ls-fail" + (dialog ? " is-dialog" : "")} role="alert" data-testid="load-failed">
      <div className="ls-card">
        <p>{t("load.failed")}</p>
        <div className="ls-row">
          {onClose && <button type="button" className="ls-btn" onClick={onClose}>{t("common.close")}</button>}
          <button type="button" className={"ls-btn" + (onRetry ? "" : " is-main")} onClick={() => window.location.reload()}>{t("load.reload")}</button>
          {onRetry && <button type="button" className="ls-btn is-main" onClick={onRetry}>{t("load.retry")}</button>}
        </div>
      </div>
    </div>
  );
};

/** Fetch every screen made so far, one at a time, while the browser is idle. Returns a stop function. */
export function preloadScreens(): () => void {
  let stopped = false;
  const idle = () => new Promise<void>((r) => { if ("requestIdleCallback" in window) window.requestIdleCallback(() => r(), { timeout: 4000 }); else setTimeout(r, 200); });
  const timer = setTimeout(async () => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) return;
    for (const get of screens) {
      await idle();
      if (stopped) return;
      await get().catch(() => {}); // opening it tries again
    }
  }, 2500);
  return () => { stopped = true; clearTimeout(timer); };
}
