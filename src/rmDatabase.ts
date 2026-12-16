// RPG Maker MZ database sync (pure; no Tauri / Node imports).
//
// A table can be put straight into one of RPG Maker's own database files (data/Items.json,
// data/Actors.json, ...). RPGST owns the entries it made, found by an `<rpgst:ID>` tag in the
// entry's note; every other entry is left alone. A column goes into the entry's own field when
// RPG Maker has one with that name (Name, Description, Price, Icon Index, ATK...), otherwise into
// a `<Label:value>` note tag, which plugins read as `$dataItems[n].meta.Label`.
//
// It works both ways. Each synced value is remembered as it was in RPGST (`l`) and as it read
// back from the file (`f`), so a value RPG Maker shows differently (a number, true/false) never
// reads as an edit. Edited in RPGST only: written to the file. Edited in RPG Maker only: taken
// into RPGST. Edited on both: RPGST wins in the file and the pair is reported. RPG Maker's editor
// keeps its own copy of the database and writes all of it when the user saves there, so an editor
// that was open before RPGST wrote can put an old value back: `p` (the file value before RPGST's
// last write) spots that, and RPGST keeps its value and says so instead of going backwards.
import type { Collection, CollectionRow, Id } from './types';

export type RmDbFile = 'Actors' | 'Classes' | 'Skills' | 'Items' | 'Weapons' | 'Armors' | 'Enemies' | 'States';
export const RM_DB_FILES: RmDbFile[] = ['Actors', 'Classes', 'Skills', 'Items', 'Weapons', 'Armors', 'Enemies', 'States'];

// collection id -> database file
export type RmDatabaseMap = Record<Id, RmDbFile>;

export function cleanRmDatabaseMap(raw: unknown): RmDatabaseMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: RmDatabaseMap = {};
  const used = new Set<string>();
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== 'string' || !(RM_DB_FILES as string[]).includes(v) || used.has(v)) continue;
    out[k] = v as RmDbFile;
    used.add(v);
  }
  return Object.keys(out).length ? out : undefined;
}

// A guess from the table's name (English words plus the app's seed / starter names).
const SUGGEST: [RegExp, RmDbFile][] = [
  [/\b(actors?|characters?|heroes|hero|party|cast|npcs?|personajes|personnages|charaktere|figuren|personagens|पात्र|شخصيات|キャラクター|登場人物|角色|人物)\b/iu, 'Actors'],
  [/\b(class(es)?|jobs?|klassen|clases|classes)\b/iu, 'Classes'],
  [/\b(skills?|abilit(y|ies)|spells?|magic|habilidades|fähigkeiten|compétences|スキル|技能)\b/iu, 'Skills'],
  [/\b(weapons?|armas|waffen|armes|武器)\b/iu, 'Weapons'],
  [/\b(armou?rs?|armaduras|rüstungen|armures|防具|护甲)\b/iu, 'Armors'],
  [/\b(enem(y|ies)|monsters?|foes|bestiary|enemigos|gegner|ennemis|inimigos|敵|敌人|怪物)\b/iu, 'Enemies'],
  [/\b(states?|status( effects)?|conditions?|buffs?|ステート|状态)\b/iu, 'States'],
  [/\b(items?|objetos|gegenstände|objets|itens|アイテム|物品|道具)\b/iu, 'Items'],
];
export function suggestRmFile(name: string): RmDbFile | undefined {
  for (const [re, f] of SUGGEST) if (re.test(name)) return f;
  return undefined;
}

