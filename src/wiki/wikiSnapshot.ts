// Builds the public wiki snapshot (what `public_wikis.snapshot` holds) from a project.
// Pure, so it can be tested in Node. Redacted text is masked here (see redact.ts):
// nothing marked redacted, no private pin note and no secret pin ever leaves the
// author's project through this function.
import type { Collection, CollectionRow, EntityLink, Id, Project } from "../types";
import { redactForWiki } from "./redact";

// Copy of a world-map pin without its private note.
const withoutPinNote = <T extends { note?: string }>(pin: T): T => {
  if (pin.note === undefined) return pin;
  const copy = { ...pin };
  delete copy.note;
  return copy;
};

const coverOf = (r: CollectionRow) => {
  const a = (r.assets ?? []).find((x) => x.id === r.profileAssetId);
  return a ? { path: a.path, mime: a.mime, name: a.name, size: a.size } : null;
};

// A record's description, masked. Memoised per row so a record that is both on a
// published table and linked from a page is only processed once.
function makeDescriber() {
  const cache = new Map<CollectionRow, { rich: string; text: string; links: EntityLink[] }>();
  return (c: Collection, r: CollectionRow) => {
    let hit = cache.get(r);
    if (!hit) {
      const enabled = c.descriptionEnabled !== false;
      const plain = String(r.values?.description ?? "");
      if (!enabled) hit = { rich: "", text: "", links: [] };
      else {
        const m = redactForWiki(r.descriptionRich ?? "", plain, r.descriptionLinks ?? []);
        hit = { rich: m.richContent, text: m.content, links: m.entityLinks };
      }
      cache.set(r, hit);
    }
    return hit;
  };
}

const publicValues = (r: CollectionRow, description: string) => {
  const values: Record<string, any> = {};
  for (const [k, v] of Object.entries(r.values ?? {})) {
    if (k === "id") continue; // do not expose the ID field
    values[k] = k === "description" ? description : (v as any);
  }
  return values;
};

export function buildWikiSnapshot(p: Project, docIds: Id[], colIds: Id[]) {
  const docSet = new Set(docIds);
  const colSet = new Set(colIds);
  const describe = makeDescriber();
  const allCols = p.collections ?? [];

  const collections = allCols
    .filter((c) => colSet.has(c.id))
    .map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      color: c.color,
      folderPath: c.folderPath ?? [],
      // The Description renders as the page body, not in the field list.
      schema: (c.schema ?? []).filter((f) => f.id !== "id" && f.id !== "description"),
      descriptionEnabled: c.descriptionEnabled !== false,
      rows: (c.rows ?? []).map((r) => {
        const d = describe(c, r);
        return {
          id: r.id, // internal id (not rendered publicly)
          values: publicValues(r, d.text),
          cover: coverOf(r), // only the cover image is published
          descriptionRich: d.rich,
          descriptionLinks: d.links,
        };
      }),
    }));

  const documents = (p.documents ?? [])
    .filter((d) => docSet.has(d.id))
    .map((d) => {
      const m = redactForWiki((d as any).richContent ?? "", d.content ?? "", d.entityLinks ?? []);
      return {
        id: d.id,
        title: d.title,
        folderPath: d.folderPath ?? [],
        content: m.content,
        richContent: m.richContent,
        // Every link is kept; they resolve against linkedEntities below, so a link
        // works even when its record's table isn't published as its own page.
        entityLinks: m.entityLinks,
      };
    });

  // Lightweight lookup of every record referenced by a published page or a
  // published record's description.
  const linkedEntities: Record<string, any> = {};
  const addLinked = (l: EntityLink) => {
    const k = `${l.collectionId}:${l.entityId}`;
    if (linkedEntities[k]) return;
    const col = allCols.find((c) => c.id === l.collectionId);
    const row = col?.rows.find((r) => r.id === l.entityId);
    if (!col || !row) return;
    linkedEntities[k] = {
      collectionId: col.id,
      entityId: row.id,
      collectionName: col.name,
      color: col.color,
      published: colSet.has(col.id),
      schema: (col.schema ?? []).filter((f) => f.id !== "id"),
      values: publicValues(row, describe(col, row).text),
      cover: coverOf(row),
    };
  };
  for (const d of documents) d.entityLinks.forEach(addLinked);
  for (const c of collections) for (const r of c.rows) (r.descriptionLinks ?? []).forEach(addLinked);

  const publicTexts = (p.worldMapTexts ?? []).filter((l) => !l.secret);
  const worldMap = p.view?.worldMapIncludeInWiki
    ? {
        imagePath: p.view?.worldMapImagePath ?? null,
        name: p.view?.worldMapName ?? "",
        // Pin notes are the author's private notes, and secret pins / text are hidden
        // from players: neither is ever published.
        docPins: (p.worldMapDocPins ?? []).filter((pin) => !pin.secret).map(withoutPinNote),
        labelPins: (p.worldMapLabelPins ?? []).filter((pin) => !pin.secret).map(withoutPinNote),
        ...(publicTexts.length > 0 ? { texts: publicTexts } : {}),
        // Distance + unit only, so the wiki map can draw a scale bar.
        ...(p.view?.worldMapScale && p.view.worldMapScale.distance > 0
          ? { scale: { distance: p.view.worldMapScale.distance, unit: p.view.worldMapScale.unit } }
          : {}),
      }
    : null;

  return { name: p.name, documents, collections, linkedEntities, worldMap };
}
