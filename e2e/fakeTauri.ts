import type { Page } from "@playwright/test";

// The desktop app (Tauri) without Tauri: `__TAURI_INTERNALS__.invoke` answers the app's
// file commands from an in-memory disk (window.__fs), and the folder picker always picks
// /home/me. Call before page.goto.
export async function installFakeTauri(page: Page) {
  await page.addInitScript(() => {
    const files: Record<string, string> = {};
    const dirs = new Set<string>(["/home", "/home/me"]);
    const trash: string[] = [];
    (window as any).__fs = { files, dirs, trash };
    // Every window call in order, with the screen that was up when it was made.
    const windowCalls: { cmd: string; screen: string; width?: number }[] = [];
    (window as any).__windowCalls = windowCalls;
    let cb = 1;
    const norm = (p: string) => p.replace(/\/+$/, "");
    (window as any).__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
      transformCallback: () => cb++,
      unregisterCallback: () => {},
      convertFileSrc: (p: string) => p,
      invoke: async (cmd: string, args: any = {}) => {
        const p = args.path ? norm(args.path) : "";
        if (cmd.startsWith("plugin:window|")) {
          const screen = document.querySelector(".ln") ? "launcher" : document.querySelector(".app-splash") ? "splash" : "project";
          windowCalls.push({ cmd: cmd.slice("plugin:window|".length), screen, width: args.value?.size?.width });
        }
        switch (cmd) {
          case "plugin:dialog|open": return "/home/me";
          case "plugin:path|resolve_directory": return "/home/me";
          case "file_exists": return p in files || dirs.has(p);
          case "create_dir_all": { let cur = ""; for (const s of p.split("/").filter(Boolean)) { cur += "/" + s; dirs.add(cur); } return null; }
          case "write_file": files[p] = args.contents ?? args.content ?? ""; return null;
          case "read_file": if (!(p in files)) throw new Error("no file " + p); return files[p];
          case "list_dir": { const pre = p + "/"; const out = new Set<string>(); for (const k of [...Object.keys(files), ...dirs]) if (k.startsWith(pre)) out.add(k.slice(pre.length).split("/")[0]); return [...out]; }
          case "list_files_recursive": return [];
          case "delete_file": delete files[p]; return null;
          case "trash_path": { trash.push(p); for (const k of Object.keys(files)) if (k === p || k.startsWith(p + "/")) delete files[k]; return null; }
          case "rename_path": case "move_dir": {
            const from = norm(args.from ?? args.oldPath ?? args.src), to = norm(args.to ?? args.newPath ?? args.dst);
            for (const k of Object.keys(files)) if (k === from || k.startsWith(from + "/")) { files[to + k.slice(from.length)] = files[k]; delete files[k]; }
            for (const d of [...dirs]) if (d === from || d.startsWith(from + "/")) { dirs.delete(d); dirs.add(to + d.slice(from.length)); }
            return null;
          }
          default: return null;
        }
      },
    };
  });
}
