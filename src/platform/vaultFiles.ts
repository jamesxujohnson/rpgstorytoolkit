// Engine-readable vault files (documents/*.md, tables/*.json, conditions/*.json) and the
// on-disk renames that follow project renames. Shared by the desktop app (Tauri FS
// commands) and the local MCP server (Node fs), each passing its own VaultFs, so both
// write exactly the same files. No Tauri imports here.
import type { Project, EntityLink } from '../types';
import { toSlug, legacyToSlug, docVaultSegments, colVaultSegments } from './slugify';
import { richContentToMarkdown, type ResolvedLink } from './docMarkdown';
import { buildDatasetFile } from '../dialogueExport';
import { pullTable, pushTable, rmStringify, claimEntries, unclaimedCount, type RmBaseTable, type RmChange, type RmConflict, type RmPatch, type RmDbFile } from '../rmDatabase';
import { buildCollectionExport, buildEngineFiles, conditionSlugs, resolveFormats, FORMAT_FOLDER, type EngineFile } from '../engineFormats';

export interface VaultFs {
  exists(path: string): Promise<boolean>;
  read(path: string): Promise<string>;
  write(path: string, content: string): Promise<void>;
  mkdir(path: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  listDir(path: string): Promise<string[]>;
  deleteFile(path: string): Promise<void>;
  trash(path: string): Promise<void>;
  pruneEmptyDirs(path: string): Promise<void>;
}

// Join path segments with "/" (Windows accepts forward slashes, and the Rust fs
// commands pass straight to std::fs, which handles mixed separators). Trims stray
// separators so we never produce "a//b". Keeps the first segment's root (e.g.
// "C:\\Users\\x" or "/Users/x") intact.
export function joinPath(...parts: Array<string | undefined>): string {
  const segs = parts.map((p) => String(p ?? "")).filter((p, i) => p.length > 0 || i === 0);
  return segs
    .map((s, i) => {
      if (i > 0) s = s.replace(/^[/\\]+/, "");
      if (i < segs.length - 1) s = s.replace(/[/\\]+$/, "");
      return s;
    })
    .join("/");
}


// ── Export builders ────────────────────────────────────────────────────────

// Builds a link resolver bound to a document's folder depth, so relative paths
// back to collections/ are correct for grouped (nested) documents.
function makeLinkResolver(project: Project, doc: Project['documents'][number]) {
  const upToRoot = '../'.repeat(docVaultSegments(doc.folderPath, doc.title).length);
  return (collectionId: string, entityId: string): ResolvedLink | null => {
    const col = project.collections.find(c => c.id === collectionId);
    if (!col) return null;
    const row = col.rows.find(r => r.id === entityId);
    const anchor = String(row?.values['id'] ?? entityId);
    return { path: `${upToRoot}tables/${colVaultSegments(col.folderPath, col.name).join('/')}.json`, anchor };
  };
}

// Fallback for documents with no rich content: inject links into plain text.
function injectEntityLinksPlain(
  content: string,
  links: EntityLink[],
  resolve: (c: string, e: string) => ResolvedLink | null,
): string {
  const ordered = links
    .filter(l => l.start >= 0 && l.end <= content.length && l.start < l.end)
    .slice()
    .sort((a, b) => b.start - a.start); // right-to-left so offsets stay valid
  let result = content;
  for (const link of ordered) {
    const resolved = resolve(link.collectionId, link.entityId);
    if (!resolved) continue;
    const text = content.slice(link.start, link.end);
    const md = `[${text}](${resolved.path}#${resolved.anchor})`;
    result = result.slice(0, link.start) + md + result.slice(link.end);
  }
  return result;
}

export function buildDocumentMarkdown(project: Project, doc: Project['documents'][number]): string {
  const lines: string[] = [];
  if (doc.title) lines.push(`# ${doc.title}`, '');

  const resolve = makeLinkResolver(project, doc);
  const links = doc.entityLinks ?? [];

  // Prefer rich content (preserves headings/bold/italic/lists); fall back to plain text.
  let body = richContentToMarkdown(doc.richContent, links, resolve);
  if (body === null) body = injectEntityLinksPlain(doc.content ?? '', links, resolve);

  if (body) lines.push(body);
  return lines.join('\n');
}

export async function syncRenames(fs: VaultFs, vault: string, prev: Project, next: Project): Promise<void> {
  for (const nextCol of next.collections) {
    const prevCol = prev.collections.find(c => c.id === nextCol.id);
    if (!prevCol) continue;

    const oldColParts = colVaultSegments(prevCol.folderPath, prevCol.name);
    const newColParts = colVaultSegments(nextCol.folderPath, nextCol.name);
    const oldColSlug = oldColParts.join('/');
    const newColSlug = newColParts.join('/');

    // Entity key renames — do inside old collection folder first
    for (const nextRow of nextCol.rows) {
      const prevRow = prevCol.rows.find(r => r.id === nextRow.id);
      if (!prevRow) continue;
      const oldKey = String(prevRow.values['id'] ?? '');
      const newKey = String(nextRow.values['id'] ?? '');
      if (oldKey && newKey && oldKey !== newKey) {
        await fs.rename(
          joinPath(vault, "assets", oldColSlug, oldKey),
          joinPath(vault, "assets", oldColSlug, newKey),
        ).catch((e) => console.warn('entity folder rename failed:', e));
      }
    }

    // Collection rename / regroup / move
    if (oldColSlug !== newColSlug) {
      if (newColParts.length > 1) {
        const parent = newColParts.slice(0, -1).join('/');
        await fs.mkdir(joinPath(vault, "assets", parent)).catch(() => {});
        await fs.mkdir(joinPath(vault, "tables", parent)).catch(() => {});
      }
      await fs.rename(joinPath(vault, "assets", oldColSlug), joinPath(vault, "assets", newColSlug))
        .catch((e) => console.warn('collection assets rename failed:', e));
      await fs.rename(joinPath(vault, "tables", `${oldColSlug}.json`), joinPath(vault, "tables", `${newColSlug}.json`))
        .catch((e) => console.warn('collection json rename failed:', e));
    }
  }

  // Document renames/moves (folder path or leaf name changes)
  for (const nextDoc of next.documents) {
    const prevDoc = prev.documents.find(d => d.id === nextDoc.id);
    if (!prevDoc) continue;
    const oldParts = docVaultSegments(prevDoc.folderPath, prevDoc.title);
    const newParts = docVaultSegments(nextDoc.folderPath, nextDoc.title);
    if (oldParts.join('/') !== newParts.join('/')) {
      if (newParts.length > 1) {
        await fs.mkdir(joinPath(vault, "documents", newParts.slice(0, -1).join('/'))).catch(() => {});
      }
      await fs.rename(joinPath(vault, "documents", `${oldParts.join('/')}.md`), joinPath(vault, "documents", `${newParts.join('/')}.md`))
        .catch((e) => console.warn('document rename failed:', e));
    }
  }
}

// Where the vault sits inside a game project, found by walking up from the vault:
// Godot (project.godot), Unity (ProjectSettings/ProjectVersion.txt) or RPG Maker MZ
// (game.rmmzproject). `rel` = the vault's path from that project's folder.
export interface EngineRoot { engine: 'godot' | 'unity' | 'rpgmaker'; rel: string; dir: string }
export async function findEngineRoot(fs: Pick<VaultFs, 'exists'>, vault: string): Promise<EngineRoot | null> {
  const norm = vault.replace(/\\/g, '/').replace(/\/+$/, '');
  const parts = norm.split('/');
  for (let up = 0; up <= 8 && parts.length - up >= 1; up++) {
    const dir = parts.slice(0, parts.length - up).join('/') || '/';
    const rel = parts.slice(parts.length - up).join('/');
    try {
      if (await fs.exists(joinPath(dir, 'project.godot'))) return { engine: 'godot', rel, dir };
      if (await fs.exists(joinPath(dir, 'game.rmmzproject')) || await fs.exists(joinPath(dir, 'Game.rpgproject'))) return { engine: 'rpgmaker', rel, dir };
      if (await fs.exists(joinPath(dir, 'ProjectSettings', 'ProjectVersion.txt'))) return { engine: 'unity', rel, dir };
    } catch { /* unreadable parent: keep walking */ }
    if (parts.length - up <= 1) break;
  }
  return null;
}

// The extra-format files written last time (vault-relative path -> content hash), so
// files of a format that was turned off, or of a renamed table, are removed, and an
// outside edit can be noticed. Only files listed here are ever deleted: anything else
// in those folders is the user's own.
const ENGINE_MANIFEST = '.evenstory/engine-files.json';
// Last content written per absolute path, so an unchanged file isn't written again
// (engines like Godot reload on every write).
const lastWritten = new Map<string, string>();

// Short content hash (FNV-1a), to tell whether a file was changed outside the app.
export function contentHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0') + s.length.toString(16);
}

