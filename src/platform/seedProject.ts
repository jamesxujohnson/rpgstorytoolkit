import type { Project } from '../types';
import { currentSeedLang, isRtlLang, seedTextFor, type SeedBlock } from './seedText';

// English name; used as a fallback (e.g. vault folder names). A new project's own
// name follows the app language (seedText.ts projectName).
export const DEFAULT_PROJECT_NAME = 'My Story';

// ── Lexical rich-text helpers (kept tiny + dependency-free) ─────────────────
export type Dir = 'ltr' | 'rtl';
const txt = (text: string, bold = false) => ({
  type: 'text',
  text,
  format: bold ? 1 : 0,
  detail: 0,
  mode: 'normal',
  style: '',
  version: 1,
});
const para = (dir: Dir, children: any[]) => ({
  type: 'paragraph',
  children: children.length ? children : [txt('')],
  format: '',
  indent: 0,
  version: 1,
  direction: dir,
});
const heading = (dir: Dir, tag: 'h1' | 'h2' | 'h3', text: string) => ({
  type: 'heading',
  tag,
  children: [txt(text)],
  format: '',
  indent: 0,
  version: 1,
  direction: dir,
});
const richDoc = (dir: Dir, children: any[]) =>
  JSON.stringify({
    root: { type: 'root', children, format: '', indent: 0, version: 1, direction: dir },
  });

// "plain **bold** plain" -> text nodes.
const boldRuns = (s: string) =>
  s.split('**').filter((part, i) => part !== '' || i === 0).map((part, i) => txt(part, i % 2 === 1));

// Builds a rich doc + its plain-text mirror. Lexical joins blocks with "\n\n",
// so `content` matches what the editor would derive and link offsets line up.
export function buildDoc(dir: Dir, blocks: SeedBlock[]) {
  const nodes: object[] = [];
  const plain: string[] = [];
  for (const b of blocks) {
    if ('h1' in b) { nodes.push(heading(dir, 'h1', b.h1)); plain.push(b.h1); }
    else if ('h2' in b) { nodes.push(heading(dir, 'h2', b.h2)); plain.push(b.h2); }
    else { nodes.push(para(dir, boldRuns(b.p))); plain.push(b.p.replace(/\*\*/g, '')); }
  }
  return { rich: richDoc(dir, nodes), content: plain.join('\n\n') };
}

