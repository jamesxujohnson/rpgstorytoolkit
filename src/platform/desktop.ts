import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';
import type { Platform, PlatformUser, PlatformProfile, LoadedProject } from './types';
import type { Project } from '../types';
import type { RmDbFile } from '../rmDatabase';
import { createSeedProject, DEFAULT_PROJECT_NAME } from './seedProject';
import { currentSeedLang, seedTextFor } from './seedText';
import { getExperience } from '../persona';
import { joinPath, migrateNonLatinSlugs, syncRenames, writeGameFiles, findEngineRoot, pullRpgMakerDatabase, rpgMakerRoot, isRpgMakerFolder, writeRpgMakerLink, rpgMakerUnclaimed, importRpgMakerEntries, type VaultFs, type EngineRoot } from './vaultFiles';
import { colVaultSegments } from './slugify';

const VAULT_KEY = 'evenstory_vault_path';
const RECENT_KEY = 'evenstory_recent_vaults';
const LOCAL_USER: PlatformUser = { id: 'local', email: undefined };

// ── Vault path helpers (exported so App.tsx can use them) ──────────────────

export function getVaultPath(): string | null {
  return localStorage.getItem(VAULT_KEY);
}

export function setVaultPath(path: string): void {
  localStorage.setItem(VAULT_KEY, path);
}

function basename(path: string): string {
  const trimmed = path.replace(/[/\\]+$/, '');
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return idx >= 0 ? trimmed.slice(idx + 1) : trimmed;
}

function parentDir(path: string): string {
  const trimmed = path.replace(/[/\\]+$/, '');
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return idx > 0 ? trimmed.slice(0, idx) : trimmed;
}

// Turn a project name into a safe single folder segment (keeps spaces/case).
function safeFolderName(name: string): string {
  const cleaned = (name || '')
    .replace(/[/\\:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return cleaned || DEFAULT_PROJECT_NAME;
}

// ── Recent vaults ──────────────────────────────────────────────────────────

export interface RecentVault {
  path: string;
  name: string;
  lastOpened: number;
}

export function getRecentVaults(): RecentVault[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((v) => v && typeof v.path === 'string')
      .map((v) => ({ path: v.path, name: typeof v.name === 'string' ? v.name : basename(v.path), lastOpened: Number(v.lastOpened) || 0 }))
      .sort((a, b) => b.lastOpened - a.lastOpened);
  } catch {
    return [];
  }
}

function saveRecentVaults(list: RecentVault[]): void {
  localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12)));
  void writeAgentRegistry(list.slice(0, 12));
}

// The local MCP server (mcp-server/) can't read the webview's localStorage, so the
// recent-projects list is mirrored to ~/.rpgstorytoolkit/projects.json for it. That's
// how Claude finds your projects with no setup. Best effort: never blocks the app.
export const AGENT_REGISTRY_DIR = '.rpgstorytoolkit';
async function writeAgentRegistry(list: RecentVault[]): Promise<void> {
  try {
    const { homeDir } = await import('@tauri-apps/api/path');
    const dir = joinPath(await homeDir(), AGENT_REGISTRY_DIR);
    await invoke('create_dir_all', { path: dir });
    const body = { note: 'Written by RPG Story Toolkit for its MCP server: your recent projects, newest first.', projects: list };
    await invoke('write_file', { path: joinPath(dir, 'projects.json'), content: JSON.stringify(body, null, 2) });
  } catch (e) {
    console.warn('agent registry write failed:', e);
  }
}

// What the local MCP server says about connected AI apps (~/.rpgstorytoolkit/assistants/,
// see src/aiPresence.ts). Raw JSON per file; the caller parses it. Empty when none.
export async function readAiPresenceFiles(): Promise<unknown[]> {
  try {
    const { homeDir } = await import('@tauri-apps/api/path');
    const dir = joinPath(await homeDir(), AGENT_REGISTRY_DIR, 'assistants');
    if (!(await invoke<boolean>('file_exists', { path: dir }))) return [];
    const names = (await invoke<string[]>('list_dir', { path: dir })).filter((n) => n.endsWith('.json')).slice(0, 20);
    const out: unknown[] = [];
    for (const n of names) {
      try { out.push(JSON.parse(await invoke<string>('read_file', { path: joinPath(dir, n) }))); } catch { /* half-written or odd: skip */ }
    }
    return out;
  } catch {
    return [];
  }
}