async function writeExtraFormats(fs: VaultFs, vault: string, project: Project): Promise<void> {
  const root = await findEngineRoot(fs, vault).catch(() => null);
  const files: EngineFile[] = buildEngineFiles(project, {
    inGodot: root?.engine === 'godot',
    rpgMakerFolder: root?.engine === 'rpgmaker' ? [root.rel, 'rpgmaker'].filter(Boolean).join('/') : undefined,
  });
  let previous: Record<string, string> = {}; // path -> hash of what the app wrote
  try {
    if (await fs.exists(joinPath(vault, ENGINE_MANIFEST))) {
      const parsed = JSON.parse(await fs.read(joinPath(vault, ENGINE_MANIFEST)));
      if (parsed?.files && typeof parsed.files === 'object' && !Array.isArray(parsed.files)) previous = parsed.files;
    }
  } catch { /* unreadable manifest: nothing to clean */ }

  // A file the app wrote that was changed outside it (in the engine, a spreadsheet…) is
  // copied to .evenstory/backups/engine-edits/<time>/ before it's replaced or removed,
  // so an outside edit is never silently lost.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupIfEdited = async (rel: string, abs: string): Promise<void> => {
    const known = previous[rel];
    if (!known || /\.(import|meta)$/.test(rel)) return;
    let disk: string;
    try { disk = await fs.read(abs); } catch { return; }
    if (contentHash(disk) === known) return;
    const dest = joinPath(vault, '.evenstory', 'backups', 'engine-edits', stamp, rel);
    await fs.mkdir(dest.split('/').slice(0, -1).join('/')).catch(() => {});
    await fs.write(dest, disk).catch(() => {});
  };

  const hashes: Record<string, string> = {};
  const made = new Set<string>();
  for (const f of files) {
    hashes[f.path] = contentHash(f.content);
    const dir = f.path.split('/').slice(0, -1).join('/');
    const abs = joinPath(vault, f.path);
    // Engine sidecars (.import, .meta) are written once: the engine may rewrite them.
    if (/\.(import|meta)$/.test(f.path) && (await fs.exists(abs))) continue;
    if (lastWritten.get(abs) === f.content && (await fs.exists(abs))) continue;
    if (dir && !made.has(dir)) { await fs.mkdir(joinPath(vault, dir)).catch(() => {}); made.add(dir); }
    if (await fs.exists(abs)) await backupIfEdited(f.path, abs);
    await fs.write(abs, f.content);
    lastWritten.set(abs, f.content);
  }

  const stale = Object.keys(previous).filter((p) => !(p in hashes) && !p.includes('..'));
  for (const p of stale) {
    const abs = joinPath(vault, p);
    lastWritten.delete(abs);
    if (!(await fs.exists(abs))) continue;
    await backupIfEdited(p, abs);
    await fs.deleteFile(abs).catch(() => {});
    // Unity makes a .meta beside every file it sees; take it along.
    if (p.startsWith('unity/') && !p.endsWith('.meta') && (await fs.exists(abs + '.meta'))) {
      await fs.deleteFile(abs + '.meta').catch(() => {});
    }
    // Godot 4.4+ makes a .uid beside every script.
    if (p.endsWith('.gd') && (await fs.exists(abs + '.uid'))) {
      await fs.deleteFile(abs + '.uid').catch(() => {});
    }
  }
  if (stale.length) {
    for (const folder of new Set(stale.map((p) => p.split('/')[0]))) {
      if (!Object.values(FORMAT_FOLDER).includes(folder)) continue;
      await fs.pruneEmptyDirs(joinPath(vault, folder)).catch(() => {});
      // The format's own folder too, once nothing is left in it.
      try { if (!(await fs.listDir(joinPath(vault, folder))).length) await fs.trash(joinPath(vault, folder)).catch(() => {}); } catch { /* ignore */ }
    }
  }
  const changed = Object.keys(hashes).length !== Object.keys(previous).length || Object.entries(hashes).some(([k, h]) => previous[k] !== h);
  if (changed) {
    await fs.mkdir(joinPath(vault, '.evenstory')).catch(() => {});
    await fs.write(joinPath(vault, ENGINE_MANIFEST), JSON.stringify({ files: hashes }, null, 2));
  }
}