// A new, empty entry the way RPG Maker MZ's editor makes one.
const DAMAGE = () => ({ critical: false, elementId: 0, formula: '0', type: 0, variance: 20 });
const curve = (lv1: number, lv99: number) => {
  const a: number[] = [];
  for (let lv = 0; lv < 100; lv++) a.push(Math.round(lv1 + ((lv99 - lv1) * Math.max(0, lv - 1)) / 98));
  return a;
};
export function rmTemplate(file: RmDbFile, id: number): Record<string, unknown> {
  switch (file) {
    case 'Actors': return { id, battlerName: '', characterIndex: 0, characterName: '', classId: 1, equips: [0, 0, 0, 0, 0], faceIndex: 0, faceName: '', traits: [], initialLevel: 1, maxLevel: 99, name: '', nickname: '', note: '', profile: '' };
    case 'Classes': return { id, expParams: [30, 20, 30, 30], traits: [{ code: 23, dataId: 0, value: 1 }, { code: 22, dataId: 0, value: 0.95 }, { code: 22, dataId: 1, value: 0.05 }, { code: 22, dataId: 2, value: 0.04 }, { code: 41, dataId: 1, value: 0 }, { code: 51, dataId: 1, value: 0 }, { code: 52, dataId: 1, value: 0 }], learnings: [], name: '', note: '', params: [curve(450, 5500), curve(90, 1500), curve(16, 250), curve(16, 250), curve(16, 250), curve(16, 250), curve(30, 400), curve(30, 400)] };
    case 'Skills': return { id, animationId: -1, damage: DAMAGE(), description: '', effects: [], hitType: 0, iconIndex: 0, message1: '', message2: '', mpCost: 0, name: '', note: '', occasion: 0, repeats: 1, requiredWtypeId1: 0, requiredWtypeId2: 0, scope: 0, speed: 0, stypeId: 1, successRate: 100, tpCost: 0, tpGain: 0, messageType: 1 };
    case 'Items': return { id, animationId: 0, consumable: true, damage: DAMAGE(), description: '', effects: [], hitType: 0, iconIndex: 0, itypeId: 1, name: '', note: '', occasion: 0, price: 0, repeats: 1, scope: 0, speed: 0, successRate: 100, tpGain: 0 };
    case 'Weapons': return { id, animationId: 0, description: '', etypeId: 1, traits: [{ code: 31, dataId: 1, value: 0 }, { code: 22, dataId: 0, value: 0 }], iconIndex: 0, name: '', note: '', params: [0, 0, 0, 0, 0, 0, 0, 0], price: 0, wtypeId: 0 };
    case 'Armors': return { id, atypeId: 0, description: '', etypeId: 2, traits: [{ code: 22, dataId: 1, value: 0 }], iconIndex: 0, name: '', note: '', params: [0, 0, 0, 0, 0, 0, 0, 0], price: 0 };
    case 'Enemies': return { id, actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }], battlerHue: 0, battlerName: '', dropItems: [{ dataId: 1, denominator: 1, kind: 0 }, { dataId: 1, denominator: 1, kind: 0 }, { dataId: 1, denominator: 1, kind: 0 }], exp: 0, traits: [{ code: 22, dataId: 0, value: 0.95 }, { code: 22, dataId: 1, value: 0.05 }, { code: 31, dataId: 1, value: 0 }], gold: 0, name: '', note: '', params: [100, 0, 10, 10, 10, 10, 10, 10] };
    case 'States': return { id, autoRemovalTiming: 0, chanceByDamage: 100, traits: [], iconIndex: 0, maxTurns: 1, message1: '', message2: '', message3: '', message4: '', minTurns: 1, motion: 0, name: '', note: '', overlay: 0, priority: 50, releaseByDamage: false, removeAtBattleEnd: false, removeByDamage: false, removeByRestriction: 0, removeByWalking: false, restriction: 0, stepsToRemove: 100, messageType: 1 };
  }
}

// ── Where each column goes ──────────────────────────────────────────────────

export type RmTarget =
  | { kind: 'field'; key: string; type: 'string' | 'number' | 'bool' }
  | { kind: 'param'; index: number }
  | { kind: 'tag'; tag: string };
export interface RmColumn { fieldId: Id; label: string; target: RmTarget }

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const PARAMS: string[][] = [
  ['mhp', 'maxhp', 'hp', 'health'], ['mmp', 'maxmp', 'mp', 'mana'], ['atk', 'attack'], ['def', 'defense', 'defence'],
  ['mat', 'mattack', 'magicattack', 'magic'], ['mdf', 'mdefense', 'magicdefense', 'magicdefence'], ['agi', 'agility'], ['luk', 'luck'],
];
const ALIASES: Record<string, string> = { icon: 'iconIndex', iconid: 'iconIndex', level: 'initialLevel', title: 'nickname', cost: 'price', mp: 'mpCost', tp: 'tpCost' };
// A tag name can't hold ":", "<" or ">" (RPG Maker's note parser splits on them).
export const tagName = (label: string) => label.replace(/[<>:\r\n]/g, '_').trim() || '_';