// Refresh the registry once per launch (covers projects opened before this existed).
export function syncAgentRegistry(): void {
  void writeAgentRegistry(getRecentVaults());
}

export function addRecentVault(path: string, name?: string): void {
  const clean = path.replace(/[/\\]+$/, '');
  const rest = getRecentVaults().filter((v) => v.path !== clean);
  const prevName = getRecentVaults().find((v) => v.path === clean)?.name;
  saveRecentVaults([{ path: clean, name: name || prevName || basename(clean), lastOpened: Date.now() }, ...rest]);
}

export function updateRecentVaultName(path: string, name: string | undefined | null): void {
  if (!name) return;
  const clean = path.replace(/[/\\]+$/, '');
  const list = getRecentVaults().map((v) => (v.path === clean ? { ...v, name } : v));
  saveRecentVaults(list);
}

export function removeRecentVault(path: string): void {
  saveRecentVaults(getRecentVaults().filter((v) => v.path !== path));
}

// True if a folder actually contains a vault (.evenstory/project.json).
export async function vaultExists(path: string): Promise<boolean> {
  try {
    return await fsExists(projectFilePath(path));
  } catch {
    return false;
  }
}

// Walk UP from a picked folder looking for an existing vault (handles the user
// drilling too deep). Returns the vault root if found within a few levels, else null.
export async function resolveVaultRoot(picked: string): Promise<string | null> {
  let dir = picked.replace(/[/\\]+$/, '');
  for (let i = 0; i < 6; i++) {
    if (await vaultExists(dir)) return dir;
    const idx = Math.max(dir.lastIndexOf('/'), dir.lastIndexOf('\\'));
    if (idx <= 0) break;
    const parent = dir.slice(0, idx);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

// Open an EXISTING vault. Returns null if cancelled. Throws NOT_A_VAULT_ERROR
// if the picked folder isn't (and isn't inside) a vault — we never adopt an
// arbitrary folder as a vault here; use createVaultFolder() to make a new one.
export const NOT_A_VAULT_ERROR = 'NOT_A_VAULT';

export async function pickVaultFolder(): Promise<string | null> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || Array.isArray(selected)) return null;
  const raw = (selected as string).replace(/[/\\]+$/, '');
  // If they picked somewhere inside an existing vault, snap to the vault root.
  const existing = await resolveVaultRoot(raw);
  if (!existing) throw new Error(NOT_A_VAULT_ERROR);
  setVaultPath(existing);
  addRecentVault(existing);
  return existing;
}

// Create a NEW vault. The user picks a PARENT folder and we create a dedicated
// vault subfolder inside it — we never adopt the picked folder itself as the
// vault root. This is a safety measure: deleting a project trashes the whole
// vault folder, so turning e.g. Downloads into the vault root would trash
// everything in Downloads. Returns the new vault root, or null if cancelled.
export async function createVaultFolder(): Promise<string | null> {
  const selected = await open({ directory: true, multiple: false });
  if (!selected || Array.isArray(selected)) return null;
  const parent = (selected as string).replace(/[/\\]+$/, '');

  // If they picked an existing vault (or somewhere inside one), just open it
  // rather than nesting a new vault within it.
  const existing = await resolveVaultRoot(parent);
  if (existing) {
    setVaultPath(existing);
    addRecentVault(existing);
    return existing;
  }

  // Pick a unique subfolder name inside the chosen parent.
  const base = safeFolderName(seedTextFor(currentSeedLang()).projectName);
  let name = base;
  for (let n = 2; await fsExists(joinPath(parent, name)); n++) {
    name = `${base} ${n}`;
  }
  const root = joinPath(parent, name);
  await fsMkdir(evenstoryDir(root)); // creates the vault root + .evenstory
  setVaultPath(root);
  addRecentVault(root);
  return root;
}