export async function writeGameFiles(fs: VaultFs, vault: string, project: Project): Promise<void> {
  const formats = resolveFormats(project.engineFormats);
  const json = formats.data.includes('json');
  const md = formats.documents.includes('md');

  // Every condition (incl. Dialogue) is written to conditions/<slug>.json.
  const usedFiles = new Set<string>();
  if (json) {
    await fs.mkdir(joinPath(vault, "conditions"));
    for (const { ds, slug } of conditionSlugs(project)) {
      usedFiles.add(`${slug}.json`);
      await fs.write(joinPath(vault, "conditions", `${slug}.json`), JSON.stringify(buildDatasetFile(project, ds), null, 2));
    }
  }

  // Prune stale condition files (from renamed/deleted conditions, or all of them when
  // JSON is off) so the folder mirrors state.
  try {
    if (await fs.exists(joinPath(vault, "conditions"))) {
      const existing = await fs.listDir(joinPath(vault, "conditions"));
      for (const name of existing) {
        if (name.endsWith('.json') && !usedFiles.has(name)) {
          await fs.deleteFile(joinPath(vault, "conditions", name)).catch(() => {});
        }
      }
    }
  } catch { /* list_dir unavailable on older desktop builds */ }

  // Migrate away from the old folder names (dialogue/ and the earlier datasets/).
  for (const old of ["dialogue", "datasets"]) {
    if (await fs.exists(joinPath(vault, old))) {
      await fs.trash(joinPath(vault, old)).catch(() => {});
    }
  }

  // One-time migration: the tables folder was previously named "collections".
  if ((await fs.exists(joinPath(vault, "collections"))) && !(await fs.exists(joinPath(vault, "tables")))) {
    await fs.rename(joinPath(vault, "collections"), joinPath(vault, "tables")).catch(() => {});
  }

  if (json) await fs.mkdir(joinPath(vault, "tables"));
  for (const collection of project.collections) {
    const parts = colVaultSegments(collection.folderPath, collection.name);
    const path = joinPath(vault, "tables", `${parts.join('/')}.json`);
    if (!json) {
      // JSON turned off: remove this table's file (only the one the app wrote).
      if (await fs.exists(path)) await fs.deleteFile(path).catch(() => {});
      continue;
    }
    if (parts.length > 1) {
      await fs.mkdir(joinPath(vault, "tables", parts.slice(0, -1).join('/')));
    }
    await fs.write(path, JSON.stringify(buildCollectionExport(collection, project.collections), null, 2));
  }

  if (md) await fs.mkdir(joinPath(vault, "documents"));
  for (const doc of project.documents) {
    const parts = docVaultSegments(doc.folderPath, doc.title);
    const path = joinPath(vault, "documents", `${parts.join('/')}.md`);
    if (!md) {
      if (await fs.exists(path)) await fs.deleteFile(path).catch(() => {});
      continue;
    }
    if (parts.length > 1) {
      await fs.mkdir(joinPath(vault, "documents", parts.slice(0, -1).join('/')));
    }
    await fs.write(path, buildDocumentMarkdown(project, doc));
  }

  // CSV, Godot, Unity, RPG Maker, Ink, Yarn: each in its own folder.
  await writeExtraFormats(fs, vault, project).catch((e) => console.warn('engine formats:', e));
  // Tables put straight into RPG Maker's own database (data/*.json).
  await pushRpgMakerDatabase(fs, vault, project).catch((e) => console.warn('rpg maker database:', e));

  // Clean up any empty folders left behind by renames/regroups
  await fs.pruneEmptyDirs(joinPath(vault, "assets")).catch(() => {});
  await fs.pruneEmptyDirs(joinPath(vault, "tables")).catch(() => {});
  await fs.pruneEmptyDirs(joinPath(vault, "documents")).catch(() => {});

  // Recreate explicitly-created (possibly empty) folders so they persist on disk.
  if (md) for (const folder of project.documentFolders ?? []) {
    if (folder.length) await fs.mkdir(joinPath(vault, "documents", folder.map(toSlug).join('/'))).catch(() => {});
  }
  if (json) for (const folder of project.collectionFolders ?? []) {
    if (folder.length) await fs.mkdir(joinPath(vault, "tables", folder.map(toSlug).join('/'))).catch(() => {});
  }
}