export function rmColumns(collection: Collection, file: RmDbFile): RmColumn[] {
  const tpl = rmTemplate(file, 0);
  const scalar: Record<string, string> = {};
  for (const [k, v] of Object.entries(tpl)) {
    if (k === 'id' || k === 'note' || (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean')) continue;
    scalar[norm(k)] = k;
  }
  const hasParams = Array.isArray(tpl.params) && (tpl.params as unknown[]).length === 8 && typeof (tpl.params as unknown[])[0] === 'number';
  const typeOf = (k: string): 'string' | 'number' | 'bool' => (typeof tpl[k] === 'number' ? 'number' : typeof tpl[k] === 'boolean' ? 'bool' : 'string');
  const out: RmColumn[] = [];
  const usedKeys = new Set<string>();
  const usedTags = new Set<string>();
  for (const f of collection.schema) {
    if (f.id === 'id') continue;
    let target: RmTarget | null = null;
    if (f.id === 'name') target = { kind: 'field', key: 'name', type: 'string' };
    else if (f.id === 'description') {
      const key = 'description' in tpl ? 'description' : 'profile' in tpl ? 'profile' : '';
      if (key) target = { kind: 'field', key, type: 'string' };
    } else {
      const n = norm(f.label);
      const key = scalar[n] ?? (ALIASES[n] && ALIASES[n] in tpl ? ALIASES[n] : undefined);
      if (key && key !== 'name' && key !== 'description' && key !== 'profile') target = { kind: 'field', key, type: typeOf(key) };
      else if (hasParams) {
        const i = PARAMS.findIndex((names) => names.includes(n));
        if (i >= 0) target = { kind: 'param', index: i };
      }
    }
    const k = target ? (target.kind === 'field' ? target.key : target.kind === 'param' ? `params.${target.index}` : '') : '';
    if (!target || usedKeys.has(k)) {
      let tag = tagName(f.label);
      while (usedTags.has(tag) || tag.toLowerCase() === 'rpgst') tag += '_';
      target = { kind: 'tag', tag };
      usedTags.add(tag);
    } else usedKeys.add(k);
    out.push({ fieldId: f.id, label: f.label, target });
  }
  return out;
}

// ── Note tags ──────────────────────────────────────────────────────────────

const encodeTag = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '&#10;');
const decodeTag = (v: string) => v.replace(/&#10;/g, '\n').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
// Same pattern as RPG Maker's DataManager.extractMetadata.
const TAG_RE = /<([^<>:]+)(:?)([^>]*)>/g;

export function noteTags(note: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const s = typeof note === 'string' ? note : '';
  for (const m of s.matchAll(TAG_RE)) if (!out.has(m[1])) out.set(m[1], m[2] ? decodeTag(m[3]) : 'true');
  return out;
}
export const ownerTag = (entry: unknown): string | undefined => {
  if (!entry || typeof entry !== 'object') return undefined;
  const v = noteTags((entry as Record<string, unknown>).note).get('rpgst');
  return v && v !== 'true' ? v : undefined;
};

// The note with RPGST's own tag lines (`ours`, the rpgst tag and whatever it wrote before)
// replaced by `tags`; the user's own lines stay below.
function setNoteTags(note: unknown, tags: [string, string][], ours: Set<string>): string {
  const lines = (typeof note === 'string' ? note : '').split('\n');
  const keep = lines.filter((line) => {
    const m = /^\s*<([^<>:]+)(:?)([^>]*)>\s*$/.exec(line);
    return !(m && (m[1] === 'rpgst' || ours.has(m[1])));
  });
  while (keep.length && !keep[0].trim()) keep.shift();
  return [...tags.map(([k, v]) => `<${k}:${encodeTag(v)}>`), ...keep].join('\n').replace(/\n+$/, '');
}

// ── Reading and writing one value ───────────────────────────────────────────

const str = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v));

// The value as it reads back from an entry (a note tag wins over the field, since a value
// the field can't hold, like text in a number field, goes in a tag).
export function readColumn(entry: Record<string, unknown>, col: RmColumn): string {
  const tags = noteTags(entry.note);
  const t = col.target;
  if (t.kind === 'tag') return tags.get(t.tag) ?? '';
  const tag = tagName(col.label);
  if (tags.has(tag) && tag !== 'rpgst') return tags.get(tag)!;
  if (t.kind === 'param') return str(Array.isArray(entry.params) ? (entry.params as unknown[])[t.index] : '');
  return str(entry[t.key]);
}

