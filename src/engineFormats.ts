// Engine file formats (File → Engine files…). Pure: builds the text of every file a
// format writes, as vault-relative paths, so the desktop app, the local MCP server
// (both through vaultFiles.ts writeGameFiles) and the web ZIP export share one code
// path. No Tauri / Supabase / DOM imports.
//
// Every file here is a copy built from the project on save, so turning a format on or
// off never changes the project. JSON (tables/, conditions/) and Markdown (documents/)
// are the original folders and stay as they were; every other format gets its own
// top-level folder (csv/, godot/, unity/, rpgmaker/, ink/, yarn/), which James picked
// on 16 Dec 2026 so nothing in an existing game's paths moves.
import type {
  Project, Collection, Dataset,
  EngineFormats, EngineDataFormat, EngineDialogueFormat, EngineDocumentFormat, EngineChoice,
} from "./types";
import { toSlug, colVaultSegments } from "./platform/slugify";
import { buildDatasetFile, datasetRows, serializeTextLinks, type DatasetRow } from "./dialogueExport";
import { cleanRmDatabaseMap } from "./rmDatabase";

export const DATA_FORMATS: EngineDataFormat[] = ["json", "csv", "godot", "unity", "rpgmaker"];
export const DIALOGUE_FORMATS: EngineDialogueFormat[] = ["ink", "yarn"];
export const DOCUMENT_FORMATS: EngineDocumentFormat[] = ["md"];

// The folder each extra format owns (JSON / Markdown keep tables/, conditions/, documents/).
export const FORMAT_FOLDER: Record<string, string> = {
  csv: "csv", godot: "godot", unity: "unity", rpgmaker: "rpgmaker", ink: "ink", yarn: "yarn",
};

export interface ResolvedFormats {
  data: EngineDataFormat[];
  dialogue: EngineDialogueFormat[];
  documents: EngineDocumentFormat[];
}

// Absent lists mean the defaults (JSON + Markdown), so older projects write exactly what
// they always did.
export function resolveFormats(f: EngineFormats | undefined): ResolvedFormats {
  const pick = <T extends string>(list: T[] | undefined, all: T[], def: T[]) =>
    Array.isArray(list) ? all.filter((x) => list.includes(x)) : def;
  return {
    data: pick(f?.data, DATA_FORMATS, ["json"]),
    dialogue: pick(f?.dialogue, DIALOGUE_FORMATS, []),
    documents: pick(f?.documents, DOCUMENT_FORMATS, ["md"]),
  };
}

// A stored setting, kept only in its known shape (older or hand-edited projects).
const ENGINES: EngineChoice[] = ["godot", "unity", "unreal", "gamemaker", "rpgmaker", "other"];
export function cleanEngineFormats(raw: unknown): EngineFormats | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const list = <T extends string>(v: unknown, all: T[]): T[] | undefined =>
    Array.isArray(v) ? all.filter((x) => v.includes(x)) : undefined;
  const out: EngineFormats = {};
  const data = list(r.data, DATA_FORMATS), dialogue = list(r.dialogue, DIALOGUE_FORMATS), documents = list(r.documents, DOCUMENT_FORMATS);
  if (data) out.data = data;
  if (dialogue) out.dialogue = dialogue;
  if (documents) out.documents = documents;
  if (typeof r.engine === "string" && (ENGINES as string[]).includes(r.engine)) out.engine = r.engine as EngineChoice;
  const rm = cleanRmDatabaseMap(r.rmDatabase);
  if (rm) out.rmDatabase = rm;
  return Object.keys(out).length ? out : undefined;
}

// The ticks an engine pick suggests (added to what's on; JSON + Markdown stay).
export function suggestedFormats(engine: EngineChoice): { data: EngineDataFormat[]; dialogue: EngineDialogueFormat[] } {
  switch (engine) {
    case "godot": return { data: ["json", "godot"], dialogue: [] };
    case "unity": return { data: ["json", "unity"], dialogue: [] };
    case "unreal": return { data: ["json", "csv"], dialogue: [] };
    case "rpgmaker": return { data: ["json", "rpgmaker"], dialogue: [] };
    default: return { data: ["json"], dialogue: [] };
  }
}

// ── Shared pieces ───────────────────────────────────────────────────────────

