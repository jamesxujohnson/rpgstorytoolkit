import type { WikiAppearance } from "./wiki/appearance";
export type Id = string;

// what "kind" of collection this is
export type CollectionKind = "generic" | "characters";

export interface CollectionField {
  id: Id;
  label: string;
  type: "string" | "number" | "text" | "bool";
}

export interface AssetFile {
  id: Id;
  name: string;
  mime: string;
  size: number;
  path: string; // Supabase storage path (bucket = "assets")
  createdAt: string; // ISO string
  // Web form only: the file's place in the desktop vault (e.g. "characters/MAIN/run_fire/run_fire1.png"),
  // so a download goes back into the same subfolder. Set by rekeyForWeb, dropped again on the way down.
  vaultPath?: string;
  // How the asset viewer plays this image (only the preview: never written to engine files).
  sprite?: AssetSpriteSettings;
}

// Viewer settings for one image asset. Absent = use the automatic detection.
export interface AssetSpriteSettings {
  cols?: number;
  rows?: number;
  frames?: number; // frames used when the last row of a sheet is partly empty
  fps?: number; // preview speed only
  notSprite?: boolean; // the user said "this is just a picture"
  smooth?: boolean; // true = smooth scaling; default is sharp (pixel art) for small images
}

// Context passed when uploading a world-map image so the upload can be filed as a
// record asset: either an existing record (entity mode) or a record auto-created
// from a typed name (text mode).
export interface WorldNameCtx {
  mode: "text" | "entity";
  name?: string;
  collectionId?: Id;
  entityId?: Id;
}

export interface CollectionRow {
  id: Id;
  values: Record<string, string | number>;
  assets?: AssetFile[]; // file attachments
  profileAssetId?: Id;  // one of assets[].id

  // Rich body for the record's Description field (edited "as a page"), mirroring how
  // documents store richContent + entityLinks. `values.description` is the plain-text
  // mirror (table preview / export / wiki fallback).
  descriptionRich?: string;            // Lexical JSON
  descriptionLinks?: EntityLink[];     // entity-link chips within the description

  // Record links inside String cells, keyed by field id. `values[fieldId]` stays the
  // plain-text mirror; this holds the Lexical JSON + chips (only for cells with links).
  cellLinks?: Record<string, { richValue: string; links: EntityLink[] }>;

  // Public wiki: per-record override of a property's visibility, keyed by field id
  // ("shown" overrides a column that is redacted/hidden). Absent = follow the column.
  wikiCells?: Record<string, WikiFieldVisibility>;
}

// How a property appears on the public wiki: shown, blurred until clicked (spoiler),
// a black bar (redacted), or left out (hidden).
export type WikiFieldVisibility = "shown" | "spoiler" | "redacted" | "hidden";

export interface Collection {
  id: Id;
  name: string;

  // Folder path (display names) this collection lives under. Empty/undefined = root.
  // Supports arbitrary nesting. Decoupled from the name.
  folderPath?: string[];

  color: string; // UI + highlight color
  kind: CollectionKind;
  assetsEnabled?: boolean; // default true; when false, hide asset/profile UI for this collection
  // Columns hidden in the author's own table view (field ids). Never affects the wiki,
  // the record's page or engine files.
  hiddenColumns?: string[];
  // Mirrors wikiFields.description !== "hidden" for app versions before 0.1.27, where it
  // hid the Description everywhere. Read and written only through columnVisibility.ts.
  descriptionEnabled?: boolean;
  schema: CollectionField[];
  rows: CollectionRow[];
  // Public wiki: columns that are redacted or hidden for every record (field id ->
  // visibility). Absent = shown. Records can override per cell (row.wikiCells).
  wikiFields?: Record<string, WikiFieldVisibility>; // never "shown" (dropped)
}

export interface EntityLink {
  id: Id;
  docId: Id;
  collectionId: Id;
  entityId: Id;
  start: number;
  end: number;
}

export interface Document {
  id: Id;
  title: string;
  content: string;

  // Folder path (display names) this document lives under, e.g. ["Act 1", "Scenes"].
  // Empty/undefined = root. Supports arbitrary nesting. Decoupled from the title.
  folderPath?: string[];

  // Rich text editor state (Lexical JSON). Kept separate so existing features
  // that depend on plain-text indexing (entity link ranges, exports, etc.)
  // continue to work against `content`.
  richContent?: string;

  entityLinks: EntityLink[];
  timelinePos?: number; // ✅ NEW (integer slot on timeline)
  // Made by the app for a new project (welcome flow / example), not written by the
  // user: doesn't count toward the free plan's document limit.
  starter?: boolean;
}

