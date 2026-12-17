import { describe, expect, it } from 'vitest';
import { createStarterProject, GAME_KINDS, starterRecordId, type GameKind } from '../platform/starterProject';

const linked = (p: ReturnType<typeof createStarterProject>) => {
  const doc = p.project.documents.find((d) => d.id === p.mainDocId)!;
  return doc.entityLinks.map((l) => doc.content.slice(l.start, l.end));
};

describe('welcome flow starter project', () => {
  const base = {
    world: 'Ashenreach',
    premise: 'A drowned kingdom where the tide gods have gone silent.',
    setting: 'Dark fantasy',
    character: 'Mara Vell',
    characterWho: 'A smuggler with a debt',
    place: 'Saltmere',
    placeKind: 'Half-sunken port city',
  };

  it('links the typed character and place in the first chapter, in every language', () => {
    for (const lang of ['en', 'zh', 'es', 'de', 'pt', 'hi', 'ar', 'ja']) {
      const r = createStarterProject({ kind: 'rpg', ...base }, lang);
      expect(linked(r).sort(), lang).toEqual(['Mara Vell', 'Saltmere']);
      const doc = r.project.documents.find((d) => d.id === r.mainDocId)!;
      expect(JSON.parse(doc.richContent!).root.children.length).toBeGreaterThan(1);
    }
  });

  it('names the project after the world and adds the records', () => {
    const r = createStarterProject({ kind: 'rpg', ...base, engine: 'Godot' }, 'en');
    expect(r.project.name).toBe('Ashenreach');
    expect(r.project.collections.map((c) => c.name)).toEqual(['Characters', 'Locations', 'Items', 'Quests']);
    expect(r.project.collections[0].rows[0].values).toMatchObject({ id: 'MARA_VELL', name: 'Mara Vell', role: 'A smuggler with a debt' });
    expect(r.project.collections[1].rows[0].values).toMatchObject({ id: 'SALTMERE', type: 'Half-sunken port city' });
    expect(r.project.documents.map((d) => d.title)).toEqual(['Act 1', 'World notes']);
    expect(r.project.documents.every((d) => d.starter)).toBe(true);
    expect(r.project.datasets.map((d) => d.name)).toEqual(['Dialogue']);
    expect(r.project.view?.uiShowDialogueTree).toBe(true);
    expect(r.project.documents[1].content).toContain('Engine: Godot');
  });

  it('every game kind gets its own tables, an act and a dialogue condition', () => {
    const names = (kind: GameKind) => createStarterProject({ kind, ...base }, 'en').project.collections.map((c) => c.name);
    expect(names('action')).toEqual(['Characters', 'Levels', 'Enemies', 'Abilities']);
    expect(names('narrative')).toEqual(['Characters', 'Locations']);
    expect(names('strategy')).toEqual(['Characters', 'Locations', 'Factions', 'Units']);
    expect(names('other')).toEqual(['Characters', 'Locations', 'Items']);
    for (const kind of GAME_KINDS) {
      for (const lang of ['en', 'zh', 'es', 'de', 'pt', 'hi', 'ar', 'ja']) {
        const r = createStarterProject({ kind, ...base }, lang);
        expect(r.project.collections.every((c) => c.name.trim()), `${kind} ${lang}`).toBe(true);
        expect(r.project.datasets).toHaveLength(1);
        expect(linked(r).sort()).toEqual(['Mara Vell', 'Saltmere']);
      }
    }
  });

  it('older kinds still build what they used to', () => {
    const r = createStarterProject({ kind: 'tabletop', ...base }, 'en');
    expect(r.project.collections.map((c) => c.name)).toEqual(['NPCs', 'Locations', 'Factions']);
    expect(r.project.documents.map((d) => d.title)).toEqual(['Session 1', 'World notes']);
    expect(r.project.datasets).toEqual([]);
  });

  it('works with only a place, only a character, or nothing', () => {
    expect(linked(createStarterProject({ kind: 'narrative', place: 'Saltmere' }))).toEqual(['Saltmere']);
    expect(linked(createStarterProject({ kind: 'narrative', character: 'Mara' }))).toEqual(['Mara']);
    const empty = createStarterProject({ kind: 'other' });
    expect(linked(empty)).toEqual([]);
    expect(empty.project.collections.every((c) => c.rows.length === 0)).toBe(true);
  });

  it('a blank project is one empty document and two empty tables', () => {
    const r = createStarterProject({ kind: 'blank', ...base });
    expect(r.project.documents).toHaveLength(1);
    expect(r.project.collections.map((c) => c.rows.length)).toEqual([0, 0]);
    expect(r.project.name).toBe('Ashenreach');
  });

  it('the engine picked sets up that engine\'s own files', () => {
    const godot = createStarterProject({ kind: 'rpg', world: 'Ashenreach', engine: 'Godot', engineId: 'godot' }).project;
    expect(godot.engineFormats).toEqual({ engine: 'godot', data: ['json', 'godot'], dialogue: [] });
    const unreal = createStarterProject({ kind: 'action', engine: 'Unreal', engineId: 'unreal' }).project;
    expect(unreal.engineFormats?.data).toEqual(['json', 'csv']);
    expect(createStarterProject({ kind: 'rpg' }).project.engineFormats).toBeUndefined();
    expect(createStarterProject({ kind: 'blank', engineId: 'unity' }).project.engineFormats).toBeUndefined();
  });

  it('record IDs stay ASCII', () => {
    expect(starterRecordId('Élodie d’Arc', 'X')).toBe('ELODIE_D_ARC');
    expect(starterRecordId('角色', 'CHARACTER_1')).toBe('CHARACTER_1');
  });
});