// The engine form of a table: one object per record, keyed by column label (+ `_links`
// for linked String cells and `_icon` for the record's icon). Same as tables/*.json.
export function buildCollectionExport(collection: Collection, collections: Collection[]): Record<string, unknown>[] {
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

// Each condition's file slug (unique; shared by conditions/*.json and every other format).
export function conditionSlugs(project: Project): { ds: Dataset; slug: string }[] {
  const used = new Set<string>();
  return (project.datasets ?? []).map((ds) => {
    let slug = toSlug(ds.name) || ds.id;
    while (used.has(slug)) slug = `${slug}_2`;
    used.add(slug);
    return { ds, slug };
  });
}

const recordIdOf = (row: { id: string; values: Record<string, unknown> }) => String(row.values["id"] || row.id);
const idField = (c: Collection) => c.schema.find((f) => f.id === "id");

// "../" from a file at `fileParts` (relative to the format folder) back to that folder.
const upTo = (depth: number) => "../".repeat(depth);

// ── CSV ─────────────────────────────────────────────────────────────────────

export function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const csvLine = (cells: unknown[]) => cells.map(csvCell).join(",");

// A table as CSV: the ID column first (Unreal DataTables take the first column as the
// row name), then the other columns, then `_icon` / `_links` (JSON) when any record has them.
export function tableCsv(collection: Collection, collections: Collection[]): string {
  const records = buildCollectionExport(collection, collections);
  const idf = idField(collection);
  const labels = collection.schema.map((f) => f.label);
  const ordered = idf ? [idf.label, ...labels.filter((l) => l !== idf.label)] : labels;
  const extra = ["_icon", "_links"].filter((k) => records.some((r) => k in r));
  const head = [...ordered, ...extra];
  return [csvLine(head), ...records.map((r) => csvLine(head.map((k) => r[k])))].join("\r\n") + "\r\n";
}

// A condition as CSV: one row per entry, in order. The nested JSON tree is built from
// exactly these rows, so nothing is lost.
export function conditionCsv(project: Project, ds: Dataset): string {
  const { fields, rows } = datasetRows(project, ds);
  const hasLinks = rows.some((r) => r.result?.links?.length);
  const head = [...fields, "kind", "type", "value", "collection", "record", "field", ...(hasLinks ? ["links"] : [])];
  const body = rows.map((r) => {
    const res = r.result ?? {};
    return csvLine([
      ...r.keys,
      res.kind,
      res.kind === "text" ? "string" : res.type,
      res.value,
      res.collection ?? "",
      res.record ?? "",
      res.field ?? "",
      ...(hasLinks ? [res.links?.length ? res.links : ""] : []),
    ]);
  });
  return [csvLine(head), ...body].join("\r\n") + "\r\n";
}

// Godot imports every .csv as a translation by default; inside a Godot project each CSV
// gets a sidecar that tells Godot to keep the file as it is.
export const GODOT_KEEP_IMPORT = '[remap]\n\nimporter="keep"\n';

// ── Godot (.tres + GDScript) ────────────────────────────────────────────────

export function godotValue(v: unknown, indent = ""): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "0";
  if (typeof v === "string") {
    return '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t") + '"';
  }
  const inner = indent + "\t";
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return "[\n" + v.map((x) => inner + godotValue(x, inner)).join(",\n") + "\n" + indent + "]";
  }
  const entries = Object.entries(v as Record<string, unknown>);
  if (!entries.length) return "{}";
  return "{\n" + entries.map(([k, x]) => `${inner}${godotValue(k)}: ${godotValue(x, inner)}`).join(",\n") + "\n" + indent + "}";
}
const packed = (list: string[]) => `PackedStringArray(${list.map((s) => godotValue(s)).join(", ")})`;

export const GODOT_TABLE_SCRIPT = `class_name RpgstTable
extends Resource
## A table from RPG Story Toolkit. Written again on every save: edit the table in the app.
## MIT licence, (c) 2026 James Xu-Johnson: free to change and ship in any game, commercial or not.
##
## var characters: RpgstTable = load("res://…/godot/tables/characters.tres")
## var aria := characters.get_record("ARIA")   # { "ID": "ARIA", "Name": "Aria", … }

@export var table_name: String = ""
## Column labels, in order.
@export var fields: PackedStringArray = PackedStringArray()
## Record IDs, in the same order as records.
@export var ids: PackedStringArray = PackedStringArray()
## One Dictionary per record, keyed by column label (+ "_links", "_icon" when set).
@export var records: Array = []


func get_record(id: String) -> Dictionary:
	var i := ids.find(id)
	return records[i] if i >= 0 else {}


func has_record(id: String) -> bool:
	return ids.has(id)
`;

export const GODOT_CONDITION_SCRIPT = `class_name RpgstCondition
extends Resource
## A condition (Dialogue is one) from RPG Story Toolkit. Written again on every save.
## MIT licence, (c) 2026 James Xu-Johnson: free to change and ship in any game, commercial or not.
##
## var dialogue: RpgstCondition = load("res://…/godot/conditions/dialogue.tres")
## for line in dialogue.lookup(["ARIA", "1", "2"]):   # subject (record ID), then each field's value
## 	print(line.value)

@export var condition_name: String = ""
## Index field labels, top to bottom ("subject" first when entries have a speaker).
@export var fields: PackedStringArray = PackedStringArray()
## Nested by field value; each leaf is an Array of result Dictionaries.
@export var results: Dictionary = {}
## The same entries as a flat list: { "keys": [...], "result": {...} }.
@export var entries: Array = []


func lookup(keys: Array) -> Array:
	var node: Variant = results
	for k in keys:
		if typeof(node) != TYPE_DICTIONARY or not node.has(str(k)):
			return []
		node = node[str(k)]
	return node if typeof(node) == TYPE_ARRAY else []
`;

