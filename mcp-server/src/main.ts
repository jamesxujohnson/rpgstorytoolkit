// RPG Story Toolkit local MCP server (stdio). Lets an AI assistant (Claude Desktop,
// Claude Code, Cursor, …) read and edit a desktop project folder ("vault") through the
// same rules the app uses, instead of editing the files by hand.
//
// It finds projects in, in order:
//   --vault <folder> [<folder>…] / RPGST_VAULT (paths separated by the OS path
//   separator): a project folder, a folder inside one, or a folder of projects;
//   then ~/.rpgstorytoolkit/projects.json, which the desktop app keeps up to date
//   with your recent projects (so it works with no setup).
// --read-only / RPGST_READ_ONLY=1 offers only the tools that read.
//
// Each edit: re-reads .evenstory/project.json, applies the change, writes it back
// atomically (refusing if it changed meanwhile, then redoing the edit on the fresh
// copy), regenerates the engine files exactly like the app, and touches
// .evenstory/external-edit.json so an open app picks the change up live. A backup of
// the project goes to .evenstory/backups/ before the first edit of each session.
import { promises as fsp } from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import * as readline from "node:readline";
import type { Project } from "../../src/types";
import { ConflictError, handleRpc, type LoadedProject, type ProjectInfo, type ProjectStore } from "../../src/mcp/protocol";
import { joinPath, syncRenames, writeGameFiles, type VaultFs } from "../../src/platform/vaultFiles";
import { AI_HEARTBEAT_MS, presenceFileName, stampPresence, type AiPresenceRecord, type PresenceEvent } from "../../src/aiPresence";

const log = (...a: unknown[]) => console.error("[rpgst-mcp]", ...a);

// ── Config ───────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const roots: string[] = [];
let readOnly = /^(1|true|yes)$/i.test(process.env.RPGST_READ_ONLY ?? "");
for (const a of argv) {
  if (a === "--read-only") readOnly = true;
  else if (a.startsWith("--vault=")) roots.push(a.slice(8));
  else if (a && !a.startsWith("--")) roots.push(a); // `--vault <folder> [<folder>…]` or bare folders
}
for (const p of (process.env.RPGST_VAULT ?? "").split(path.delimiter)) if (p.trim()) roots.push(p.trim());

const expandHome = (p: string) => (p === "~" || p.startsWith("~/") || p.startsWith("~\\") ? path.join(os.homedir(), p.slice(1)) : p);
const REGISTRY = path.join(os.homedir(), ".rpgstorytoolkit", "projects.json");

// ── Vault discovery ──────────────────────────────────────────────────────────

const projectFile = (vault: string) => path.join(vault, ".evenstory", "project.json");
const exists = (p: string) => fsp.stat(p).then(() => true, () => false);

async function resolveUp(dir: string): Promise<string | null> {
  let d = path.resolve(dir);
  for (let i = 0; i < 7; i++) {
    if (await exists(projectFile(d))) return d;
    const parent = path.dirname(d);
    if (parent === d) break;
    d = parent;
  }
  return null;
}

async function configuredVaults(): Promise<string[]> {
  const out: string[] = [];
  for (const r of roots.map(expandHome)) {
    const up = await resolveUp(r);
    if (up) { out.push(up); continue; }
    // A folder of projects: look one level down.
    try {
      for (const e of await fsp.readdir(r, { withFileTypes: true })) {
        if (e.isDirectory() && (await exists(projectFile(path.join(r, e.name))))) out.push(path.join(r, e.name));
      }
    } catch { log(`can't read ${r}`); }
  }
  return out;
}

async function registryVaults(): Promise<string[]> {
  try {
    const raw = JSON.parse(await fsp.readFile(REGISTRY, "utf8"));
    const list: any[] = Array.isArray(raw?.projects) ? raw.projects : [];
    const sorted = list.filter((v) => typeof v?.path === "string").sort((a, b) => (Number(b.lastOpened) || 0) - (Number(a.lastOpened) || 0));
    const out: string[] = [];
    for (const v of sorted) if (await exists(projectFile(v.path))) out.push(v.path);
    return out;
  } catch {
    return [];
  }
}

async function allVaults(): Promise<string[]> {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of [...(await configuredVaults()), ...(await registryVaults())]) {
    const key = path.resolve(v);
    if (!seen.has(key)) { seen.add(key); out.push(v); }
  }
  return out;
}