// ── Datasets ───────────────────────────────────────────────────────────────
// A "dataset" generalizes the old Dialogue feature: a set of user-defined fields
// (e.g. Stage, Interaction) that index into a result. The default project ships a
// "Dialogue" dataset whose results are text lines, but a dataset's result can also
// be a plain typed value or a value coupled to a record's column.

export type DatasetFieldType = "number" | "string" | "bool";

// User-configurable dataset index fields (Dialogue defaults: Stage, Interaction).
export interface DatasetFieldDef {
  id: Id; // stable key used in saved entry.fields
  label: string; // user-facing label (e.g. "Stage", "Scene", "Chapter")
  // A plain value type, or "record": each entry picks a record of `collectionId` (stored by its
  // internal row id, so renaming the record's ID can't break it; exported as the record's ID).
  type: DatasetFieldType | "record";
  collectionId?: Id;
  defaultValue?: number | string;
}

// Per-entry result. Chosen independently per entry.
//  - "text":   free text (a dialogue line)
//  - "value":  a plain typed value (no record coupling)
//  - "column": a value written to a specific record's column; its type follows
//              that column (string/number/bool). Reads like "<record>.<field> = value".
export type DatasetResult =
  // `value` is the plain text. When it holds record links, `richValue` (Lexical JSON
  // with EntityLink chips) is the source of truth and `links` its offset index.
  | { kind: "text"; value: string; richValue?: string; links?: EntityLink[] }
  | { kind: "value"; valueType: DatasetFieldType; value: string | number }
  | { kind: "column"; collectionId: Id; entityId: Id; fieldId: Id; value: string | number };

export interface DatasetEntry {
  id: Id;
  // Optional subject entity (for the Dialogue dataset this is the speaker).
  subjectCollectionId?: Id;
  subjectEntityId?: Id;
  fields: Record<string, string | number>;
  result: DatasetResult;
}

export interface Dataset {
  id: Id;
  name: string;
  fieldDefs: DatasetFieldDef[];
  entries: DatasetEntry[];
}

// Back-compat alias: existing imports referenced DialogueFieldDef.
export type DialogueFieldDef = DatasetFieldDef;

// Legacy dialogue entry shape (older saves / pre-dataset). Only read during
// migration in normalizeLoadedProject — not used as a live model anymore.
export interface DialogueEntry {
  id: Id;
  linkId?: Id;
  speakerCollectionId?: Id;
  speakerEntityId?: Id;
  characterId?: Id;
  documentId: Id;
  fields: Record<string, string | number>;
  text: string;
}

export interface TimelineLabel {
  id: Id;
  position: number;

  // Labels now reference an entity from a collection (collection -> entity)
  collectionId: Id;
  entityId: Id;
}

// ── Line-style (Gantt) timeline ──────────────────────────────────────────────
// An alternative timeline layout: a single horizontal line where docs occupy a
// start..end span and records can be pinned as points or spans. Positions are
// abstract fractions of the line (0–100), independent of the section-style data.
export interface TimelineLineDoc {
  docId: Id;
  start: number; // 0–100
  end?: number;  // 0–100 (>= start); when unset the doc is a pin, not a range
  order?: number; // vertical lane order (sorted ascending); fractional values allowed
}

export interface TimelineLinePin {
  id: Id;
  collectionId: Id;
  entityId: Id;
  start: number;  // 0–100
  end?: number;   // when set, the pin is a range; otherwise a single point
  order?: number; // vertical lane order (sorted ascending); fractional values allowed
}

export interface TimelineLine {
  docs: TimelineLineDoc[];
  pins: TimelineLinePin[];
}

export type TimelineCoversMap = Record<number, string>; // beat -> Supabase storage path (bucket "assets")

export interface TimelineCover {
  position: number; // timeline beat index
  path: string;     // Supabase storage path (bucket "assets")
}

// A drawn region (polygonal lasso) attached to a pin. Percentage points of the map.
export interface MapBorderPoint { x: number; y: number }

export interface WorldMapDocPin {
  id: Id;
  docId: Id;
  x: number; // 0–100, percentage of map image width
  y: number; // 0–100, percentage of map image height
  border?: MapBorderPoint[]; // optional drawn region linked to this pin
  icon?: string; // optional marker icon key (see MAP_PIN_ICONS in WorldMap.tsx)
  color?: string; // optional marker colour (hex); defaults to the accent / table colour
  note?: string; // optional private note shown in the pin's popup (never published to the wiki)
  secret?: boolean; // optional: hidden in the map's player view and left out of the public wiki
}

export interface WorldMapLabelPin {
  id: Id;
  collectionId: Id;
  entityId: Id;
  x: number;
  y: number;
  border?: MapBorderPoint[];
  icon?: string;
  color?: string;
  note?: string;
  secret?: boolean;
}

// A change to one pin's look or note. null clears a field back to its default.
export interface MapPinPatch {
  icon?: string | null;
  color?: string | null;
  note?: string | null;
  secret?: boolean | null; // true hides the pin from players (player view + wiki); null/false shows it
}

