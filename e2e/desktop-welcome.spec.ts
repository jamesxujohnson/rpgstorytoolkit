import { test, expect } from "./fixtures";

// The desktop app (Tauri) with a fake backend: `__TAURI_INTERNALS__.invoke` answers the
// app's file commands from an in-memory disk, and the folder picker always picks /home/me.
// Checks that a new desktop project gets the welcome and that the example's files are
// swapped for the visitor's own world in the project folder.
test("desktop: a new project starts with the welcome and becomes the visitor's world", async ({ page }) => {
  await page.addInitScript(() => {
    const files: Record<string, string> = {};
    const dirs = new Set<string>(["/home", "/home/me"]);
    const trash: string[] = [];
    (window as any).__fs = { files, dirs, trash };
    let cb = 1;
    const norm = (p: string) => p.replace(/\/+$/, "");
    (window as any).__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
      transformCallback: () => cb++,
      unregisterCallback: () => {},
      convertFileSrc: (p: string) => p,
      invoke: async (cmd: string, args: any = {}) => {
        const p = args.path ? norm(args.path) : "";
        switch (cmd) {
          case "plugin:dialog|open": return "/home/me";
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
    localStorage.removeItem("evenstory_persona_asked");
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Create new project/ }).first().click();
  await expect(page.getByTestId("welcome-flow")).toBeVisible({ timeout: 20000 });
  await page.getByTestId("welcome-kind-tabletop").click();
  await page.getByTestId("welcome-world").fill("Ashenreach");
  await page.getByTestId("welcome-premise").fill("A drowned kingdom wakes.");
  await page.getByTestId("welcome-next").click();
  await page.getByTestId("welcome-character").fill("Mara Vell");
  await page.getByTestId("welcome-place").fill("Saltmere");
  await page.getByTestId("welcome-create").click();
  await expect(page.getByTestId("first-steps")).toBeVisible({ timeout: 15000 });
  await expect.poll(() => page.evaluate(() => "/home/me/Ashenreach/tables/npcs.json" in (window as any).__fs.files), { timeout: 10000 }).toBe(true);
  const after = await page.evaluate(() => ({ files: Object.keys((window as any).__fs.files).sort(), trash: (window as any).__fs.trash }));
  expect(after.files).toEqual(expect.arrayContaining([
    "/home/me/Ashenreach/documents/session_1.md",
    "/home/me/Ashenreach/tables/npcs.json",
  ]));
  // The example's Getting started / Emberfall / tables went to the Trash, nothing else did.
  expect(after.files.filter((f: string) => /getting_started|emberfall|characters|items/.test(f))).toEqual([]);
  expect(after.trash).toHaveLength(5);
  await expect(page.getByTestId("first-steps")).not.toContainText(/account/i);
  await expect(page.getByTestId("first-steps")).toContainText("of 5");
  const proj = await page.evaluate(() => JSON.parse((window as any).__fs.files["/home/me/Ashenreach/.evenstory/project.json"] || "null"));
  expect(proj?.name).toBe("Ashenreach");
  expect(proj?.collections.map((c: any) => c.name)).toEqual(["NPCs", "Locations", "Factions"]);
});