async function readProject(vault: string): Promise<{ project: Project; version: string }> {
  const file = projectFile(vault);
  const st = await fsp.stat(file);
  const project = JSON.parse(await fsp.readFile(file, "utf8")) as Project;
  return { project, version: `${st.mtimeMs}:${st.size}` };
}

// ── Node side of the shared vault writer ─────────────────────────────────────

function nodeFs(vault: string): VaultFs {
  const pruneEmpty = async (dir: string, isRoot: boolean): Promise<boolean> => {
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return false; }
    let empty = true;
    for (const e of entries) {
      if (e.isDirectory() && (await pruneEmpty(path.join(dir, e.name), false))) continue;
      empty = false;
    }
    if (empty && !isRoot) {
      await fsp.rmdir(dir).catch(() => {});
      return true;
    }
    return false;
  };
  return {
    exists,
    read: (p) => fsp.readFile(p, "utf8"),
    write: (p, c) => fsp.writeFile(p, c, "utf8"),
    mkdir: (p) => fsp.mkdir(p, { recursive: true }).then(() => {}),
    rename: async (from, to) => {
      if (!(await exists(from))) throw new Error(`missing ${from}`);
      await fsp.mkdir(path.dirname(to), { recursive: true });
      await fsp.rename(from, to);
    },
    listDir: (p) => fsp.readdir(p),
    deleteFile: (p) => fsp.unlink(p).catch(() => {}),
    // Only used for the app's legacy dialogue/ and datasets/ folders: keep them in the
    // vault's own trash folder rather than deleting anything.
    trash: async (p) => {
      const dir = path.join(vault, ".evenstory", "trash");
      await fsp.mkdir(dir, { recursive: true });
      await fsp.rename(p, path.join(dir, `${path.basename(p)}-${Date.now()}`));
    },
    pruneEmptyDirs: (p) => pruneEmpty(p, true).then(() => {}),
  };
}

const MAX_BACKUPS = 10;
const BACKUP_GAP_MS = 30 * 60 * 1000;
const lastBackupAt = new Map<string, number>();

async function backup(vault: string, project: Project): Promise<void> {
  const now = Date.now();
  if (now - (lastBackupAt.get(vault) ?? 0) < BACKUP_GAP_MS) return;
  const dir = path.join(vault, ".evenstory", "backups");
  await fsp.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await fsp.writeFile(path.join(dir, `${stamp}_before-ai-edit.json`), JSON.stringify(project));
  const all = (await fsp.readdir(dir)).filter((n) => n.endsWith(".json")).sort().reverse();
  for (const old of all.slice(MAX_BACKUPS)) await fsp.unlink(path.join(dir, old)).catch(() => {});
  lastBackupAt.set(vault, now);
}

// ── Store ────────────────────────────────────────────────────────────────────

async function infoFor(vault: string): Promise<ProjectInfo> {
  try {
    const st = await fsp.stat(projectFile(vault));
    const name = JSON.parse(await fsp.readFile(projectFile(vault), "utf8"))?.name;
    return { id: vault, name: String(name || path.basename(vault)), updatedAt: new Date(st.mtimeMs).toISOString() };
  } catch {
    return { id: vault, name: path.basename(vault) };
  }
}