// Rename the on-disk vault folder to match a new project name, keeping it inside
// the same parent. Updates the stored vault path + recents entry. Returns the new
// vault root path. Best-effort: on any failure it leaves things untouched and
// returns the current path. (No-op on the web.)
export async function renameVaultFolder(newName: string): Promise<string | null> {
  const current = getVaultPath();
  if (!current) return null;

  try {
    const parent = parentDir(current);
    const desired = safeFolderName(newName);
    if (desired === basename(current)) return current; // already matches

    // Find a unique target name within the parent folder.
    let target = desired;
    for (let n = 2; await fsExists(joinPath(parent, target)); n++) {
      target = `${desired} ${n}`;
    }
    const newPath = joinPath(parent, target);
    if (newPath === current) return current;

    await fsRename(current, newPath);

    // Move the localStorage pointers from the old path to the new one.
    const prevName = getRecentVaults().find((v) => v.path === current)?.name;
    removeRecentVault(current);
    setVaultPath(newPath);
    addRecentVault(newPath, newName || prevName);
    return newPath;
  } catch (e) {
    console.warn('renameVaultFolder failed:', e);
    return current;
  }
}

// True if `path` is `ancestor` itself or nested somewhere inside it.
function isWithin(path: string, ancestor: string): boolean {
  const a = ancestor.replace(/[/\\]+$/, '') + '/';
  const p = path.replace(/[/\\]+$/, '') + '/';
  return p === a || p.startsWith(a);
}

// Move the vault folder to an entirely new location on disk. The user picks the
// new PARENT folder (not the vault itself, matching createVaultFolder/pickVaultFolder);
// we keep the same folder name inside it, deduped if one already exists there.
// Rust falls back to copy+delete when the destination is on a different
// filesystem/drive (plain rename can't cross devices). Returns the new vault
// root, or null if cancelled. Throws 'ALREADY_HERE' / 'MOVE_INTO_SELF' for those
// specific invalid picks so the caller can show a friendly message.
export async function moveVaultFolder(): Promise<string | null> {
  const current = getVaultPath();
  if (!current) return null;

  const selected = await open({ directory: true, multiple: false });
  if (!selected || Array.isArray(selected)) return null;
  const newParent = (selected as string).replace(/[/\\]+$/, '');

  if (newParent === parentDir(current)) throw new Error('ALREADY_HERE');
  if (isWithin(newParent, current)) throw new Error('MOVE_INTO_SELF');

  const name = basename(current);
  let target = name;
  for (let n = 2; await fsExists(joinPath(newParent, target)); n++) {
    target = `${name} ${n}`;
  }
  const newPath = joinPath(newParent, target);

  await invoke('move_dir', { from: current, to: newPath });

  const prevName = getRecentVaults().find((v) => v.path === current)?.name;
  removeRecentVault(current);
  setVaultPath(newPath);
  addRecentVault(newPath, prevName);
  return newPath;
}

// Open a previously-used vault. Returns false if it can no longer be found.
export async function openRecentVault(path: string): Promise<boolean> {
  if (!(await vaultExists(path))) return false;
  setVaultPath(path);
  addRecentVault(path);
  return true;
}

// ── Path helpers ───────────────────────────────────────────────────────────

// joinPath (vaultFiles.ts) builds every vault path.
function evenstoryDir(vault: string): string {
  return joinPath(vault, ".evenstory");
}

function projectFilePath(vault: string): string {
  return joinPath(vault, ".evenstory", "project.json");
}

// ── Rust command wrappers ──────────────────────────────────────────────────

async function fsExists(path: string): Promise<boolean> {
  return invoke<boolean>('file_exists', { path });
}

async function fsRead(path: string): Promise<string> {
  return invoke<string>('read_file', { path });
}

async function fsWrite(path: string, content: string): Promise<void> {
  return invoke('write_file', { path, content });
}

async function fsMkdir(path: string): Promise<void> {
  return invoke('create_dir_all', { path });
}

async function fsRename(from: string, to: string): Promise<void> {
  return invoke('rename_path', { from, to });
}

// The Tauri side of the shared vault writer (vaultFiles.ts).
const tauriFs: VaultFs = {
  exists: fsExists,
  read: fsRead,
  write: fsWrite,
  mkdir: fsMkdir,
  rename: fsRename,
  listDir: (path) => invoke<string[]>('list_dir', { path }),
  deleteFile: (path) => invoke('delete_file', { path }),
  trash: (path) => invoke('trash_path', { path }),
  pruneEmptyDirs: (path) => invoke('prune_empty_dirs', { path }),
};