function godotResource(scriptRel: string, scriptClass: string, props: [string, string][]): string {
  return [
    `[gd_resource type="Resource" script_class="${scriptClass}" load_steps=2 format=3]`,
    "",
    `[ext_resource type="Script" path="${scriptRel}" id="1_rpgst"]`,
    "",
    "[resource]",
    'script = ExtResource("1_rpgst")',
    ...props.map(([k, v]) => `${k} = ${v}`),
    "",
  ].join("\n");
}

export function tableTres(collection: Collection, collections: Collection[], depth: number): string {
  const records = buildCollectionExport(collection, collections);
  return godotResource(upTo(depth) + "rpgst_table.gd", "RpgstTable", [
    ["table_name", godotValue(collection.name)],
    ["fields", packed(collection.schema.map((f) => f.label))],
    ["ids", packed(collection.rows.map(recordIdOf))],
    ["records", godotValue(records)],
  ]);
}

export function conditionTres(project: Project, ds: Dataset, nested: { fields: string[]; results: unknown }, depth: number): string {
  const { rows } = datasetRows(project, ds);
  return godotResource(upTo(depth) + "rpgst_condition.gd", "RpgstCondition", [
    ["condition_name", godotValue(ds.name)],
    ["fields", packed(nested.fields)],
    ["results", godotValue(nested.results)],
    ["entries", godotValue(rows.map((r) => ({ keys: r.keys, result: r.result })))],
  ]);
}

// ── Unity (ScriptableObject .asset + C#) ───────────────────────────────────

// Fixed GUIDs, so the .asset files find their scripts without Unity having seen them.
export const UNITY_TABLE_GUID = "5b6f0c3d2a1e4f7b8c9d0e1f2a3b4c5d";
export const UNITY_CONDITION_GUID = "7c8d9e0f1a2b4c3d9e8f7a6b5c4d3e2f";

export const UNITY_TABLE_SCRIPT = `// A table from RPG Story Toolkit. The .asset files are written again on every save:
// edit the table in the app. Usage:
//   public RpgstTable characters;            // drag unity/Tables/characters.asset here
//   var aria = characters.Find("ARIA");
//   string name = aria.Get("Name"); int hp = aria.GetInt("Health");
// MIT licence, (c) 2026 James Xu-Johnson: free to change and ship in any game, commercial or not.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace RpgStoryToolkit
{
    [Serializable]
    public class RpgstValue
    {
        public string key;
        public string type;   // "string", "number" or "bool"
        public string value;
    }

    [Serializable]
    public class RpgstRecord
    {
        public string id;
        public List<RpgstValue> values = new List<RpgstValue>();
        public string icon;        // path under assets/ (empty when none)
        public string linksJson;   // record links inside text cells, as JSON (empty when none)

        public string Get(string key)
        {
            foreach (var v in values) if (v.key == key) return v.value;
            return null;
        }
        public int GetInt(string key) { int.TryParse(Get(key), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var n); return n; }
        public float GetFloat(string key) { float.TryParse(Get(key), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var f); return f; }
        public bool GetBool(string key) { return Get(key) == "true"; }
    }

    [CreateAssetMenu(menuName = "RPG Story Toolkit/Table")]
    public class RpgstTable : ScriptableObject
    {
        public string tableName;
        public List<string> fields = new List<string>();
        public List<RpgstRecord> records = new List<RpgstRecord>();

        public RpgstRecord Find(string id)
        {
            foreach (var r in records) if (r.id == id) return r;
            return null;
        }
    }
}
`;

export const UNITY_CONDITION_SCRIPT = `// A condition (Dialogue is one) from RPG Story Toolkit. Written again on every save.
//   public RpgstCondition dialogue;
//   foreach (var e in dialogue.Find("ARIA", "1", "2")) Debug.Log(e.value);   // speaker record ID, then field values
// MIT licence, (c) 2026 James Xu-Johnson: free to change and ship in any game, commercial or not.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace RpgStoryToolkit
{
    [Serializable]
    public class RpgstEntry
    {
        public List<string> keys = new List<string>();   // subject (when set), then each field's value
        public string kind;        // "text", "value" or "column"
        public string type;        // "string", "number" or "bool"
        public string value;
        public string collection;  // column results: the table…
        public string record;      // …the record…
        public string field;       // …and the column it sets
        public string linksJson;   // record links inside text, as JSON (empty when none)
    }

    [CreateAssetMenu(menuName = "RPG Story Toolkit/Condition")]
    public class RpgstCondition : ScriptableObject
    {
        public string conditionName;
        public List<string> fields = new List<string>();
        public List<RpgstEntry> entries = new List<RpgstEntry>();

        public List<RpgstEntry> Find(params string[] keys)
        {
            var found = new List<RpgstEntry>();
            foreach (var e in entries)
            {
                if (e.keys.Count < keys.Length) continue;
                var ok = true;
                for (var i = 0; i < keys.Length; i++) if (e.keys[i] != keys[i]) { ok = false; break; }
                if (ok) found.Add(e);
            }
            return found;
        }
    }
}
`;