// Puts one value into an entry; returns the tag to add when it goes in the note.
function writeColumn(entry: Record<string, unknown>, col: RmColumn, value: string): [string, string] | null {
  const t = col.target;
  if (t.kind === 'tag') return value === '' ? null : [t.tag, value];
  const asTag: [string, string] | null = value === '' ? null : [tagName(col.label), value];
  if (t.kind === 'param') {
    const n = Number(value);
    if (value.trim() === '' || !Number.isFinite(n)) return asTag;
    const params = Array.isArray(entry.params) ? [...(entry.params as unknown[])] : [0, 0, 0, 0, 0, 0, 0, 0];
    params[t.index] = n;
    entry.params = params;
    return null;
  }
  if (t.type === 'number') {
    const n = Number(value);
    if (value.trim() === '' || !Number.isFinite(n)) return asTag;
    entry[t.key] = n;
    return null;
  }
  if (t.type === 'bool') {
    if (value !== 'true' && value !== 'false') return asTag;
    entry[t.key] = value === 'true';
    return null;
  }
  entry[t.key] = value;
  return null;
}

// ── Sync state ─────────────────────────────────────────────────────────────

export interface RmBaseCol { l: string; f: string; p?: string }
export interface RmBaseRec { rmId: number; key: string; tags: string[]; cols: Record<Id, RmBaseCol> }
export interface RmBaseTable { file: RmDbFile; recs: Record<Id, RmBaseRec> }

// A change found in the database file, in the shape the sync panel lists them.
export interface RmChange { source: 'rpgmaker'; kind: 'edited' | 'removed' | 'imported'; item: string; fields?: string[]; summary: string; collectionId: Id; rowId: Id }
export interface RmConflict { source: 'rpgmaker'; item: string; field: string; ours: string; theirs: string; kind: 'both' | 'stale'; collectionId: Id; rowId: Id; fieldId: Id }
export interface RmPatch { collectionId: Id; rowId: Id; fieldId: Id; value: string }

const recordId = (row: CollectionRow) => String(row.values['id'] || row.id);
const itemName = (collection: Collection, row: CollectionRow) => `${collection.name} › ${String(row.values['name'] || recordId(row))}`;

// Which entry (by index) holds each record: the one remembered, while its note still names
// the record, else any entry tagged with the record's ID.
function locate(data: unknown[], collection: Collection, base: RmBaseTable | undefined): Map<Id, number> {
  const byTag = new Map<string, number>();
  data.forEach((e, i) => { const k = i > 0 ? ownerTag(e) : undefined; if (k && !byTag.has(k)) byTag.set(k, i); });
  const out = new Map<Id, number>();
  const taken = new Set<number>();
  for (const row of collection.rows) {
    const b = base?.recs[row.id];
    const key = recordId(row);
    let at: number | undefined;
    if (b && b.rmId > 0 && b.rmId < data.length) {
      const k = ownerTag(data[b.rmId]);
      if (k === b.key || k === key) at = b.rmId;
    }
    if (at === undefined) at = byTag.get(key);
    if (at !== undefined && !taken.has(at)) { out.set(row.id, at); taken.add(at); }
  }
  return out;
}