// The game project (Godot / Unity / RPG Maker MZ) the open vault sits in, if any, for
// the Engine files dialog.
export async function detectVaultEngine(vault?: string): Promise<EngineRoot | null> {
  const v = vault ?? getVaultPath();
  if (!v) return null;
  return findEngineRoot(tauriFs, v).catch(() => null);
}

// The RPG Maker project the database syncs with (linked, or around the vault).
export async function getRpgMakerProject(): Promise<{ dir: string; linked: boolean } | null> {
  const v = getVaultPath();
  return v ? rpgMakerRoot(tauriFs, v) : null;
}
// Choose an RPG Maker MZ / MV project folder to sync with. Accepts the project folder or any
// folder inside it (e.g. data/). Returns the folder, null when cancelled; throws when the
// chosen folder isn't in an RPG Maker project.
export async function pickRpgMakerProject(): Promise<string | null> {
  const v = getVaultPath();
  if (!v) return null;
  const selected = await open({ directory: true, multiple: false });
  if (!selected || Array.isArray(selected)) return null;
  const parts = String(selected).replace(/\\/g, '/').replace(/\/+$/, '').split('/');
  for (let up = 0; up <= 3 && parts.length - up >= 1; up++) {
    const dir = parts.slice(0, parts.length - up).join('/') || '/';
    if (await isRpgMakerFolder(tauriFs, dir)) { await writeRpgMakerLink(tauriFs, v, dir); return dir; }
  }
  throw new Error('NOT_RPGMAKER');
}
export async function unlinkRpgMakerProject(): Promise<void> {
  const v = getVaultPath();
  if (v) await writeRpgMakerLink(tauriFs, v, null);
}
export async function countRpgMakerUnclaimed(map: Record<string, RmDbFile>): Promise<Record<string, number>> {
  const v = getVaultPath();
  return v ? rpgMakerUnclaimed(tauriFs, v, map) : {};
}
export async function importFromRpgMaker(project: Project, map: Record<string, RmDbFile>) {
  const v = getVaultPath();
  return v ? importRpgMakerEntries(tauriFs, v, project, map, () => crypto.randomUUID()) : [];
}

// Edits made in RPG Maker's database to tables synced into it (File → Engine files).
export async function pullVaultRpgMaker(project: Project) {
  const v = getVaultPath();
  if (!v) return { patches: [], changes: [], conflicts: [] };
  return pullRpgMakerDatabase(tauriFs, v, project);
}

// ── Outside edits (the local MCP server) ───────────────────────────────────
// The MCP server (mcp-server/) edits .evenstory/project.json directly and then writes
// .evenstory/external-edit.json. The app polls that small stamp file and, when it
// changes, picks the project up again (merging with any unsaved edits).
export const EXTERNAL_EDIT_FILE = "external-edit.json";

export async function readExternalEditStamp(vault?: string): Promise<string | null> {
  const v = vault ?? getVaultPath();
  if (!v) return null;
  try {
    const path = joinPath(evenstoryDir(v), EXTERNAL_EDIT_FILE);
    if (!(await fsExists(path))) return "";
    return await fsRead(path);
  } catch {
    return null;
  }
}

export async function readVaultProject(vault?: string): Promise<Project | null> {
  const v = vault ?? getVaultPath();
  if (!v) return null;
  try {
    return JSON.parse(await fsRead(projectFilePath(v))) as Project;
  } catch {
    return null;
  }
}

// ── Sync link metadata (vault <-> web project) ──────────────────────────────
export interface VaultSyncMeta {
  webProjectId: string;
  accountId: string;
  lastSyncedAt?: string;
  // Hash of the project as it was at the last sync, so we can detect local edits
  // made since (even across app restarts).
  syncedHash?: string;
  // Web storage paths of assets already uploaded at the last sync, so a push only
  // re-uploads new/changed assets instead of every asset every time.
  syncedAssetPaths?: string[];
}