// Free text written on the map (sea names, region names, notes), independent of pins.
// Position is a percentage of the image like pins; size is a preset scaled to the image
// width, so labels grow and shrink with the map like painted-on text.
export type MapTextSize = "s" | "m" | "l" | "xl";
export interface MapTextLabel {
  id: Id;
  text: string;
  x: number; // 0-100, percentage of map image width (label centre)
  y: number; // 0-100, percentage of map image height
  size?: MapTextSize; // default "m"
  color?: string; // hex; default white with a dark halo
  rotation?: number; // degrees, -90..90; default 0
  italic?: boolean;
  caps?: boolean; // spaced capitals, the classic region-name look
  secret?: boolean; // hidden in the map's player view and left out of the public wiki
}

// Optional map scale for the measure tool: the map image's full width equals
// `distance` `unit`s (e.g. 1200 miles). Set by calibrating a measured line.
export interface MapScale {
  distance: number;
  unit: string;
  // Optional travel speeds for the measure tool ("On foot: 24 miles a day"), in the
  // scale's unit per day. Absent = sensible presets for miles / km / leagues; [] = none.
  travel?: MapTravelSpeed[];
}

export interface MapTravelSpeed {
  name: string;
  perDay: number;
}

// Fog of war for a map's player view. When `on`, everything outside the revealed areas
// is dark for players (the editor shows it as a light shade). Reveals are polygons in
// percentage points of the map, like pin regions. Project data only, never in engine files.
// A revealed area. Without `r` it's a lasso polygon. With `r` it's a brush stroke: `points` is the
// path the brush followed (padded to 3+ points) and `r` the brush radius in % of the image width.
// `cover: true` = a cover-brush stroke that hides again what earlier reveals showed (later wins).
export interface MapFogReveal { id: Id; points: MapBorderPoint[]; r?: number; cover?: boolean }
export interface MapFog {
  on: boolean;
  reveals: MapFogReveal[];
}

// A saved world map = a record + its image + its own pins. The currently-open map's
// live data lives in the legacy view.worldMap* + project.worldMap*Pins fields; this
// array is the archive of all maps (incl. the active one) used for "Load map".
export interface WorldMapEntry {
  id: Id;
  collectionId: Id;
  entityId: Id;
  name: string;
  imagePath?: string;
  docPins: WorldMapDocPin[];
  labelPins: WorldMapLabelPin[];
  includeInWiki?: boolean;
  scale?: MapScale;
  texts?: MapTextLabel[];
  fog?: MapFog;
}

export interface WikiSettings {
  published?: boolean;
  slug?: string;

  // If true, changing project name will NOT auto-update slug
  slugOverride?: boolean;

  includedDocumentIds?: Id[];
  includedCollectionIds?: Id[];

  // Home page (document id)
  homeDocumentId?: Id;

  // ✅ SEO / indexing
  seoTitle?: string;         // <title> and og:title
  seoDescription?: string;   // meta description and og:description
  seoImageUrl?: string;      // og:image (optional)
  allowIndexing?: boolean;   // true => index/follow, false => noindex/nofollow

  // Look of the public wiki (layout, theme, fonts, cover). See src/wiki/appearance.ts.
  appearance?: WikiAppearance;
}

export interface ProjectViewSettings {
  timelineEnabled?: boolean;
  timelineBeatCount?: number;

  // ✅ Cover image per timeline section/beat
  timelineCovers?: TimelineCoversMap;

  // ✅ Custom title per timeline section/beat (beat index -> title)
  timelineSectionTitles?: Record<number, string>;

  // ✅ Timeline layout: classic sections, or a single Gantt-style line. Default "section".
  timelineStyle?: "section" | "line";

  // ✅ Public wiki publishing settings
  wiki?: WikiSettings;

  // ✅ Persist UI layout
  uiShowLeftPanel?: boolean;   // legacy (panel visibility) — kept for back-compat
  uiShowMiddlePanel?: boolean; // legacy
  uiShowRightPanel?: boolean;  // legacy
  uiLayoutMode?: "focus" | "dual";        // sidebar + one editor, or both side-by-side
  uiFocusView?: "doc" | "collection" | "dataset"; // which editor focus mode shows
  uiShowAssetsTree?: boolean;  // Assets tree in the left sidebar
  uiShowDialogueTree?: boolean; // Datasets tree in the left sidebar
  activeDatasetId?: Id;        // selected dataset for the Dataset view

  // Dual-view tool side (web only): when set, one side of Dual view shows the
  // Timeline or World Map; the other side acts like focus mode (doc/database/conditions).
  uiDualTool?: "timeline" | "worldmap" | null;
  uiDualToolSide?: "left" | "right"; // which side hosts the tool

