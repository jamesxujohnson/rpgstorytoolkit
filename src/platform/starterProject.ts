import type { Collection, CollectionRow, EngineChoice, Project } from '../types';
import { suggestedFormats } from '../engineFormats';
import { buildDoc, type Dir } from './seedProject';
import { isRtlLang, seedTextFor } from './seedText';
import { starterTextFor } from './starterText';

// A visitor's own first project, built from the welcome flow's answers (see
// src/WelcomeFlow.tsx). Pure: no React/Tauri/Supabase, so it runs in tests too.

/** What the welcome flow offers (game genres; the app is for game developers since 16 Dec 2026). */
export type GameKind = 'rpg' | 'action' | 'narrative' | 'strategy' | 'other';
export const GAME_KINDS: GameKind[] = ['rpg', 'action', 'narrative', 'strategy', 'other'];
/** Earlier welcome / persona answers, still accepted so nothing that stored one breaks. */
export type LegacyStarterKind = 'video-games' | 'tabletop' | 'books' | 'screen' | 'comics' | 'fun';
export type StarterKind = GameKind | LegacyStarterKind | 'blank';

export interface StarterAnswers {
  kind: StarterKind;
  world?: string;
  premise?: string;
  /** The setting chip's label, already in the UI language. */
  setting?: string;
  character?: string;
  characterWho?: string;
  place?: string;
  placeKind?: string;
  /** Engine name (Godot, Unity, ...), noted in World notes. */
  engine?: string;
  /** The engine picked, so the project's engine files start in that engine's own format. */
  engineId?: EngineChoice;
}

export interface StarterResult {
  project: Project;
  /** The document to open first (Chapter 1 / Session 1 / Episode 1). */
  mainDocId: string;
}

/** A record ID (ASCII, UPPER_SNAKE) from a typed name; `fallback` when nothing ASCII is left. */
export function starterRecordId(name: string, fallback: string): string {
  const id = String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return id || fallback;
}

const clean = (s: string | undefined, max = 400) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export type StarterTableKey = 'characters' | 'npcs' | 'locations' | 'places' | 'items' | 'factions' | 'quests' | 'enemies' | 'levels' | 'abilities' | 'units';
type TableKey = StarterTableKey;
// The first table holds the main character, the second the starting place.
const TABLES: Record<StarterKind, TableKey[]> = {
  rpg: ['characters', 'locations', 'items', 'quests'],
  action: ['characters', 'levels', 'enemies', 'abilities'],
  narrative: ['characters', 'locations'],
  strategy: ['characters', 'locations', 'factions', 'units'],
  other: ['characters', 'locations', 'items'],
  'video-games': ['characters', 'locations', 'items'],
  tabletop: ['npcs', 'locations', 'factions'],
  books: ['characters', 'places', 'factions'],
  screen: ['characters', 'locations'],
  comics: ['characters', 'locations'],
  fun: ['characters', 'locations', 'factions'],
  blank: ['characters', 'locations'],
};
export const STARTER_TABLE_COLORS: Record<TableKey, string> = {
  characters: '#4f8cff', npcs: '#4f8cff', locations: '#22b07d', places: '#22b07d', levels: '#22b07d',
  items: '#b070ff', factions: '#e0a03a', quests: '#e0a03a', enemies: '#e05a5a', abilities: '#b070ff', units: '#e05a5a',
};
const COLORS = STARTER_TABLE_COLORS;
const isPeople = (k: TableKey) => k === 'characters' || k === 'npcs';

const isGameKind = (k: StarterKind): k is GameKind => (GAME_KINDS as string[]).includes(k);

/** What a kind builds: its tables (in order), the main document's title and whether it is a game. */
export function starterPlan(kind: StarterKind): { tables: TableKey[]; mainDoc: 'act' | 'chapter' | 'session' | 'episode'; game: boolean } {
  const game = isGameKind(kind) || kind === 'video-games';
  const mainDoc = isGameKind(kind) ? 'act' : kind === 'tabletop' ? 'session' : kind === 'screen' || kind === 'comics' ? 'episode' : 'chapter';
  return { tables: TABLES[kind] ?? TABLES.other, mainDoc, game };
}