export async function getVaultSyncMeta(vault?: string): Promise<VaultSyncMeta | null> {
  const v = vault ?? getVaultPath();
  if (!v) return null;
  const path = joinPath(evenstoryDir(v), "sync.json");
  try {
    if (!(await fsExists(path))) return null;
    return JSON.parse(await fsRead(path)) as VaultSyncMeta;
  } catch {
    return null;
  }
}

export async function setVaultSyncMeta(meta: VaultSyncMeta, vault?: string): Promise<void> {
  const v = vault ?? getVaultPath();
  if (!v) return;
  await fsMkdir(evenstoryDir(v));
  await fsWrite(joinPath(evenstoryDir(v), "sync.json"), JSON.stringify(meta, null, 2));
}

// The project as it was at the last sync, in both forms (desktop + web asset paths).
// The baseline for the item-by-item merge (syncMerge.ts). Local file only.
export interface VaultSyncBase {
  local: Project;
  web: Project;
}

export async function getVaultSyncBase(vault?: string): Promise<VaultSyncBase | null> {
  const v = vault ?? getVaultPath();
  if (!v) return null;
  const path = joinPath(evenstoryDir(v), "sync-base.json");
  try {
    if (!(await fsExists(path))) return null;
    const base = JSON.parse(await fsRead(path)) as VaultSyncBase;
    return base?.local && base?.web ? base : null;
  } catch {
    return null;
  }
}

export async function setVaultSyncBase(base: VaultSyncBase, vault?: string): Promise<void> {
  const v = vault ?? getVaultPath();
  if (!v) return;
  await fsMkdir(evenstoryDir(v));
  await fsWrite(joinPath(evenstoryDir(v), "sync-base.json"), JSON.stringify(base));
}

// ── Local backups (.evenstory/backups) ─────────────────────────────────────
// Written before sync overwrites/merges so a sync can always be undone. Project
// data only (asset files are never deleted by a sync). The newest MAX are kept.
const MAX_BACKUPS = 10;

export interface VaultBackup {
  file: string;   // e.g. 2026-09-30T10-11-12-000Z_before-pull.json
  date: Date;
  reason: string; // e.g. "before-pull"
}

export async function writeVaultBackup(project: Project, reason: string, vault?: string): Promise<void> {
  const v = vault ?? getVaultPath();
  if (!v) return;
  const dir = joinPath(evenstoryDir(v), "backups");
  await fsMkdir(dir);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await fsWrite(joinPath(dir, `${stamp}_${reason}.json`), JSON.stringify(project));
  const all = await listVaultBackups(v);
  for (const old of all.slice(MAX_BACKUPS)) {
    await invoke('delete_file', { path: joinPath(dir, old.file) }).catch(() => {});
  }
}