// Edits made in RPG Maker since the last sync, as cell patches for the project, plus the
// change list and anything edited on both sides.
export function pullTable(collection: Collection, file: RmDbFile, data: unknown[], base: RmBaseTable | undefined): { patches: RmPatch[]; changes: RmChange[]; conflicts: RmConflict[] } {
  const patches: RmPatch[] = [], changes: RmChange[] = [], conflicts: RmConflict[] = [];
  if (!base || base.file !== file) return { patches, changes, conflicts };
  const cols = rmColumns(collection, file);
  const at = locate(data, collection, base);
  for (const row of collection.rows) {
    const b = base.recs[row.id];
    if (!b) continue;
    const idx = at.get(row.id);
    const item = itemName(collection, row);
    if (idx === undefined) {
      changes.push({ source: 'rpgmaker', kind: 'removed', item, summary: `Not in ${file}.json any more (deleted in RPG Maker, or RPG Maker saved a copy from before it was added). RPGST adds it back on save; delete it in RPGST to remove it for good.`, collectionId: collection.id, rowId: row.id });
      continue;
    }
    const entry = data[idx] as Record<string, unknown>;
    const edited: string[] = [];
    for (const col of cols) {
      const bc = b.cols[col.fieldId];
      if (!bc) continue;
      const theirs = readColumn(entry, col);
      if (theirs === bc.f) continue;
      const ours = str(row.values[col.fieldId]);
      if (ours === theirs) continue;
      if (ours === bc.l) {
        if (bc.p !== undefined && theirs === bc.p && bc.p !== bc.f) {
          conflicts.push({ source: 'rpgmaker', item, field: col.label, ours, theirs, kind: 'stale', collectionId: collection.id, rowId: row.id, fieldId: col.fieldId });
        } else {
          patches.push({ collectionId: collection.id, rowId: row.id, fieldId: col.fieldId, value: theirs });
          edited.push(col.label);
        }
      } else {
        conflicts.push({ source: 'rpgmaker', item, field: col.label, ours, theirs, kind: 'both', collectionId: collection.id, rowId: row.id, fieldId: col.fieldId });
      }
    }
    if (edited.length) changes.push({ source: 'rpgmaker', kind: 'edited', item, fields: edited, summary: `Edited in RPG Maker: ${edited.join(', ')}`, collectionId: collection.id, rowId: row.id });
  }
  return { patches, changes, conflicts };
}

// Writes the table into the database array: updates the records' own entries where RPGST
// changed something, adds new records (into a blank slot, else at the end), blanks the entries
// of records deleted in RPGST, and leaves everything else as it was. Returns the new array and
// the new sync state.
export function pushTable(collection: Collection, file: RmDbFile, data: unknown[], base: RmBaseTable | undefined): { data: unknown[]; base: RmBaseTable; changed: boolean } {
  const before = JSON.stringify(data);
  const out: unknown[] = data.length ? data.map((e) => (e && typeof e === 'object' ? JSON.parse(JSON.stringify(e)) : e)) : [null];
  if (out[0] !== null) out.unshift(null);
  const sameFile = base?.file === file ? base : undefined;
  const cols = rmColumns(collection, file);
  const at = locate(out, collection, sameFile);
  const claimed = new Set(at.values());
  const owned = new Set<number>();
  out.forEach((e, i) => { if (i > 0 && ownerTag(e)) owned.add(i); });
  const recs: Record<Id, RmBaseRec> = {};

  // Records deleted in RPGST: blank the entry they had (the id stays, so nothing in the game
  // shifts), only while it still carries RPGST's tag.
  const live = new Set(collection.rows.map((r) => r.id));
  for (const [rowId, b] of Object.entries(sameFile?.recs ?? {})) {
    if (live.has(rowId)) continue;
    const i = b.rmId;
    if (i > 0 && i < out.length && ownerTag(out[i]) === b.key && !claimed.has(i)) { out[i] = rmTemplate(file, i); owned.delete(i); }
  }

  const blank = (e: unknown, i: number) => i > 0 && !claimed.has(i) && !owned.has(i) && (!e || (typeof e === 'object' && !str((e as Record<string, unknown>).name) && !str((e as Record<string, unknown>).note)));
  for (const row of collection.rows) {
    const key = recordId(row);
    let idx = at.get(row.id);
    const isNew = idx === undefined;
    if (idx === undefined) {
      idx = out.findIndex(blank);
      if (idx < 0) { idx = out.length; out.push(null); }
      out[idx] = rmTemplate(file, idx);
      claimed.add(idx);
    }
    const entry = out[idx] as Record<string, unknown>;
    entry.id = idx;
    const b = isNew ? undefined : sameFile?.recs[row.id];
    const tags: [string, string][] = [['rpgst', key]];
    const nextCols: Record<Id, RmBaseCol> = {};
    // First pass: values to write (changed in RPGST, or new). The rest stay as the file has them.
    const prevTags = new Set(b?.tags ?? []);
    const writes = new Map<Id, string>();
    for (const col of cols) {
      const ours = str(row.values[col.fieldId]);
      const bc = b?.cols[col.fieldId];
      if (!bc || ours !== bc.l) { writes.set(col.fieldId, ours); continue; }
      // RPG Maker's editor put back the value from before RPGST's last write: put ours back.
      const disk = readColumn(entry, col);
      if (bc.p !== undefined && bc.p !== bc.f && disk === bc.p && disk !== bc.f) writes.set(col.fieldId, ours);
    }
    const wasMap = new Map<Id, string>();
    for (const col of cols) {
      const was = readColumn(entry, col);
      wasMap.set(col.fieldId, was);
      const value = writes.has(col.fieldId) ? writes.get(col.fieldId)! : was;
      // Name falls back to the record's ID, so RPG Maker's list never shows a blank line.
      const tag = writeColumn(entry, col, col.target.kind === 'field' && col.target.key === 'name' && !value ? key : value);
      if (tag) tags.push(tag);
    }
    const ourTagNames = new Set<string>([...prevTags, ...cols.map((c) => (c.target.kind === 'tag' ? c.target.tag : tagName(c.label)))]);
    entry.note = setNoteTags(entry.note, tags, ourTagNames);
    for (const col of cols) {
      const bc = b?.cols[col.fieldId];
      const now = readColumn(entry, col);
      if (writes.has(col.fieldId)) {
        // `p` = what the file said before this write changed it (only when it did).
        const was = wasMap.get(col.fieldId)!;
        const p = bc && was !== now ? was : undefined;
        nextCols[col.fieldId] = { l: writes.get(col.fieldId)!, f: now, ...(p !== undefined && p !== now ? { p } : {}) };
      } else if (bc) nextCols[col.fieldId] = bc;
    }
    recs[row.id] = { rmId: idx, key, tags: tags.slice(1).map(([k]) => k), cols: nextCols };
  }
  return { data: out, base: { file, recs }, changed: JSON.stringify(out) !== before };
}

