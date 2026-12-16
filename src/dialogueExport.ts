import type { Project, Collection, Dataset, DatasetEntry, DatasetResult, DatasetFieldType, EntityLink } from "./types";

// The subject key for a dataset entry (used for grouping / the top level of the
// dialogue tree): the linked entity's Name, falling back to its ID field, then id.
export function datasetSubjectKey(project: Project, entry: DatasetEntry | any): string {
  const colId = entry?.subjectCollectionId ?? entry?.speakerCollectionId ?? entry?.collectionId;
  const entId = entry?.subjectEntityId ?? entry?.speakerEntityId ?? entry?.entityId ?? entry?.characterId;
  const col = colId ? project.collections.find((c) => c.id === colId) : null;
  const row = col?.rows.find((r) => r.id === entId);
  if (row) return String(row.values["name"] || row.values["id"] || row.id);
  return String(entId ?? "Unknown");
}

// Back-compat alias.
export const dialogueCharKey = datasetSubjectKey;

// The subject key in engine files: the linked record's ID (since 0.1.19, James's call; it was
// the name, which isn't unique and changes on rename). The app's own tree keeps the name.
export function datasetSubjectId(project: Project, entry: DatasetEntry | any): string {
  const colId = entry?.subjectCollectionId ?? entry?.speakerCollectionId ?? entry?.collectionId;
  const entId = entry?.subjectEntityId ?? entry?.speakerEntityId ?? entry?.entityId ?? entry?.characterId;
  const col = colId ? project.collections.find((c) => c.id === colId) : null;
  const row = col?.rows.find((r) => r.id === entId);
  if (row) return String(row.values["id"] || row.id);
  return String(entId ?? "Unknown");
}

// What a condition field's value is called in the exported file and the sidebar tree: a record field's
// value is stored as the record's internal row id and shown / exported as the record's ID.
export function fieldLevelValue(
  collections: Collection[],
  def: { type: string; collectionId?: string },
  raw: string | number | undefined,
): string {
  if (def.type === "record") {
    const col = collections.find((c) => c.id === def.collectionId);
    const row = col?.rows.find((r) => r.id === raw);
    return row ? String(row.values["id"] || row.id) : String(raw ?? "");
  }
  return String(raw ?? "");
}

// Coerce a stored value (always string|number internally) to a typed JSON value.
function coerceTyped(type: DatasetFieldType, value: string | number): string | number | boolean {
  if (type === "bool") return value === "true" || value === 1;
  if (type === "number") return Number(value) || 0;
  return String(value ?? "");
}

// ── Condition file ───────────────────────────────────────────────────────────
// For non-dialogue conditions: each leaf is an array of result objects, which may be
// free text, a plain typed value, or a value coupled to a record's column.
export interface DatasetFile {
  // Index field labels, top-to-bottom. Prefixed with "subject" when any entry
  // sets a subject entity (mirrors how the dialogue file leads with "speaker").
  fields: string[];
  results: Record<string, any>;
}

// Engine-readable form of the record links inside a piece of text (condition text
// results, linked String cells): which span points at which table + record ID.
export function serializeTextLinks(collections: Collection[], value: string, links: EntityLink[] | undefined) {
  return (links ?? [])
    .filter((l) => l.end > l.start)
    .map((l) => {
      const col = collections.find((c) => c.id === l.collectionId);
      const row = col?.rows.find((rr) => rr.id === l.entityId);
      return {
        text: value.slice(l.start, l.end),
        start: l.start,
        end: l.end,
        collection: col?.name ?? l.collectionId,
        record: row ? String(row.values["id"] || row.id) : l.entityId,
      };
    });
}

function serializeResult(project: Project, r: DatasetResult | undefined): any {
  if (!r) return { kind: "value", type: "string", value: "" };
  if (r.kind === "text") {
    const value = String(r.value ?? "");
    const links = serializeTextLinks(project.collections, value, r.links);
    // `links` only when the text references records, so plain results keep their shape.
    return links.length ? { kind: "text", value, links } : { kind: "text", value };
  }
  if (r.kind === "value") {
    return { kind: "value", type: r.valueType, value: coerceTyped(r.valueType, r.value) };
  }
  // column
  const col = project.collections.find((c) => c.id === r.collectionId);
  const row = col?.rows.find((rr) => rr.id === r.entityId);
  const field = col?.schema.find((f) => f.id === r.fieldId);
  const fType: DatasetFieldType =
    field?.type === "number" ? "number" : field?.type === "bool" ? "bool" : "string";
  return {
    kind: "column",
    collection: col?.name ?? r.collectionId,
    // The record's ID (since 0.1.18; it was the name, which isn't unique and changes).
    record: row ? String(row.values["id"] || row.id) : r.entityId,
    field: field?.label ?? r.fieldId,
    type: fType,
    value: coerceTyped(fType, r.value),
  };
}

// One row per entry, in the condition's order: the index keys (subject first when any
// entry sets one, then every field's value) and the serialized result. The nested JSON
// file, CSV, Ink, Yarn and the engine-native files are all built from these rows.
export interface DatasetRow {
  keys: string[];
  subject?: { collection: string; record: string; name: string };
  result: any;
}

export function datasetRows(project: Project, dataset: Dataset): { fields: string[]; rows: DatasetRow[] } {
  const fieldDefs = dataset.fieldDefs ?? [];
  const entries = dataset.entries ?? [];
  const hasSubject = entries.some((e) => e.subjectEntityId);
  const rows = entries.map((entry): DatasetRow => {
    const keys: string[] = [];
    if (hasSubject) keys.push(datasetSubjectId(project, entry));
    for (const def of fieldDefs) keys.push(fieldLevelValue(project.collections, def, entry.fields?.[def.id]));
    let subject: DatasetRow["subject"];
    if (entry.subjectEntityId) {
      const col = project.collections.find((c) => c.id === entry.subjectCollectionId);
      const row = col?.rows.find((r) => r.id === entry.subjectEntityId);
      subject = {
        collection: col?.name ?? String(entry.subjectCollectionId ?? ""),
        record: row ? String(row.values["id"] || row.id) : String(entry.subjectEntityId),
        name: datasetSubjectKey(project, entry),
      };
    }
    return { keys, subject, result: serializeResult(project, entry.result) };
  });
  return { fields: [...(hasSubject ? ["subject"] : []), ...fieldDefs.map((d) => d.label || d.id)], rows };
}

export function buildDatasetFile(project: Project, dataset: Dataset): DatasetFile {
  const { fields, rows } = datasetRows(project, dataset);
  const data: Record<string, any> = {};
  for (const { keys: levels, result: serialized } of rows) {
    if (levels.length === 0) {
      if (!Array.isArray(data["_"])) data["_"] = [];
      data["_"].push(serialized);
      continue;
    }

    let node: any = data;
    for (let i = 0; i < levels.length; i++) {
      const key = levels[i];
      if (i === levels.length - 1) {
        if (!Array.isArray(node[key])) node[key] = [];
        node[key].push(serialized);
      } else {
        if (!node[key] || Array.isArray(node[key])) node[key] = {};
        node = node[key];
      }
    }
  }

  return { fields, results: data };
}

// The id of the default seed condition ("Dialogue"). Only used to give it a stable
// id on migration — it is otherwise a perfectly ordinary condition.
export const DIALOGUE_DATASET_ID = "dialogue";