/**
 * One-off move for vaults written before non-Latin names got their own slugs
 * (Dec 2026, see toSlug). A table named e.g. "角色" used to live at
 * assets/untitled/…; its records' asset folders are moved to the new path so their
 * files keep resolving (the asset paths in project.json are rebuilt from the slug on
 * load). Stale derived files (tables/*.json, documents/*.md) at the old path are
 * deleted; they are regenerated at the new path on the next save. Safe to run on
 * every open: it only acts when an old folder exists and the new one doesn't.
 */
export async function migrateNonLatinSlugs(fs: VaultFs, vault: string, project: Project): Promise<void> {
  const legacy = (folderPath: string[] | undefined, leaf: string) =>
    [...(folderPath ?? []).map(legacyToSlug), legacyToSlug(leaf)].join('/');
  const tablePaths = new Set((project.collections ?? []).map((c) => colVaultSegments(c.folderPath, c.name).join('/')));
  const docPaths = new Set((project.documents ?? []).map((d) => docVaultSegments(d.folderPath, d.title).join('/')));

  for (const c of project.collections ?? []) {
    if (!Array.isArray(c.folderPath)) continue;
    const oldSlug = legacy(c.folderPath, c.name);
    const newSlug = colVaultSegments(c.folderPath, c.name).join('/');
    if (oldSlug === newSlug) continue;
    for (const row of c.rows ?? []) {
      if (!row.assets?.length) continue;
      const key = String(row.values?.['id'] ?? '') || String(row.id ?? '');
      if (!key) continue;
      const from = joinPath(vault, 'assets', oldSlug, key);
      const to = joinPath(vault, 'assets', newSlug, key);
      if ((await fs.exists(from)) && !(await fs.exists(to))) {
        await fs.mkdir(joinPath(vault, 'assets', newSlug)).catch(() => {});
        await fs.rename(from, to).catch(() => {});
      }
    }
    if (!tablePaths.has(oldSlug)) {
      const stale = joinPath(vault, 'tables', `${oldSlug}.json`);
      if (await fs.exists(stale)) await fs.deleteFile(stale).catch(() => {});
    }
  }
  for (const d of project.documents ?? []) {
    if (!Array.isArray(d.folderPath)) continue;
    const oldSlug = legacy(d.folderPath, d.title);
    if (oldSlug === docVaultSegments(d.folderPath, d.title).join('/') || docPaths.has(oldSlug)) continue;
    const stale = joinPath(vault, 'documents', `${oldSlug}.md`);
    if (await fs.exists(stale)) await fs.deleteFile(stale).catch(() => {});
  }
}