// Starter content for a brand-new project (used by both web and the desktop vault),
// so a fresh project shows off what the toolkit can do instead of being empty.
// The text follows the app language (`lang`, see seedText.ts); unknown = English.
export function createSeedProject(
  name?: string,
  experience: "developer" | "storyteller" = "developer",
  lang: string = currentSeedLang(),
): Project {
  const T = seedTextFor(lang);
  const dir: Dir = isRtlLang(lang) ? 'rtl' : 'ltr';
  const tutorialDocId = crypto.randomUUID();
  const chapterDocId = crypto.randomUUID();

  const charactersId = crypto.randomUUID();
  const locationsId = crypto.randomUUID();
  const itemsId = crypto.randomUUID();

  // Record ids referenced by entity links + conditions (rows are referenced by id).
  const ariaRowId = crypto.randomUUID();
  const theronRowId = crypto.randomUUID();
  const veskRowId = crypto.randomUUID();
  const emberfallRowId = crypto.randomUUID();
  const cloakRowId = crypto.randomUUID();

  const tutorial = buildDoc(dir, T.tutorial);

  // Chapter: "[shown text](KEY)" marks a link to a record. Strip the markup while
  // recording each link's offsets in the final plain text.
  const linkTargets: Record<string, [string, string]> = {
    ARIA: [charactersId, ariaRowId],
    THERON: [charactersId, theronRowId],
    EMBERFALL: [locationsId, emberfallRowId],
    CLOAK: [itemsId, cloakRowId],
  };
  const chapterEntityLinks: Project['documents'][number]['entityLinks'] = [];
  const chapterParas: string[] = [];
  let offset = T.chapterHeading.length + 2;
  for (const raw of T.chapter) {
    let out = '';
    let last = 0;
    for (const m of raw.matchAll(/\[([^\]]+)\]\(([A-Z_]+)\)/g)) {
      out += raw.slice(last, m.index);
      const target = linkTargets[m[2]];
      if (target) {
        const start = offset + out.length;
        chapterEntityLinks.push({ id: crypto.randomUUID(), docId: chapterDocId, collectionId: target[0], entityId: target[1], start, end: start + m[1].length });
      }
      out += m[1];
      last = m.index! + m[0].length;
    }
    out += raw.slice(last);
    chapterParas.push(out);
    offset += out.length + 2;
  }
  const chapter = buildDoc(dir, [{ h1: T.chapterHeading }, ...chapterParas.map((p) => ({ p }))]);
  const R = T.records;
  const F = T.fields;

  return {
    id: crypto.randomUUID(),
    name: name ?? T.projectName,
    documents: [
      {
        id: tutorialDocId,
        title: T.docs.tutorial,
        folderPath: [T.folders.tutorial],
        content: tutorial.content,
        richContent: tutorial.rich,
        entityLinks: [],
        starter: true,
      },
      {
        // No colon in the title: a "Folder: Name" colon would be parsed into a
        // phantom folder. The "Chapter 1" framing lives in the document heading.
        id: chapterDocId,
        title: T.docs.chapter,
        folderPath: [T.folders.story],
        content: chapter.content,
        richContent: chapter.rich,
        entityLinks: chapterEntityLinks,
        starter: true,
      },
    ],
    collections: [
      {
        id: charactersId,
        name: T.tables.characters,
        folderPath: [],
        kind: 'generic',
        assetsEnabled: true,
        color: '#4f8cff',
        schema: [
          { id: 'id', label: 'ID', type: 'string' },
          { id: 'name', label: F.name, type: 'string' },
          { id: 'role', label: F.role, type: 'string' },
          { id: 'description', label: F.description, type: 'text' },
        ],
        rows: [
          {
            id: ariaRowId,
            values: { id: 'ARIA', name: R.ARIA[0], role: R.ARIA[1], description: R.ARIA[2] },
            assets: [],
          },
          {
            id: theronRowId,
            values: { id: 'THERON', name: R.THERON[0], role: R.THERON[1], description: R.THERON[2] },
            assets: [],
          },
          {
            id: veskRowId,
            values: { id: 'VESK', name: R.VESK[0], role: R.VESK[1], description: R.VESK[2] },
            assets: [],
          },
        ],
      },
      {
        id: locationsId,
        name: T.tables.locations,
        folderPath: [T.folders.world],
        kind: 'generic',
        assetsEnabled: true,
        color: '#22b07d',
        schema: [
          { id: 'id', label: 'ID', type: 'string' },
          { id: 'name', label: F.name, type: 'string' },
          { id: 'type', label: F.type, type: 'string' },
          { id: 'description', label: F.description, type: 'text' },
        ],
        rows: [
          {
            id: emberfallRowId,
            values: { id: 'EMBERFALL', name: R.EMBERFALL[0], type: R.EMBERFALL[1], description: R.EMBERFALL[2] },
            assets: [],
          },
          {
            id: crypto.randomUUID(),
            values: { id: 'GLOOMWOOD', name: R.GLOOMWOOD[0], type: R.GLOOMWOOD[1], description: R.GLOOMWOOD[2] },
            assets: [],
          },
        ],
      },
      {
        id: itemsId,
        name: T.tables.items,
        folderPath: [T.folders.world],
        kind: 'generic',
        assetsEnabled: true,
        color: '#b070ff',
        schema: [
          { id: 'id', label: 'ID', type: 'string' },
          { id: 'name', label: F.name, type: 'string' },
          { id: 'type', label: F.type, type: 'string' },
          { id: 'description', label: F.description, type: 'text' },
        ],
        rows: [
          {
            id: crypto.randomUUID(),
            values: { id: 'EMBER_BLADE', name: R.EMBER_BLADE[0], type: R.EMBER_BLADE[1], description: R.EMBER_BLADE[2] },
            assets: [],
          },
          {
            id: cloakRowId,
            values: { id: 'TRAVELERS_CLOAK', name: R.TRAVELERS_CLOAK[0], type: R.TRAVELERS_CLOAK[1], description: R.TRAVELERS_CLOAK[2] },
            assets: [],
          },
        ],
      },
    ],
    documentFolders: [[T.folders.tutorial], [T.folders.story]],
    collectionFolders: [[T.folders.world]],
    datasets: [
      {
        id: 'dialogue',
        name: T.condition.name,
        fieldDefs: [
          { id: 'STAGE', label: T.condition.stage, type: 'number', defaultValue: 1 },
          { id: 'INTERACTION', label: T.condition.interaction, type: 'number', defaultValue: 1 },
        ],
        entries: [
          {
            id: crypto.randomUUID(),
            subjectCollectionId: charactersId,
            subjectEntityId: ariaRowId,
            fields: { STAGE: 1, INTERACTION: 1 },
            result: { kind: 'text', value: T.quotes.aria },
          },
          {
            id: crypto.randomUUID(),
            subjectCollectionId: charactersId,
            subjectEntityId: theronRowId,
            fields: { STAGE: 1, INTERACTION: 2 },
            result: { kind: 'text', value: T.quotes.theron },
          },
        ],
      },
    ],
    timelineLabels: [],
    worldMapDocPins: [],
    worldMapLabelPins: [],
    // Developer experience shows the Assets + Conditions trees by default; the
    // storyteller experience hides both (Assets reveals after the first upload).
    view: {
      // A new project always opens on the starter document in focus view —
      // never the Condition/Dialogue editor.
      uiLayoutMode: "focus",
      uiFocusView: "doc",
      uiShowAssetsTree: experience === "developer",
      uiShowDialogueTree: experience === "developer",
    },
  };
}