// Newest first.
export async function listVaultBackups(vault?: string): Promise<VaultBackup[]> {
  const v = vault ?? getVaultPath();
  if (!v) return [];
  let names: string[] = [];
  try {
    names = await invoke<string[]>('list_dir', { path: joinPath(evenstoryDir(v), "backups") });
  } catch {
    return [];
  }
  return names
    .filter((n) => n.endsWith(".json"))
    .map((file) => {
      const m = file.match(/^(\d{4}-\d{2}-\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z_(.+)\.json$/);
      const date = m ? new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}.${m[5]}Z`) : new Date(0);
      return { file, date, reason: m?.[6] ?? "" };
    })
    .sort((a, b) => b.file.localeCompare(a.file));
}

export async function readVaultBackup(file: string, vault?: string): Promise<Project> {
  const v = vault ?? getVaultPath();
  if (!v) throw new Error("No project open.");
  return JSON.parse(await fsRead(joinPath(evenstoryDir(v), "backups", file))) as Project;
}

// Whether an asset (vault storage path, as stored on AssetFile.path) exists on disk.
export async function vaultAssetExists(storagePath: string, vault?: string): Promise<boolean> {
  const v = vault ?? getVaultPath();
  if (!v || !storagePath) return false;
  return fsExists(vaultAssetPath(v, storagePath)).catch(() => false);
}

// ── Asset helpers ──────────────────────────────────────────────────────────

// ── Vault asset reconcile ──────────────────────────────────────────────────
// Files are often added straight into a record's folder in the vault (assets/<table>/<record ID>/,
// any depth) instead of through Upload. These keep the project's asset lists matching the disk:
// listVaultAssetFiles() reads what's there, reconcileVaultAssets() makes each record's asset list match
// its folder, as if the change had been made in the app:
//   - moved (same name, elsewhere in the record's folder) → the entry follows it;
//   - renamed (gone, and one new file in the folder with the same size and extension) → the entry
//     follows it and takes the new name;
//   - deleted → the entry goes (and the record's icon, if it was that one);
//   - new → attached.
// Moved and renamed entries keep their id, so a record's icon still points at them.

// Engine sidecar files that sit next to assets but aren't assets (Godot .import / .uid, Unity .meta).
const SIDECAR_FILE = /\.(import|uid|meta|tmp)$|^thumbs\.db$|^desktop\.ini$/i;

// Every file under the vault's assets/ folder: [path relative to assets/, size].
export async function listVaultAssetFiles(vault?: string): Promise<Array<[string, number]>> {
  const v = vault ?? getVaultPath();
  if (!v) return [];
  const files = await invoke<Array<[string, number]>>('list_files_recursive', { path: joinPath(v, 'assets') })
    .catch(() => [] as Array<[string, number]>);
  return files.filter(([p]) => !SIDECAR_FILE.test(p.split('/').pop() ?? ''));
}

// The project with its asset lists matched to `files` (from listVaultAssetFiles), or null if nothing
// needed changing. Only records' own folders are looked at; a file outside every record's folder is
// left alone. Callers must not pass an empty listing for a vault that has files (a failed read would
// otherwise read as "everything deleted") — App's reconcileAssetsFromDisk() skips an empty one.
export function reconcileVaultAssets(project: Project, files: Array<[string, number]>): Project | null {
  const sizes = new Map(files);
  const colSlugs = (project.collections ?? []).map((c) => colVaultSegments(c.folderPath, c.name).join('/'));
  let changed = false;
  const collections = (project.collections ?? []).map((col, ci) => {
    if (col.assetsEnabled === false) return col;
    const colSlug = colSlugs[ci];
    // A deeper table's folder nested under this one (world/ vs world/locations/) isn't this table's.
    const deeper = colSlugs.filter((s) => s !== colSlug && s.startsWith(colSlug + '/'));
    let colChanged = false;
    const rows = (col.rows ?? []).map((row) => {
      const entityKey = String(row.values?.['id'] ?? '') || String(row.id ?? '');
      if (!entityKey) return row;
      const folder = `${colSlug}/${entityKey}/`;
      const here = files
        .map(([p]) => p)
        .filter((p) => p.startsWith(folder) && !deeper.some((d) => p.startsWith(d + '/')));
      const assets = [...(row.assets ?? [])];
      const claimed = new Set(assets.map((a) => a.path).filter((p) => sizes.has(p)));
      let rowChanged = false;
      // Moved: same file name, now somewhere else in this record's folder.
      for (let i = 0; i < assets.length; i++) {
        const a = assets[i];
        if (sizes.has(a.path)) continue;
        const name = a.name || a.path.split('/').pop() || '';
        const found = here.find((p) => !claimed.has(p) && p.split('/').pop() === name);
        if (found) {
          assets[i] = { ...a, path: found };
          claimed.add(found);
          rowChanged = true;
        }
      }
      // Renamed: the file's gone and exactly one new file here matches its size and extension.
      const ext = (p: string) => (p.split('.').pop() ?? '').toLowerCase();
      for (let i = 0; i < assets.length; i++) {
        const a = assets[i];
        if (sizes.has(a.path)) continue;
        const candidates = here.filter((p) => !claimed.has(p) && sizes.get(p) === a.size && ext(p) === ext(a.path));
        if (candidates.length === 1) {
          const found = candidates[0];
          assets[i] = { ...a, path: found, name: found.split('/').pop() ?? a.name };
          claimed.add(found);
          rowChanged = true;
        }
      }
      // Deleted: still missing after all that. Not if the record's folder is empty or gone, though —
      // that's more likely a folder that's moved or not there right now than every file deleted, and
      // wiping a record's assets for it would be hard to undo.
      let profileAssetId = row.profileAssetId;
      for (let i = assets.length - 1; i >= 0 && here.length > 0; i--) {
        if (sizes.has(assets[i].path)) continue;
        if (assets[i].id === profileAssetId) profileAssetId = undefined;
        assets.splice(i, 1);
        rowChanged = true;
      }
      // New: in the folder, not on the record yet.
      for (const p of here) {
        if (claimed.has(p)) continue;
        assets.push({
          id: crypto.randomUUID(),
          name: p.split('/').pop() ?? p,
          mime: guessMime(p),
          size: sizes.get(p) ?? 0,
          path: p,
          createdAt: new Date().toISOString(),
        });
        claimed.add(p);
        rowChanged = true;
      }
      if (!rowChanged) return row;
      colChanged = true;
      return { ...row, assets, profileAssetId };
    });
    if (!colChanged) return col;
    changed = true;
    return { ...col, rows };
  });
  return changed ? { ...project, collections } : null;
}

function vaultAssetPath(vault: string, storagePath: string): string {
  return joinPath(vault, "assets", storagePath);
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function guessMime(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
    mp4: 'video/mp4', pdf: 'application/pdf',
  };
  return map[ext] ?? 'application/octet-stream';
}

// ── Platform implementation ────────────────────────────────────────────────

export const desktopPlatform: Platform = {
  async openExternal(url: string): Promise<void> {
    await invoke('open_url', { url });
  },

  async getUser(): Promise<PlatformUser | null> {
    return LOCAL_USER;
  },

  async signOut(): Promise<void> {},

  async loadProfile(_userId: string): Promise<PlatformProfile | null> {
    return { username: 'Local', avatarPath: null, isPro: true };
  },

  // Desktop is vault-based; multi-project is a web concept. These keep the
  // Platform interface satisfied.
  async listProjects(): Promise<{ id: string; name: string; updatedAt?: string }[]> {
    const vault = getVaultPath();
    return vault ? [{ id: vault, name: basename(vault) }] : [];
  },
  async createProject(_userId: string, _project: Project): Promise<LoadedProject> {
    throw new Error('createProject is not supported on desktop (use the vault flow).');
  },

  async loadProject(_userId: string, _preferredId?: string): Promise<LoadedProject | null> {
    const vault = getVaultPath();
    if (!vault) return null;

    try {
      // If the vault folder itself is gone, clear the stale path
      if (!(await fsExists(vault))) {
        localStorage.removeItem(VAULT_KEY);
        return null;
      }

      const filePath = projectFilePath(vault);
      const fileExists = await fsExists(filePath);

      if (!fileExists) {
        const blank = createSeedProject(undefined, getExperience());
        await fsMkdir(evenstoryDir(vault));
        await fsWrite(filePath, JSON.stringify(blank, null, 2));
        // Also write the engine-readable files (documents/, tables/, dialogue/) immediately.
        await writeGameFiles(tauriFs, vault, blank).catch((e) => console.warn('seed writeGameFiles failed:', e));
        return { project: blank, rowId: vault };
      }

      const json = await fsRead(filePath);
      const project = JSON.parse(json) as Project;
      // Vaults from before non-Latin table names got their own folders: move
      // those records' asset folders to the new paths (no-op otherwise).
      await migrateNonLatinSlugs(tauriFs, vault, project).catch((e) => console.warn('slug migration failed:', e));
      return { project, rowId: vault };
    } catch (e) {
      const msg = typeof e === 'string' ? e : (e as any)?.message ?? String(e);
      throw new Error(`Vault read failed: ${msg}`);
    }
  },

  async renameCollectionFiles(oldSegments: string[], newSegments: string[]): Promise<void> {
    const vault = getVaultPath();
    if (!vault) return;
    const oldSlug = oldSegments.join('/');
    const newSlug = newSegments.join('/');
    if (oldSlug === newSlug) return;
    if (newSegments.length > 1) {
      const parent = newSegments.slice(0, -1).join('/');
      await fsMkdir(joinPath(vault, "assets", parent)).catch(() => {});
      await fsMkdir(joinPath(vault, "tables", parent)).catch(() => {});
    }
    await fsRename(joinPath(vault, "assets", oldSlug), joinPath(vault, "assets", newSlug)).catch(() => {});
    await fsRename(joinPath(vault, "tables", `${oldSlug}.json`), joinPath(vault, "tables", `${newSlug}.json`)).catch(() => {});
  },

  async renameEntityFolder(colSegments: string[], oldKey: string, newKey: string): Promise<void> {
    const vault = getVaultPath();
    if (!vault) return;
    const colSlug = colSegments.join('/');
    await fsRename(
      joinPath(vault, "assets", colSlug, oldKey),
      joinPath(vault, "assets", colSlug, newKey),
    ).catch(() => {});
  },

  async renameDocumentFile(oldSegments: string[], newSegments: string[]): Promise<void> {
    const vault = getVaultPath();
    if (!vault) return;
    const oldPath = oldSegments.join('/');
    const newPath = newSegments.join('/');
    if (oldPath === newPath) return;
    if (newSegments.length > 1) {
      await fsMkdir(joinPath(vault, "documents", newSegments.slice(0, -1).join('/'))).catch(() => {});
    }
    await fsRename(
      joinPath(vault, "documents", `${oldPath}.md`),
      joinPath(vault, "documents", `${newPath}.md`),
    ).catch(() => {});
  },

  async trashVaultPath(relativePath: string): Promise<void> {
    const vault = getVaultPath();
    if (!vault) return;
    await invoke('trash_path', { path: joinPath(vault, relativePath) }).catch(console.warn);
  },

  async saveProject(rowId: string, project: Project): Promise<void> {
    const vault = rowId;
    try {
      await fsMkdir(evenstoryDir(vault));

      // Diff against the previously saved project to catch any renames
      const filePath = projectFilePath(vault);
      if (await fsExists(filePath)) {
        try {
          const prev = JSON.parse(await fsRead(filePath)) as Project;
          await syncRenames(tauriFs, vault, prev, project);
        } catch (e) {
          console.warn('syncRenames failed:', e);
        }
      }

      await fsWrite(filePath, JSON.stringify(project, null, 2));
      await writeGameFiles(tauriFs, vault, project);
    } catch (e) {
      const msg = typeof e === 'string' ? e : (e as any)?.message ?? String(e);
      throw new Error(`Vault write failed: ${msg}`);
    }
  },

  // Moves the entire vault folder to the system Trash and forgets it.
  async deleteProject(rowId: string): Promise<void> {
    const vault = rowId || getVaultPath();
    if (!vault) return;
    await invoke('trash_path', { path: vault });
    removeRecentVault(vault);
    if (getVaultPath() === vault) localStorage.removeItem(VAULT_KEY);
  },

  async uploadAsset(file: File, storagePath: string): Promise<string> {
    const vault = getVaultPath();
    if (!vault) throw new Error('No vault set');
    const absPath = vaultAssetPath(vault, storagePath);
    const base64 = await fileToBase64(file);
    await invoke('write_file_base64', { path: absPath, data: base64 });
    return storagePath;
  },

  async getAssetUrl(storagePath: string): Promise<string> {
    const vault = getVaultPath();
    if (!vault) return '';
    const absPath = vaultAssetPath(vault, storagePath);
    try {
      const base64 = await invoke<string>('read_file_base64', { path: absPath });
      return `data:${guessMime(storagePath)};base64,${base64}`;
    } catch {
      return '';
    }
  },

  async deleteAsset(storagePath: string): Promise<void> {
    const vault = getVaultPath();
    if (!vault) return;
    await invoke('trash_path', { path: vaultAssetPath(vault, storagePath) });
  },

  async readAssetBytes(storagePath: string): Promise<Uint8Array | null> {
    const vault = getVaultPath();
    if (!vault) return null;
    try {
      const base64 = await invoke<string>('read_file_base64', { path: vaultAssetPath(vault, storagePath) });
      return base64ToBytes(base64);
    } catch {
      return null;
    }
  },

  async renameAssetFile(oldStoragePath: string, newStoragePath: string): Promise<void> {
    const vault = getVaultPath();
    if (!vault || oldStoragePath === newStoragePath) return;
    const from = vaultAssetPath(vault, oldStoragePath);
    const exists = await invoke<boolean>('file_exists', { path: from });
    if (!exists) {
      throw new Error(`File not found in vault: assets/${oldStoragePath}`);
    }
    await invoke('rename_path', { from, to: vaultAssetPath(vault, newStoragePath) });
  },
};