// ── RPG Maker MZ database (two-way) ─────────────────────────────────────────
// Tables mapped in File → Engine files go into the RPG Maker project's own data/*.json
// (pure logic in src/rmDatabase.ts). The sync state lives in .evenstory/rpgmaker-db.json:
// per table, what each value was in RPGST and in the file at the last sync, plus a hash of
// each database file as RPGST last left it (a file changed since is backed up before RPGST
// writes it, to .evenstory/backups/rpgmaker/<time>/).
const RM_BASE = '.evenstory/rpgmaker-db.json';
interface RmBaseState { tables: Record<string, RmBaseTable>; hashes: Record<string, string> }

// The RPG Maker project can also live somewhere else than around the vault (so RPG Maker's
// Deployment, which copies everything in its folder, never ships the story): its folder is
// then remembered in .evenstory/engine-link.json (this device's path; not project data).
const ENGINE_LINK = '.evenstory/engine-link.json';
export const isRpgMakerFolder = async (fs: Pick<VaultFs, 'exists'>, dir: string) =>
  (await fs.exists(joinPath(dir, 'game.rmmzproject')).catch(() => false)) || (await fs.exists(joinPath(dir, 'Game.rpgproject')).catch(() => false));
export async function readRpgMakerLink(fs: VaultFs, vault: string): Promise<string | null> {
  try {
    if (!(await fs.exists(joinPath(vault, ENGINE_LINK)))) return null;
    const v = JSON.parse(await fs.read(joinPath(vault, ENGINE_LINK)))?.rpgmaker;
    return typeof v === 'string' && v ? v : null;
  } catch { return null; }
}
export async function writeRpgMakerLink(fs: VaultFs, vault: string, dir: string | null): Promise<void> {
  await fs.mkdir(joinPath(vault, '.evenstory')).catch(() => {});
  await fs.write(joinPath(vault, ENGINE_LINK), JSON.stringify(dir ? { rpgmaker: dir } : {}, null, 2));
}
// The RPG Maker project the database syncs with: the linked folder, else one around the vault.
export async function rpgMakerRoot(fs: VaultFs, vault: string): Promise<{ dir: string; linked: boolean } | null> {
  const link = await readRpgMakerLink(fs, vault);
  if (link && (await isRpgMakerFolder(fs, link))) return { dir: link, linked: true };
  const root = await findEngineRoot(fs, vault).catch(() => null);
  return root?.engine === 'rpgmaker' ? { dir: root.dir, linked: false } : null;
}