// RPG Maker writes its database one entry per line; keep that so the files diff cleanly.
export function rmStringify(data: unknown[]): string {
  return '[\n' + data.map((e) => JSON.stringify(e ?? null)).join(',\n') + '\n]';
}

// ── Bringing in what's already in RPG Maker ────────────────────────────────

// Same rule as the app's record IDs (normalizeRecordId in src/mcp/tools.ts).
const toRecordId = (raw: string) => raw.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '').toUpperCase();

// Entries the game already has (a name, no RPGST tag), as new records for the table, with
// RPGST's tag put into each entry's note so they sync from then on. Nothing else in the
// entry changes. Returns the new rows and the database with the tags.
export function claimEntries(collection: Collection, file: RmDbFile, data: unknown[], makeId: () => Id): { rows: CollectionRow[]; data: unknown[] } {
  const cols = rmColumns(collection, file);
  const used = new Set(collection.rows.map((r) => recordId(r)));
  const out = data.map((e) => (e && typeof e === 'object' ? JSON.parse(JSON.stringify(e)) : e));
  const rows: CollectionRow[] = [];
  out.forEach((e, i) => {
    if (i === 0 || !e || typeof e !== 'object') return;
    const entry = e as Record<string, unknown>;
    const name = str(entry.name).trim();
    if (!name || ownerTag(entry)) return;
    let id = toRecordId(name) || `${file.toUpperCase().replace(/S$/, '')}_${i}`;
    if (/^\d/.test(id)) id = `${file.toUpperCase().replace(/S$/, '')}_${id}`;
    let unique = id, n = 1;
    while (used.has(unique)) unique = `${id}_${n++}`;
    used.add(unique);
    const values: Record<string, string | number> = { id: unique };
    for (const col of cols) {
      const v = readColumn(entry, col);
      const type = collection.schema.find((f) => f.id === col.fieldId)?.type;
      values[col.fieldId] = type === 'number' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v;
    }
    const note = str(entry.note);
    entry.note = `<rpgst:${unique}>` + (note ? '\n' + note : '');
    rows.push({ id: makeId(), values, assets: [] });
  });
  return { rows, data: out };
}

// How many entries the game has that RPGST doesn't sync yet (named, no RPGST tag).
export function unclaimedCount(data: unknown[]): number {
  return data.filter((e, i) => i > 0 && e && typeof e === 'object' && str((e as Record<string, unknown>).name).trim() && !ownerTag(e)).length;
}
