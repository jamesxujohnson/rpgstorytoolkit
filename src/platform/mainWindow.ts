// Desktop: the main window has two sizes, a small one for the launcher and a big one for
// an open project. It is created hidden (tauri.conf.json `visible: false`) and is only ever
// resized while hidden, so nobody sees an empty or half-drawn window. If the page never
// gets this far, lib.rs shows the window itself after a few seconds.

export type MainWindowKind = "launcher" | "project";

export interface MainWindowSize { width: number; height: number; minWidth: number; minHeight: number; resizable: boolean }

/** Keep the launcher values in step with the window in tauri.conf.json. */
export const MAIN_WINDOW_SIZES: Record<MainWindowKind, MainWindowSize> = {
  launcher: { width: 800, height: 820, minWidth: 560, minHeight: 560, resizable: false },
  project: { width: 1400, height: 900, minWidth: 940, minHeight: 600, resizable: true },
};

/**
 * Which window the current state calls for; null = leave the window as it is (still
 * loading, so the screen that is up stays up).
 */
export function wantedMainWindow(s: { picking: boolean; loading: boolean; hasProject: boolean; failed: boolean }): MainWindowKind | null {
  if (s.picking) return "launcher";
  if (s.loading) return null;
  if (s.hasProject) return "project";
  return s.failed ? "launcher" : null;
}

/** The window's own colour, seen for a moment at the edges when it is resized or opened. */
export function windowBackground(): string {
  return document.documentElement.getAttribute("data-theme") === "light" ? "#f7f8fa" : "#111111";
}

export async function syncWindowBackground(): Promise<void> {
  try {
    const { getCurrentWebviewWindow } = await import("@tauri-apps/api/webviewWindow");
    await getCurrentWebviewWindow().setBackgroundColor(windowBackground());
  } catch {
    // Cosmetic only.
  }
}

async function doSwitch(kind: MainWindowKind, render: () => void): Promise<void> {
  // One refused or failed call must not stop the rest, above all not show().
  const attempt = async (fn: () => Promise<unknown>) => { try { await fn(); } catch (e) { console.warn("[main window]", e); } };

  const { getCurrentWindow, LogicalSize } = await import("@tauri-apps/api/window");
  const win = getCurrentWindow();
  const size = MAIN_WINDOW_SIZES[kind];
  let fullscreen = false;
  await attempt(async () => { fullscreen = await win.isFullscreen(); });

  // Hiding a full-screen window leaves an empty macOS Space behind, so that one stays up.
  if (!fullscreen) await attempt(() => win.hide());
  try {
    await attempt(() => win.setResizable(size.resizable));
    await attempt(() => win.setMinSize(new LogicalSize(size.minWidth, size.minHeight)));
    await attempt(() => win.setSize(new LogicalSize(size.width, size.height)));
    await attempt(() => win.center());
    render();
    // Let the page take on the new size and lay out (some systems only do that once shown, so
    // don't wait long). Timers, because animation frames don't run while hidden.
    for (let i = 0; i < 8; i++) {
      await new Promise((r) => setTimeout(r, 20));
      if (i > 0 && Math.abs(window.innerWidth - size.width) < 2) break;
    }
  } finally {
    await attempt(() => win.show());
    await attempt(() => win.setFocus());
  }
}

let queue: Promise<void> = Promise.resolve();

/** Hide, resize, run `render` (must put the new screen in the page synchronously), show. */
export function switchMainWindow(kind: MainWindowKind, render: () => void): Promise<void> {
  queue = queue.then(() => doSwitch(kind, render)).catch((e) => {
    console.warn("[main window]", e);
    render();
  });
  return queue;
}
