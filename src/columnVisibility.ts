// Two separate things a table column can be, kept apart on purpose:
//  - hidden in the author's own table view (Collection.hiddenColumns; Columns menu), and
//  - hidden / redacted / a spoiler on the public wiki (Collection.wikiFields; the globe).
// Changing one never changes the other. Pure, so it can be tested in Node.
import type { Collection, CollectionField, WikiFieldVisibility } from "./types";

type ColumnSettings = Pick<Collection, "hiddenColumns" | "wikiFields" | "descriptionEnabled">;

const WIKI_VALUES: WikiFieldVisibility[] = ["spoiler", "redacted", "hidden"];

/** Columns the table view shows. Name can't be hidden. */
export function visibleFields(c: Collection): CollectionField[] {
  const hidden = new Set(c.hiddenColumns ?? []);
  return c.schema.filter((f) => f.id === "name" || !hidden.has(f.id));
}

/** Show or hide one column in the table view. */
export function withColumnHidden(c: Collection, fieldId: string, hide: boolean): Collection {
  const next = (c.hiddenColumns ?? []).filter((id) => id !== fieldId);
  if (hide && fieldId !== "name") next.push(fieldId);
  const copy = { ...c };
  if (next.length) copy.hiddenColumns = next; else delete copy.hiddenColumns;
  return copy;
}

/** Set how a column appears on the public wiki. */
export function withColumnWikiVisibility(c: Collection, fieldId: string, vis: WikiFieldVisibility | undefined): Collection {
  const next = { ...(c.wikiFields ?? {}) };
  if (!vis || vis === "shown") delete next[fieldId]; else next[fieldId] = vis;
  const copy = { ...c };
  if (Object.keys(next).length) copy.wikiFields = next; else delete copy.wikiFields;
  // Mirrored for app versions before 0.1.27, which only know this flag: they then keep
  // a wiki-hidden description off the wiki too.
  if (fieldId === "description") copy.descriptionEnabled = next.description !== "hidden";
  return copy;
}

/** Is the Description left off the wiki? (The flag alone counts too, for older data.) */
export const descriptionHiddenOnWiki = (c: ColumnSettings): boolean =>
  c.wikiFields?.description === "hidden" || c.descriptionEnabled === false;

/**
 * Column settings of a loaded table, cleaned. Before 0.1.27 turning the Description off
 * hid it in the table and on the wiki at once, so that becomes both settings: nothing
 * that was off the wiki appears there because of the update.
 */
export function loadColumnSettings(raw: unknown): ColumnSettings {
  const c = (raw ?? {}) as Record<string, unknown>;
  const wikiFields: Record<string, WikiFieldVisibility> = {};
  if (c.wikiFields && typeof c.wikiFields === "object") {
    for (const [k, v] of Object.entries(c.wikiFields)) {
      if (WIKI_VALUES.includes(v as WikiFieldVisibility)) wikiFields[k] = v as WikiFieldVisibility;
    }
  }
  const hidden = new Set((Array.isArray(c.hiddenColumns) ? c.hiddenColumns.map(String) : []).filter((id) => id !== "name"));
  if (c.descriptionEnabled === false && wikiFields.description !== "hidden") {
    hidden.add("description");
    wikiFields.description = "hidden";
  }
  return {
    descriptionEnabled: wikiFields.description !== "hidden",
    ...(hidden.size ? { hiddenColumns: [...hidden] } : {}),
    ...(Object.keys(wikiFields).length ? { wikiFields } : {}),
  };
}