interface RmContext { dataDir: string; map: [string, RmDbFile][]; base: RmBaseState }
async function rmContext(fs: VaultFs, vault: string, project: Project): Promise<RmContext | null> {
  const map = Object.entries(project.engineFormats?.rmDatabase ?? {}) as [string, RmDbFile][];
  if (!map.length) return null;
  const root = await rpgMakerRoot(fs, vault);
  if (!root) return null;
  let base: RmBaseState = { tables: {}, hashes: {} };
  try {
    if (await fs.exists(joinPath(vault, RM_BASE))) {
      const b = JSON.parse(await fs.read(joinPath(vault, RM_BASE)));
      if (b && typeof b === 'object') base = { tables: b.tables ?? {}, hashes: b.hashes ?? {} };
    }
  } catch { /* unreadable: start over (nothing is lost, every value is written again) */ }
  return { dataDir: joinPath(root.dir, 'data'), map, base };
}

async function readRmFile(fs: VaultFs, path: string): Promise<{ text: string; data: unknown[] } | null> {
  try {
    if (!(await fs.exists(path))) return null;
    const text = await fs.read(path);
    const data = JSON.parse(text);
    return Array.isArray(data) ? { text, data } : null;
  } catch { return null; } // missing, or caught mid-write by RPG Maker: try again next time
}