export function createStarterProject(answers: StarterAnswers, lang: string = 'en'): StarterResult {
  const T = starterTextFor(lang);
  const S = seedTextFor(lang);
  const dir: Dir = isRtlLang(lang) ? 'rtl' : 'ltr';
  const kind = answers.kind;
  const blank = kind === 'blank';
  const world = clean(answers.world, 80);
  const premise = blank ? '' : clean(answers.premise, 600);
  const setting = blank ? '' : clean(answers.setting, 60);
  const character = blank ? '' : clean(answers.character, 80);
  const characterWho = clean(answers.characterWho, 160);
  const place = blank ? '' : clean(answers.place, 80);
  const placeKind = clean(answers.placeKind, 160);
  const engine = blank ? '' : clean(answers.engine, 60);
  const plan = starterPlan(kind);

  // Tables.
  const collections: Collection[] = plan.tables.map((key) => ({
    id: crypto.randomUUID(),
    name: T.tables[key],
    folderPath: [],
    kind: 'generic',
    assetsEnabled: true,
    color: COLORS[key],
    schema: [
      { id: 'id', label: 'ID', type: 'string' },
      { id: 'name', label: S.fields.name, type: 'string' },
      isPeople(key) ? { id: 'role', label: S.fields.role, type: 'string' } : { id: 'type', label: S.fields.type, type: 'string' },
      { id: 'description', label: S.fields.description, type: 'text' },
    ],
    rows: [],
  }));
  const peopleTable = collections[0];
  const placeTable = collections[1];

  let characterRow: CollectionRow | null = null;
  if (character) {
    characterRow = { id: crypto.randomUUID(), values: { id: starterRecordId(character, 'CHARACTER_1'), name: character, role: characterWho, description: '' }, assets: [] };
    peopleTable.rows.push(characterRow);
  }
  let placeRow: CollectionRow | null = null;
  if (place) {
    placeRow = { id: crypto.randomUUID(), values: { id: starterRecordId(place, 'PLACE_1'), name: place, type: placeKind, description: '' }, assets: [] };
    placeTable.rows.push(placeRow);
  }

  // Main document: a heading, the premise, then "The story begins in {place}, with {character}."
  const mainDocId = crypto.randomUUID();
  const mainTitle = blank ? T.docs.chapter : T.docs[plan.mainDoc];
  const paras: string[] = [];
  if (premise) paras.push(premise);
  const links: Project['documents'][number]['entityLinks'] = [];
  const template = character && place ? T.begins.both : place ? T.begins.place : character ? T.begins.character : '';
  if (template) {
    // Offset of this paragraph in the doc's plain text (blocks are joined with "\n\n").
    const base = [mainTitle, ...paras].join('\n\n').length + 2;
    let out = '';
    for (const part of template.split(/(\{place\}|\{character\})/)) {
      if (part === '{place}' && placeRow) {
        links.push({ id: crypto.randomUUID(), docId: mainDocId, collectionId: placeTable.id, entityId: placeRow.id, start: base + out.length, end: base + out.length + place.length });
        out += place;
      } else if (part === '{character}' && characterRow) {
        links.push({ id: crypto.randomUUID(), docId: mainDocId, collectionId: peopleTable.id, entityId: characterRow.id, start: base + out.length, end: base + out.length + character.length });
        out += character;
      } else out += part;
    }
    paras.push(out);
  }
  const main = buildDoc(dir, [{ h1: mainTitle }, ...(paras.length ? paras : ['']).map((p) => ({ p }))]);

  const documents: Project['documents'] = [
    { id: mainDocId, title: mainTitle, folderPath: [], content: main.content, richContent: main.rich, entityLinks: links, starter: true },
  ];
  if (!blank) {
    const notes = buildDoc(dir, [
      { h1: world || T.docs.worldNotes },
      ...(setting ? [{ p: T.setting.replace('{setting}', setting) }] : []),
      ...(engine ? [{ p: T.engine.replace('{engine}', engine) }] : []),
      ...(premise ? [{ p: premise }] : [{ p: '' }]),
    ]);
    documents.push({ id: crypto.randomUUID(), title: T.docs.worldNotes, folderPath: [], content: notes.content, richContent: notes.rich, entityLinks: [], starter: true });
  }

  const developer = plan.game;
  // The engine chip sets the engine files up for that engine (same ticks as picking it
  // in File → Engine files), so the game's own format is there from the first save.
  const engineFormats = !blank && answers.engineId
    ? { engine: answers.engineId, ...suggestedFormats(answers.engineId) }
    : undefined;
  const project: Project = {
    id: crypto.randomUUID(),
    name: world || S.projectName,
    ...(engineFormats ? { engineFormats } : {}),
    documents,
    collections,
    documentFolders: [],
    collectionFolders: [],
    datasets: developer
      ? [{
          id: 'dialogue',
          name: S.condition.name,
          fieldDefs: [
            { id: 'STAGE', label: S.condition.stage, type: 'number', defaultValue: 1 },
            { id: 'INTERACTION', label: S.condition.interaction, type: 'number', defaultValue: 1 },
          ],
          entries: [],
        }]
      : [],
    timelineLabels: [],
    worldMapDocPins: [],
    worldMapLabelPins: [],
    view: {
      uiLayoutMode: 'focus',
      uiFocusView: 'doc',
      uiShowAssetsTree: developer,
      uiShowDialogueTree: developer,
    },
  };
  return { project, mainDocId };
}