export function unityMeta(guid: string): string {
  return [
    "fileFormatVersion: 2",
    `guid: ${guid}`,
    "MonoImporter:",
    "  externalObjects: {}",
    "  serializedVersion: 2",
    "  defaultReferences: []",
    "  executionOrder: 0",
    "  icon: {instanceID: 0}",
    "  userData: ",
    "  assetBundleName: ",
    "  assetBundleVariant: ",
    "",
  ].join("\n");
}

// A JSON string is a valid YAML double-quoted scalar.
const y = (s: unknown) => JSON.stringify(s === null || s === undefined ? "" : typeof s === "string" ? s : String(s));
const valueType = (v: unknown) => (typeof v === "number" ? "number" : typeof v === "boolean" ? "bool" : "string");

function unityAsset(guid: string, name: string, body: string[]): string {
  return [
    "%YAML 1.1",
    "%TAG !u! tag:unity3d.com,2011:",
    "--- !u!114 &11400000",
    "MonoBehaviour:",
    "  m_ObjectHideFlags: 0",
    "  m_CorrespondingSourceObject: {fileID: 0}",
    "  m_PrefabInstance: {fileID: 0}",
    "  m_PrefabAsset: {fileID: 0}",
    "  m_GameObject: {fileID: 0}",
    "  m_Enabled: 1",
    "  m_EditorHideFlags: 0",
    `  m_Script: {fileID: 11500000, guid: ${guid}, type: 3}`,
    `  m_Name: ${y(name)}`,
    "  m_EditorClassIdentifier: ",
    ...body,
    "",
  ].join("\n");
}
const yList = (key: string, items: string[], ind = "  ") =>
  items.length ? [`${ind}${key}:`, ...items.map((s) => `${ind}- ${y(s)}`)] : [`${ind}${key}: []`];

export function tableAsset(collection: Collection, collections: Collection[]): string {
  const records = buildCollectionExport(collection, collections);
  const body: string[] = [`  tableName: ${y(collection.name)}`, ...yList("fields", collection.schema.map((f) => f.label))];
  if (!records.length) body.push("  records: []");
  else {
    body.push("  records:");
    records.forEach((r, i) => {
      body.push(`  - id: ${y(recordIdOf(collection.rows[i]))}`);
      const vals = collection.schema.map((f) => [f.label, r[f.label]] as const);
      if (!vals.length) body.push("    values: []");
      else {
        body.push("    values:");
        for (const [k, v] of vals) body.push(`    - key: ${y(k)}`, `      type: ${valueType(v)}`, `      value: ${y(v)}`);
      }
      body.push(`    icon: ${y(r._icon ?? "")}`, `    linksJson: ${y(r._links ? JSON.stringify(r._links) : "")}`);
    });
  }
  return unityAsset(UNITY_TABLE_GUID, collection.name, body);
}

export function conditionAsset(project: Project, ds: Dataset): string {
  const { fields, rows } = datasetRows(project, ds);
  const body: string[] = [`  conditionName: ${y(ds.name)}`, ...yList("fields", fields)];
  if (!rows.length) body.push("  entries: []");
  else {
    body.push("  entries:");
    for (const r of rows) {
      const res = r.result ?? {};
      const [first, ...rest] = yList("keys", r.keys, "    ");
      body.push("  - " + first.trimStart(), ...rest);
      body.push(
        `    kind: ${y(res.kind)}`,
        `    type: ${y(res.kind === "text" ? "string" : res.type)}`,
        `    value: ${y(res.value)}`,
        `    collection: ${y(res.collection ?? "")}`,
        `    record: ${y(res.record ?? "")}`,
        `    field: ${y(res.field ?? "")}`,
        `    linksJson: ${y(res.links?.length ? JSON.stringify(res.links) : "")}`,
      );
    }
  }
  return unityAsset(UNITY_CONDITION_GUID, ds.name, body);
}

// ── RPG Maker MZ (data files + plugin) ─────────────────────────────────────

// A table the way RPG Maker's own database files look: [null, {id: 1, name, note, …}],
// with every column kept under its label, so `$rpgst.Characters.ARIA.Health` works.
export function tableRpgMaker(collection: Collection, collections: Collection[]): unknown[] {
  const records = buildCollectionExport(collection, collections);
  return [
    null,
    ...records.map((r, i) => {
      const id = recordIdOf(collection.rows[i]);
      return {
        id: i + 1,
        key: id,
        name: String(collection.rows[i].values["name"] ?? id),
        note: `<rpgst:${id}>`,
        ...r,
      };
    }),
  ];
}