export async function pushRpgMakerDatabase(fs: VaultFs, vault: string, project: Project): Promise<void> {
  const ctx = await rmContext(fs, vault, project);
  if (!ctx) return;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let backedUp = false;
  const next: RmBaseState = { tables: {}, hashes: { ...ctx.base.hashes } };
  for (const [cid, file] of ctx.map) {
    const collection = project.collections.find((c) => c.id === cid);
    if (!collection) continue;
    const path = joinPath(ctx.dataDir, `${file}.json`);
    const disk = await readRmFile(fs, path);
    if (!disk) { if (ctx.base.tables[cid]) next.tables[cid] = ctx.base.tables[cid]; continue; }
    const res = pushTable(collection, file, disk.data, ctx.base.tables[cid]);
    next.tables[cid] = res.base;
    if (res.changed) {
      if (ctx.base.hashes[file] !== contentHash(disk.text)) {
        const dir = joinPath(vault, '.evenstory', 'backups', 'rpgmaker', stamp);
        await fs.mkdir(dir).catch(() => {});
        await fs.write(joinPath(dir, `${file}.json`), disk.text).catch(() => {});
        backedUp = true;
      }
      const text = rmStringify(res.data);
      await fs.write(path, text);
      next.hashes[file] = contentHash(text);
    } else next.hashes[file] = contentHash(disk.text);
  }
  const before = JSON.stringify(ctx.base);
  if (JSON.stringify(next) !== before) {
    await fs.mkdir(joinPath(vault, '.evenstory')).catch(() => {});
    await fs.write(joinPath(vault, RM_BASE), JSON.stringify(next));
  }
  // Keep the newest 10 backup sets.
  if (backedUp) {
    try {
      const dir = joinPath(vault, '.evenstory', 'backups', 'rpgmaker');
      const sets = (await fs.listDir(dir)).sort();
      for (const old of sets.slice(0, Math.max(0, sets.length - 10))) await fs.trash(joinPath(dir, old)).catch(() => {});
    } catch { /* ignore */ }
  }
}

// Edits made in RPG Maker since the last sync: cell patches to apply to the project, a change
// list ({source, item, summary}) and the values edited on both sides (RPGST's are kept).
export async function pullRpgMakerDatabase(fs: VaultFs, vault: string, project: Project): Promise<{ patches: RmPatch[]; changes: RmChange[]; conflicts: RmConflict[] }> {
  const out = { patches: [] as RmPatch[], changes: [] as RmChange[], conflicts: [] as RmConflict[] };
  const ctx = await rmContext(fs, vault, project);
  if (!ctx) return out;
  for (const [cid, file] of ctx.map) {
    const collection = project.collections.find((c) => c.id === cid);
    const base = ctx.base.tables[cid];
    if (!collection || !base) continue;
    const disk = await readRmFile(fs, joinPath(ctx.dataDir, `${file}.json`));
    if (!disk) continue;
    const res = pullTable(collection, file, disk.data, base);
    out.patches.push(...res.patches);
    out.changes.push(...res.changes);
    out.conflicts.push(...res.conflicts);
  }
  return out;
}

// How many entries each mapped database file has that RPGST doesn't sync yet.
export async function rpgMakerUnclaimed(fs: VaultFs, vault: string, map: Record<string, RmDbFile>): Promise<Record<string, number>> {
  const root = await rpgMakerRoot(fs, vault);
  const out: Record<string, number> = {};
  if (!root) return out;
  for (const [cid, file] of Object.entries(map)) {
    const disk = await readRmFile(fs, joinPath(root.dir, 'data', `${file}.json`));
    if (disk) out[cid] = unclaimedCount(disk.data);
  }
  return out;
}

// Brings the entries a game already has into the mapped tables as records (see claimEntries),
// tagging them in RPG Maker's files (backed up first) so they sync from then on.
export async function importRpgMakerEntries(fs: VaultFs, vault: string, project: Project, map: Record<string, RmDbFile>, makeId: () => string): Promise<{ collectionId: string; rows: import('../types').CollectionRow[] }[]> {
  const root = await rpgMakerRoot(fs, vault);
  if (!root) return [];
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const out: { collectionId: string; rows: import('../types').CollectionRow[] }[] = [];
  for (const [cid, file] of Object.entries(map)) {
    const collection = project.collections.find((c) => c.id === cid);
    const path = joinPath(root.dir, 'data', `${file}.json`);
    const disk = await readRmFile(fs, path);
    if (!collection || !disk) continue;
    const res = claimEntries(collection, file, disk.data, makeId);
    if (!res.rows.length) continue;
    const dir = joinPath(vault, '.evenstory', 'backups', 'rpgmaker', stamp);
    await fs.mkdir(dir).catch(() => {});
    await fs.write(joinPath(dir, `${file}.json`), disk.text);
    await fs.write(path, rmStringify(res.data));
    out.push({ collectionId: cid, rows: res.rows });
  }
  return out;
}