const store: ProjectStore = {
  platform: "desktop",
  readOnly,

  async listProjects() {
    return Promise.all((await allVaults()).map(infoFor));
  },

  async load(ref?: string): Promise<LoadedProject> {
    const vaults = await allVaults();
    let vault: string | undefined;
    if (ref) {
      const r = String(ref).trim().toLowerCase();
      const infos = await Promise.all(vaults.map(infoFor));
      vault =
        infos.find((i) => path.resolve(i.id) === path.resolve(expandHome(String(ref))))?.id ??
        infos.find((i) => i.name.toLowerCase() === r)?.id ??
        infos.find((i) => path.basename(i.id).toLowerCase() === r)?.id;
      if (!vault) {
        const up = await resolveUp(expandHome(String(ref))).catch(() => null);
        if (up) vault = up;
      }
      if (!vault) throw new Error(`No project "${ref}". Known projects: ${infos.map((i) => i.name).join(", ") || "none"}.`);
    } else {
      vault = vaults[0];
      if (!vault) {
        throw new Error(
          "No RPG Story Toolkit project found. Open your project in the desktop app once (it tells this server where your projects are), or start the server with --vault <project folder>."
        );
      }
    }
    const { project, version } = await readProject(vault);
    return { info: { id: vault, name: project.name || path.basename(vault) }, project, version };
  },

  async save(loaded: LoadedProject, next: Project, summary: string) {
    const vault = loaded.info.id;
    const file = projectFile(vault);
    const st = await fsp.stat(file);
    if (`${st.mtimeMs}:${st.size}` !== loaded.version) throw new ConflictError("changed meanwhile");
    await backup(vault, loaded.project);
    const fs = nodeFs(vault);
    // Same order as the app's save: move renamed files, write the project, then the engine files.
    await syncRenames(fs, vault, loaded.project, next).catch((e) => log("renames:", e));
    const tmp = `${file}.${process.pid}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(next, null, 2), "utf8");
    await fsp.rename(tmp, file);
    await writeGameFiles(fs, vault, next).catch((e) => log("engine files:", e));
    await fsp.writeFile(
      joinPath(vault, ".evenstory", "external-edit.json"),
      JSON.stringify({ at: new Date().toISOString(), by: "mcp", summary, nonce: Math.random().toString(36).slice(2) }),
      "utf8"
    );
  },
};

// ── "Your assistant is connected" ────────────────────────────────────────────
// ~/.rpgstorytoolkit/assistants/<client>.json says which app is connected and when it
// last used a tool; the desktop app reads it for its Connect your AI menu. Written when
// the app connects, every 30s while connected, after each tool call, and on disconnect.
// Best effort: never blocks or fails a request.

const PRESENCE_DIR = path.join(os.homedir(), ".rpgstorytoolkit", "assistants");
let presence: AiPresenceRecord | undefined;
let heartbeat: ReturnType<typeof setInterval> | undefined;

let presenceWrites: Promise<void> = Promise.resolve();
function writePresence(rec: AiPresenceRecord): Promise<void> {
  // One write at a time (they share a temp file name).
  presenceWrites = presenceWrites.then(() => {
    const file = path.join(PRESENCE_DIR, presenceFileName(rec.client));
    const tmp = `${file}.${process.pid}.tmp`;
    return fsp
      .mkdir(PRESENCE_DIR, { recursive: true })
      .then(() => fsp.writeFile(tmp, JSON.stringify({ ...rec, pid: process.pid }, null, 2), "utf8"))
      .then(() => fsp.rename(tmp, file))
      .catch((e) => log("presence:", e));
  });
  return presenceWrites;
}

function notePresence(ev: PresenceEvent): void {
  if (!ev.client && !presence) return; // nothing to say until the app has introduced itself
  presence = stampPresence(presence, ev);
  void writePresence(presence);
  if (!heartbeat) {
    heartbeat = setInterval(() => {
      if (!presence) return;
      presence = { ...presence, seenAt: new Date().toISOString() };
      void writePresence(presence);
    }, AI_HEARTBEAT_MS);
  }
}

store.onClient = (info) => notePresence({ client: info.name, clientVersion: info.version });
store.onTool = (name) => notePresence({ tool: name });

async function closePresence(): Promise<void> {
  if (heartbeat) clearInterval(heartbeat);
  if (!presence) return;
  const at = new Date().toISOString();
  await writePresence({ ...presence, seenAt: at, closedAt: at });
}

// ── stdio transport (newline-delimited JSON-RPC) ─────────────────────────────

const send = (msg: unknown) => process.stdout.write(JSON.stringify(msg) + "\n");

// One request at a time, so two edits never race each other.
let queue: Promise<void> = Promise.resolve();
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const text = line.trim();
  if (!text) return;
  queue = queue.then(async () => {
    let msg: any;
    try {
      msg = JSON.parse(text);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    if (Array.isArray(msg)) {
      const out = (await Promise.all(msg.map((m) => handleRpc(m, store)))).filter(Boolean);
      if (out.length) send(out);
      return;
    }
    const res = await handleRpc(msg, store);
    if (res) send(res);
  });
});
rl.on("close", () => { void queue.then(closePresence).then(() => process.exit(0)); });
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { void closePresence().then(() => process.exit(0)); });

log(`ready${readOnly ? " (read-only)" : ""}; ${roots.length ? `vaults: ${roots.join(", ")}` : `using ${REGISTRY}`}`);