// The plugin's help in the Plugin Manager. RPG Maker shows the "/*:<code>" block that
// matches the editor's language (ja, zh, es, pt, de here; the app's other languages
// aren't RPG Maker editor languages) and the plain "/*:" block otherwise.
const RM_PLUGIN_HELP: { code: string; desc: string; text: string; folderDesc: string; help: string[] }[] = [
  {
    code: "",
    desc: "Loads your RPG Story Toolkit tables and conditions into $rpgst.",
    text: "Data folder",
    folderDesc: "The rpgmaker folder RPG Story Toolkit writes, relative to your game folder.",
    help: [
      "Copy this file into js/plugins and turn it on in the Plugin Manager.",
      "The data loads with the database, before the title screen.",
      "",
      "  $rpgst.Characters.ARIA.Name     a record by its ID",
      "  $rpgst.tables.Characters[1]     the same records by number, like $dataItems",
      "  $rpgst.conditions.Dialogue      a condition: { fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   lines at those keys: speaker ID, then your fields',
      "",
      "The files are written again every time you save in RPG Story Toolkit.",
    ],
  },
  {
    code: "ja",
    desc: "RPG Story Toolkit のテーブルと条件を $rpgst に読み込みます。",
    text: "データフォルダ",
    folderDesc: "RPG Story Toolkit が書き出す rpgmaker フォルダ（ゲームフォルダからの相対パス）。",
    help: [
      "このファイルを js/plugins にコピーし、プラグイン管理でオンにしてください。",
      "データはデータベースと一緒に、タイトル画面の前に読み込まれます。",
      "",
      "  $rpgst.Characters.ARIA.Name     ID でレコードを取得",
      "  $rpgst.tables.Characters[1]     同じレコードを番号で取得（$dataItems と同じ形）",
      "  $rpgst.conditions.Dialogue      条件: { fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   そのキーのセリフ: 話者の ID、続けて各フィールドの値',
      "",
      "RPG Story Toolkit で保存するたびに、ファイルは書き直されます。",
    ],
  },
  {
    code: "zh",
    desc: "将 RPG Story Toolkit 的数据表和条件载入 $rpgst。",
    text: "数据文件夹",
    folderDesc: "RPG Story Toolkit 写出的 rpgmaker 文件夹，相对于游戏文件夹。",
    help: [
      "把本文件复制到 js/plugins，并在插件管理器中启用。",
      "数据会随数据库一起在标题画面之前载入。",
      "",
      "  $rpgst.Characters.ARIA.Name     按 ID 取一条记录",
      "  $rpgst.tables.Characters[1]     按编号取同样的记录，与 $dataItems 相同",
      "  $rpgst.conditions.Dialogue      一个条件：{ fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   这些键下的台词：先是说话者 ID，再是各字段的值',
      "",
      "每次在 RPG Story Toolkit 中保存，这些文件都会重新写出。",
    ],
  },
  {
    code: "es",
    desc: "Carga en $rpgst las tablas y condiciones de RPG Story Toolkit.",
    text: "Carpeta de datos",
    folderDesc: "La carpeta rpgmaker que escribe RPG Story Toolkit, relativa a la carpeta del juego.",
    help: [
      "Copia este archivo en js/plugins y actívalo en el Administrador de plugins.",
      "Los datos se cargan con la base de datos, antes de la pantalla de título.",
      "",
      "  $rpgst.Characters.ARIA.Name     un registro por su ID",
      "  $rpgst.tables.Characters[1]     los mismos registros por número, como $dataItems",
      "  $rpgst.conditions.Dialogue      una condición: { fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   líneas en esas claves: ID de quien habla y luego tus campos',
      "",
      "Los archivos se vuelven a escribir cada vez que guardas en RPG Story Toolkit.",
    ],
  },
  {
    code: "pt",
    desc: "Carrega em $rpgst as tabelas e condições do RPG Story Toolkit.",
    text: "Pasta de dados",
    folderDesc: "A pasta rpgmaker que o RPG Story Toolkit grava, relativa à pasta do jogo.",
    help: [
      "Copie este arquivo para js/plugins e ative-o no Gerenciador de Plugins.",
      "Os dados carregam junto com o banco de dados, antes da tela de título.",
      "",
      "  $rpgst.Characters.ARIA.Name     um registro pelo ID",
      "  $rpgst.tables.Characters[1]     os mesmos registros por número, como $dataItems",
      "  $rpgst.conditions.Dialogue      uma condição: { fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   falas nessas chaves: ID de quem fala e depois seus campos',
      "",
      "Os arquivos são gravados de novo sempre que você salva no RPG Story Toolkit.",
    ],
  },
  {
    code: "de",
    desc: "Lädt die Tabellen und Bedingungen aus RPG Story Toolkit in $rpgst.",
    text: "Datenordner",
    folderDesc: "Der rpgmaker-Ordner, den RPG Story Toolkit schreibt, relativ zum Spielordner.",
    help: [
      "Kopiere diese Datei nach js/plugins und schalte sie im Plugin-Manager ein.",
      "Die Daten laden mit der Datenbank, vor dem Titelbildschirm.",
      "",
      "  $rpgst.Characters.ARIA.Name     ein Eintrag über seine ID",
      "  $rpgst.tables.Characters[1]     dieselben Einträge per Nummer, wie $dataItems",
      "  $rpgst.conditions.Dialogue      eine Bedingung: { fields, results }",
      '  $rpgst.lookup("Dialogue", "ARIA", 1, 2)   Zeilen unter diesen Schlüsseln: ID der sprechenden Figur, dann deine Felder',
      "",
      "Die Dateien werden bei jedem Speichern in RPG Story Toolkit neu geschrieben.",
    ],
  },
];

