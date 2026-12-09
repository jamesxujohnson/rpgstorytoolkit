// Engine-readable vault files (documents/*.md, tables/*.json, conditions/*.json) and the
// on-disk renames that follow project renames. Shared by the desktop app (Tauri FS
// commands) and the local MCP server (Node fs), each passing its own VaultFs, so both
// write exactly the same files. No Tauri imports here.
import type { Project, Collection, EntityLink } from '../types';
import { toSlug, legacyToSlug, docVaultSegments, colVaultSegments } from './slugify';
import { richContentToMarkdown, type ResolvedLink } from './docMarkdown';
import { buildDatasetFile, serializeTextLinks } from '../dialogueExport';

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

function buildCollectionExport(collection: Collection, collections: Collection[]): Record<string, unknown>[] {
  return collection.rows.map(row => {
    const obj: Record<string, unknown> = {};
    // Record links in String cells, per column label: `{ text, start, end, collection, record }`.
    const links: Record<string, unknown[]> = {};
    for (const field of collection.schema) {
      obj[field.label] = row.values[field.id] ?? '';
      const cell = field.type === 'string' ? row.cellLinks?.[field.id] : undefined;
      const cellLinks = cell ? serializeTextLinks(collections, String(row.values[field.id] ?? ''), cell.links) : [];
      if (cellLinks.length) links[field.label] = cellLinks;
    }
    // Only when a cell links a record, so plain rows keep their shape.
    if (Object.keys(links).length) obj._links = links;
    // The record's icon (the asset picked as its cover), as a path under assets/, so a game can use
    // the same image. Underscored so it can't collide with a column label.
    const icon = row.assets?.find(a => a.id === row.profileAssetId);
    if (icon) obj._icon = icon.path;
    return obj;
  });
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

export async function writeGameFiles(fs: VaultFs, vault: string, project: Project): Promise<void> {
  // Every condition (incl. Dialogue) is written to conditions/<slug>.json.
  const datasets = project.datasets ?? [];
  await fs.mkdir(joinPath(vault, "conditions"));
  const usedFiles = new Set<string>();
  for (const ds of datasets) {
    let slug = toSlug(ds.name) || ds.id;
    while (usedFiles.has(`${slug}.json`)) slug = `${slug}_2`;
    usedFiles.add(`${slug}.json`);
    await fs.write(joinPath(vault, "conditions", `${slug}.json`), JSON.stringify(buildDatasetFile(project, ds), null, 2));
  }

  // Prune stale condition files (from renamed/deleted conditions) so the folder mirrors state.
  try {
    const existing = await fs.listDir(joinPath(vault, "conditions"));
    for (const name of existing) {
      if (name.endsWith('.json') && !usedFiles.has(name)) {
        await fs.deleteFile(joinPath(vault, "conditions", name)).catch(() => {});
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

  await fs.mkdir(joinPath(vault, "tables"));
  for (const collection of project.collections) {
    const parts = colVaultSegments(collection.folderPath, collection.name);
    if (parts.length > 1) {
      await fs.mkdir(joinPath(vault, "tables", parts.slice(0, -1).join('/')));
    }
    await fs.write(
      joinPath(vault, "tables", `${parts.join('/')}.json`),
      JSON.stringify(buildCollectionExport(collection, project.collections), null, 2),
    );
  }

  await fs.mkdir(joinPath(vault, "documents"));
  for (const doc of project.documents) {
    const parts = docVaultSegments(doc.folderPath, doc.title);
    if (parts.length > 1) {
      await fs.mkdir(joinPath(vault, "documents", parts.slice(0, -1).join('/')));
    }
    await fs.write(
      joinPath(vault, "documents", `${parts.join('/')}.md`),
      buildDocumentMarkdown(project, doc),
    );
  }

  // Clean up any empty folders left behind by renames/regroups
  await fs.pruneEmptyDirs(joinPath(vault, "assets")).catch(() => {});
  await fs.pruneEmptyDirs(joinPath(vault, "tables")).catch(() => {});
  await fs.pruneEmptyDirs(joinPath(vault, "documents")).catch(() => {});

  // Recreate explicitly-created (possibly empty) folders so they persist on disk.
  for (const folder of project.documentFolders ?? []) {
    if (folder.length) await fs.mkdir(joinPath(vault, "documents", folder.map(toSlug).join('/'))).catch(() => {});
  }
  for (const folder of project.collectionFolders ?? []) {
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