  // ✅ Persist timeline overlay height
  uiTimelineHeight?: number;

  // ✅ Persist sidebar folder collapse state
  uiCollapsedDocumentGroups?: Record<string, boolean>;
  uiCollapsedCollectionGroups?: Record<string, boolean>;

  // ✅ Persist collection column widths (key = "collectionId:fieldId")
  uiColumnWidths?: Record<string, number>;

  // ✅ Persist panel sizes (percentages, as returned by react-resizable-panels onLayout)
  uiPanelSizes?: number[]; // [left, middle, right] — only includes visible panels

  // ✅ World Map
  worldMapImagePath?: string; // Supabase storage path (bucket "assets")
  worldMapName?: string;
  worldMapNameCollectionId?: Id;
  worldMapNameEntityId?: Id;
  worldMapIncludeInWiki?: boolean;
  activeWorldMapId?: Id; // which saved map (project.worldMaps) is currently open
  worldMapScale?: MapScale; // the open map's scale (archived into worldMaps[].scale)
  worldMapFog?: MapFog; // the open map's fog of war (archived into worldMaps[].fog)
}


export interface Project {
  id: Id;
  name: string;

  documents: Document[];
  collections: Collection[];

  // Explicit folder paths (display-name segments) so empty folders persist even
  // when they contain no documents/collections yet. e.g. [["Act 1","Scenes"]].
  documentFolders?: string[][];
  collectionFolders?: string[][];

  // Canonical store for the generalized Dialogue/Datasets feature. The first
  // dataset (id "dialogue") is the default Dialogue dataset.
  datasets: Dataset[];

  // Legacy fields — only present on old saves; migrated into `datasets` on load.
  dialogueEntries?: DialogueEntry[];
  dialogueFieldDefs?: DialogueFieldDef[];

  view?: ProjectViewSettings;

  timelineLabels?: TimelineLabel[];
  timelineLine?: TimelineLine; // line-style (Gantt) data; independent of section data
  worldMapDocPins?: WorldMapDocPin[];
  worldMapLabelPins?: WorldMapLabelPin[];
  worldMapTexts?: MapTextLabel[]; // free text labels on the open map (archived into worldMaps[].texts)
  worldMaps?: WorldMapEntry[]; // archive of all saved maps (incl. the active one)

  // Set on the WEB copy each time a desktop app pushes it, so the web app can show
  // "also on desktop, last synced …" and which folder it is linked to (`folder` is the
  // folder's own name, never its path; absent on copies pushed by 0.1.27 and older).
  desktopSync?: { at: string; folder?: string };

  // Items that were edited in two places (this device and the web, an AI assistant, …).
  // A merge keeps both versions and lists the pair here until the user picks one in the
  // review screen (src/SyncReview.tsx). Absent / empty = nothing to review.
  syncReview?: SyncReviewItem[];

  // Which engine files are written into the vault on save (and into the web "Engine
  // files" ZIP). Absent = JSON + Markdown only, as before. See src/engineFormats.ts.
  engineFormats?: EngineFormats;
}

export interface SyncReviewItem {
  id: string;
  kind: "document" | "record" | "entry";
  // Where the other version came from ("web" | "outside" = an AI assistant or another tab).
  source: "web" | "outside";
  // The version that stayed in place, and the copy holding the other version.
  keepId: Id;
  otherId: Id;
  collectionId?: Id; // records
  datasetId?: Id;    // condition entries
  name: string;
  at: string; // ISO time of the merge
  copyLabel?: string; // what the copy's title / name was suffixed with, e.g. "web copy"
}

// Engine file formats. "data" formats cover tables and conditions; "dialogue" formats
// are scripts built from conditions; "documents" is Markdown. JSON / Markdown are the
// tables/, conditions/ and documents/ folders; every other format has its own folder.
export type EngineDataFormat = "json" | "csv" | "godot" | "unity" | "rpgmaker";
export type EngineDialogueFormat = "ink" | "yarn";
export type EngineDocumentFormat = "md";
export type EngineChoice = "godot" | "unity" | "unreal" | "gamemaker" | "rpgmaker" | "other";
export interface EngineFormats {
  data?: EngineDataFormat[];
  dialogue?: EngineDialogueFormat[];
  documents?: EngineDocumentFormat[];
  engine?: EngineChoice; // the "I'm making my game in" pick (only a UI hint)
  // Tables put straight into RPG Maker MZ's own database (collection id -> data/<File>.json),
  // synced both ways on desktop when the vault is inside an RPG Maker project. src/rmDatabase.ts.
  rmDatabase?: Record<Id, "Actors" | "Classes" | "Skills" | "Items" | "Weapons" | "Armors" | "Enemies" | "States">;
}

export type Profile = {
  id: string;
  is_pro: boolean;
};