function rpgMakerPluginHelp(folder: string): string {
  return RM_PLUGIN_HELP.map((h) => [
    `/*:${h.code}`,
    " * @target MZ",
    ` * @plugindesc ${h.desc}`,
    " * @author RPG Story Toolkit",
    " * @url https://rpgstorytoolkit.com",
    " *",
    " * @param folder",
    ` * @text ${h.text}`,
    ` * @desc ${h.folderDesc}`,
    ` * @default ${folder}`,
    " *",
    " * @help",
    ...h.help.map((l) => (l ? ` * ${l}` : " *")),
    " */",
  ].join("\n")).join("\n");
}

export function rpgMakerPlugin(folder: string): string {
  return `//=============================================================================
// RPGST_Data.js
// Loads tables and conditions written by RPG Story Toolkit.
// MIT licence, (c) 2026 James Xu-Johnson: free to change and ship in any game, commercial or not.
//=============================================================================
${rpgMakerPluginHelp(folder)}
(() => {
  "use strict";
  const params = PluginManager.parameters("RPGST_Data");
  const folder = String(params.folder || ${JSON.stringify(folder)}).replace(/\\/+$/, "");
  const base = "data/../" + folder + "/";
  const rpgst = { tables: {}, conditions: {}, ready: false };
  rpgst.lookup = (name, ...keys) => {
    let node = rpgst.conditions[name] && rpgst.conditions[name].results;
    for (const k of keys) node = node && node[String(k)];
    return Array.isArray(node) ? node : [];
  };
  window.$rpgst = rpgst;

  // MZ shows load errors on screen; MV has no DataManager._errors, so it logs instead.
  const fail = (src) => DataManager._errors ? DataManager._errors.push({ name: "$rpgst", src, url: base + src }) : console.error("RPGST_Data: could not load " + base + src);
  const load = (src, done) => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", base + src);
    xhr.overrideMimeType("application/json");
    xhr.onload = () => (xhr.status < 400 ? done(JSON.parse(xhr.responseText)) : fail(src));
    xhr.onerror = () => fail(src);
    xhr.send();
  };

  const _loadDatabase = DataManager.loadDatabase;
  DataManager.loadDatabase = function () {
    _loadDatabase.call(this);
    rpgst.ready = false;
    load("index.json", (index) => {
      let left = index.tables.length + index.conditions.length;
      const one = () => { if (--left <= 0) rpgst.ready = true; };
      if (!left) rpgst.ready = true;
      for (const t of index.tables) {
        load(t.file, (rows) => {
          rpgst.tables[t.name] = rows;
          const byId = {};
          for (const r of rows) if (r) byId[r.key] = r;
          if (!(t.name in rpgst)) rpgst[t.name] = byId;
          one();
        });
      }
      for (const c of index.conditions) {
        load(c.file, (data) => { rpgst.conditions[c.name] = data; one(); });
      }
    });
  };

  const _isDatabaseLoaded = DataManager.isDatabaseLoaded;
  DataManager.isDatabaseLoaded = function () {
    return _isDatabaseLoaded.call(this) && rpgst.ready;
  };
})();
`;
}

// ── Ink / Yarn Spinner ─────────────────────────────────────────────────────

// Entries grouped into scenes: one per distinct set of field values (the subject is the
// speaker of each line, not part of the scene), in order of first appearance.
interface Scene { values: string[]; rows: DatasetRow[] }
function scenes(rows: DatasetRow[], hasSubject: boolean): Scene[] {
  const out = new Map<string, Scene>();
  for (const r of rows) {
    const values = hasSubject ? r.keys.slice(1) : r.keys;
    const k = JSON.stringify(values);
    if (!out.has(k)) out.set(k, { values, rows: [] });
    out.get(k)!.rows.push(r);
  }
  return [...out.values()];
}

// ASCII identifier for a knot / node title, unique within the file.
function identMaker() {
  const used = new Set<string>();
  return (raw: string, fallback: string) => {
    let id = raw.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
    if (!id) id = fallback;
    if (/^[0-9]/.test(id)) id = "n_" + id;
    let n = id, i = 2;
    while (used.has(n.toLowerCase())) n = `${id}_${i++}`;
    used.add(n.toLowerCase());
    return n;
  };
}
// "Stage_1_Interaction_2"; parts with no Latin letters or digits drop out (a scene
// keyed by Arabic labels becomes "scene_1_2").
const asciiPart = (s: string) =>
  String(s ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
const sceneName = (labels: string[], values: string[]) => {
  if (!values.length) return "start";
  const name = values.flatMap((v, i) => [asciiPart(labels[i] ?? ""), asciiPart(v)]).filter(Boolean).join("_");
  return /^[A-Za-z]/.test(name) ? name : "scene_" + name;
};

const inkEscape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/[{}|#[\]]/g, (c) => "\\" + c)
    .replace(/\/(?=[/*])|(?<=\/)[/*]/g, (c) => "\\" + c)
    .replace(/-(?=>)/g, "\\-")
    .replace(/<(?=[>-])/g, "\\<")
    .replace(/^(\s*)([*+\-=~(])/, "$1\\$2");
const tagSafe = (s: string) => String(s).replace(/[#\n\r\]\[]/g, " ").trim();
// An ink tag runs to the end of the line and, since ink 1.1, can hold {logic}: escape
// braces, pipes, backslashes and comment starts so a name like "{x}" stays text.
const inkTag = (s: string) => inkEscape(tagSafe(s)).replace(/^\\(?=[*+\-=~(])/, "");

export function conditionInk(project: Project, ds: Dataset): string {
  const { fields, rows } = datasetRows(project, ds);
  const hasSubject = fields[0] === "subject" && rows.some((r) => r.subject);
  const labels = hasSubject ? fields.slice(1) : fields;
  const ident = identMaker();
  const out: string[] = [
    `// ${ds.name}: written by RPG Story Toolkit on every save. Edit the condition in the app.`,
    `// One knot per scene (${labels.length ? labels.join(", ") : "no fields"}). The speaker is the #speaker tag (record ID).`,
    "// Value results are lines tagged #kind:value, column results #kind:column with the table, record and field.",
    "-> DONE",
  ];
  for (const sc of scenes(rows, hasSubject)) {
    out.push("", `=== ${ident(sceneName(labels, sc.values), "start")} ===`);
    if (labels.length) out.push(`// ${labels.map((l, i) => `${l} = ${sc.values[i] ?? ""}`).join(", ")}`);
    for (const r of sc.rows) {
      const res = r.result ?? {};
      const tags: string[] = [];
      if (r.subject) tags.push(`speaker:${inkTag(r.subject.record)}`);
      if (res.kind === "value") tags.push("kind:value", `type:${res.type}`);
      if (res.kind === "column") tags.push("kind:column", `table:${inkTag(res.collection)}`, `record:${inkTag(res.record)}`, `field:${inkTag(res.field)}`, `type:${res.type}`);
      const tagStr = tags.map((t) => ` #${t}`).join("");
      const lines = String(res.value ?? "").split(/\r?\n/);
      for (const line of lines) if (line.trim()) out.push(inkEscape(line) + tagStr);
    }
    out.push("-> DONE");
  }
  return out.join("\n") + "\n";
}

const yarnEscape = (s: string) => s.replace(/[\\{}[\]<>#/]/g, (c) => "\\" + c);
// A command argument. Yarn Spinner reads {braces} inside a command as an expression and
// ">" as the end of it, even inside quotes (backslash escapes aren't allowed there), so
// those characters go in as string-literal expressions: {"{"}. Checked with YarnSpinner 3.3.
const yarnArg = (v: unknown) => {
  const s = String(v ?? "").replace(/[\r\n]+/g, " ");
  if (/^[A-Za-z0-9_.\-]+$/.test(s)) return s;
  const body = s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[{}>]/g, (c) => `{"${c}"}`);
  return `"${body}"`;
};

export function conditionYarn(project: Project, ds: Dataset): string {
  const { fields, rows } = datasetRows(project, ds);
  const hasSubject = fields[0] === "subject" && rows.some((r) => r.subject);
  const labels = hasSubject ? fields.slice(1) : fields;
  const ident = identMaker();
  const headerKey = identMaker();
  const keys = labels.map((l, i) => headerKey(l.toLowerCase(), `field_${i + 1}`));
  const out: string[] = [
    `// ${ds.name}: written by RPG Story Toolkit on every save. Edit the condition in the app.`,
    "// One node per scene; the field values are node headers. Lines are Speaker: text #speaker:RECORD_ID.",
    "// Value results are <<rpgst_value type value>>, column results <<rpgst_set table record field value>>.",
  ];
  for (const sc of scenes(rows, hasSubject)) {
    out.push(`title: ${ident(sceneName(labels, sc.values), "Start")}`);
    labels.forEach((_, i) => out.push(`${keys[i]}: ${String(sc.values[i] ?? "").replace(/[\r\n]+/g, " ")}`));
    out.push("---");
    for (const r of sc.rows) {
      const res = r.result ?? {};
      if (res.kind === "value") { out.push(`<<rpgst_value ${res.type} ${yarnArg(res.value)}>>`); continue; }
      if (res.kind === "column") { out.push(`<<rpgst_set ${yarnArg(res.collection)} ${yarnArg(res.record)} ${yarnArg(res.field)} ${yarnArg(res.value)}>>`); continue; }
      const who = r.subject ? r.subject.name.replace(/[:\r\n]/g, " ").trim() : "";
      const tag = r.subject ? ` #speaker:${tagSafe(r.subject.record).replace(/\s+/g, "_")}` : "";
      for (const line of String(res.value ?? "").split(/\r?\n/)) {
        if (!line.trim()) continue;
        out.push(`${who ? yarnEscape(who) + ": " : ""}${yarnEscape(line)}${tag}`);
      }
    }
    out.push("===", "");
  }
  return out.join("\n");
}

// ── All extra files ─────────────────────────────────────────────────────────

export interface EngineFile { path: string; content: string }

export interface EngineFileOptions {
  // The vault sits inside a Godot project: CSVs get a "keep" .import sidecar.
  inGodot?: boolean;
  // RPG Maker: the rpgmaker folder's path from the game folder (plugin default).
  rpgMakerFolder?: string;
}

// The files of every enabled format other than JSON / Markdown, as vault-relative paths.
export function buildEngineFiles(project: Project, opts: EngineFileOptions = {}): EngineFile[] {
  const f = resolveFormats(project.engineFormats);
  const files: EngineFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });
  const tables = project.collections.map((c) => ({ c, parts: colVaultSegments(c.folderPath, c.name) }));
  const conds = conditionSlugs(project);
  const nested = (ds: Dataset) => buildDatasetFile(project, ds);

  if (f.data.includes("csv")) {
    for (const { c, parts } of tables) {
      const p = `csv/tables/${parts.join("/")}.csv`;
      add(p, tableCsv(c, project.collections));
      if (opts.inGodot) add(p + ".import", GODOT_KEEP_IMPORT);
    }
    for (const { ds, slug } of conds) {
      const p = `csv/conditions/${slug}.csv`;
      add(p, conditionCsv(project, ds));
      if (opts.inGodot) add(p + ".import", GODOT_KEEP_IMPORT);
    }
  }
  if (f.data.includes("godot")) {
    add("godot/rpgst_table.gd", GODOT_TABLE_SCRIPT);
    add("godot/rpgst_condition.gd", GODOT_CONDITION_SCRIPT);
    for (const { c, parts } of tables) add(`godot/tables/${parts.join("/")}.tres`, tableTres(c, project.collections, parts.length));
    for (const { ds, slug } of conds) add(`godot/conditions/${slug}.tres`, conditionTres(project, ds, nested(ds), 1));
  }
  if (f.data.includes("unity")) {
    add("unity/RpgstTable.cs", UNITY_TABLE_SCRIPT);
    add("unity/RpgstTable.cs.meta", unityMeta(UNITY_TABLE_GUID));
    add("unity/RpgstCondition.cs", UNITY_CONDITION_SCRIPT);
    add("unity/RpgstCondition.cs.meta", unityMeta(UNITY_CONDITION_GUID));
    for (const { c, parts } of tables) add(`unity/Tables/${parts.join("/")}.asset`, tableAsset(c, project.collections));
    for (const { ds, slug } of conds) add(`unity/Conditions/${slug}.asset`, conditionAsset(project, ds));
  }
  if (f.data.includes("rpgmaker")) {
    const index = { tables: [] as { name: string; file: string }[], conditions: [] as { name: string; file: string }[] };
    const names = new Set<string>();
    const uniq = (n: string, alt: string) => { let k = names.has(n) ? alt : n; while (names.has(k)) k += "_2"; names.add(k); return k; };
    for (const { c, parts } of tables) {
      const file = `tables/${parts.join("/")}.json`;
      index.tables.push({ name: uniq(c.name, parts.join("_")), file });
      add(`rpgmaker/${file}`, JSON.stringify(tableRpgMaker(c, project.collections)));
    }
    names.clear();
    for (const { ds, slug } of conds) {
      const file = `conditions/${slug}.json`;
      index.conditions.push({ name: uniq(ds.name, slug), file });
      add(`rpgmaker/${file}`, JSON.stringify(nested(ds)));
    }
    add("rpgmaker/index.json", JSON.stringify(index, null, 2));
    add("rpgmaker/RPGST_Data.js", rpgMakerPlugin(opts.rpgMakerFolder || "rpgst/rpgmaker"));
  }
  if (f.dialogue.includes("ink")) for (const { ds, slug } of conds) add(`ink/${slug}.ink`, conditionInk(project, ds));
  if (f.dialogue.includes("yarn")) for (const { ds, slug } of conds) add(`yarn/${slug}.yarn`, conditionYarn(project, ds));
  return files;
}
