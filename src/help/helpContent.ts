// Help center content: which articles exist, what each one opens in the app, and
// the code samples (shared by every language, since code stays code). The words
// live in ./text/<lang>.ts, one file per app language; a missing article or
// language falls back to English. Pure data, no React (Vitest help-content.test.ts).

export type HelpGroup = "features" | "engines";

/** Something an article's button does in the app (App.tsx runs it). */
export type HelpAction =
  | "quickOpen" | "conditions" | "assets" | "timeline" | "worldmap" | "wiki"
  | "sync" | "ai" | "engineFiles" | "guide" | "importFiles";

export type HelpArticleMeta = {
  id: string;
  group: HelpGroup;
  /** Feature articles: a UiIcon name or a local icon. Engine articles: a badge. */
  icon?: string;
  badge?: { text: string; color: string };
  action?: HelpAction;
  /** Engine-files formats the article is about (the Engine files dialog links here). */
  formats?: string[];
};

/** Inline text supports **bold** and `code`. */
export type HelpBlock =
  | { p: string }
  | { h: string }
  | { steps: string[] }
  | { list: string[] }
  | { tip: string }
  | { code: HelpCodeId };

export type HelpArticleText = {
  title: string;
  summary: string;
  /** Extra words that should find this article in search (other names people use). */
  keywords?: string;
  blocks: HelpBlock[];
};

export type HelpLangText = {
  ui: Record<string, string>;
  articles: Record<string, HelpArticleText>;
};

export const HELP_ARTICLES: HelpArticleMeta[] = [
  { id: "documents", group: "features", icon: "doc", action: "quickOpen" },
  { id: "linking", group: "features", icon: "link" },
  { id: "tables", group: "features", icon: "table", action: "quickOpen" },
  { id: "conditions", group: "features", icon: "conditions", action: "conditions" },
  { id: "import", group: "features", icon: "download", action: "importFiles" },
  { id: "assets", group: "features", icon: "image", action: "assets" },
  { id: "timeline", group: "features", icon: "timeline", action: "timeline" },
  { id: "worldmap", group: "features", icon: "map", action: "worldmap" },
  { id: "wiki", group: "features", icon: "globe", action: "wiki" },
  { id: "sync", group: "features", icon: "cloud", action: "sync" },
  { id: "ai", group: "features", icon: "sparkle", action: "ai" },
  { id: "shortcuts", group: "features", icon: "keyboard" },

  { id: "engine-overview", group: "engines", icon: "engine", action: "engineFiles" },
  { id: "godot", group: "engines", badge: { text: "G", color: "#478cbf" }, action: "engineFiles", formats: ["godot"] },
  { id: "unity", group: "engines", badge: { text: "U", color: "#2b2b2b" }, action: "engineFiles", formats: ["unity"] },
  { id: "unreal", group: "engines", badge: { text: "UE", color: "#1b1f3a" }, action: "engineFiles", formats: ["csv"] },
  { id: "gamemaker", group: "engines", badge: { text: "GM", color: "#0b8a3e" }, action: "engineFiles" },
  { id: "rpgmaker", group: "engines", badge: { text: "RM", color: "#c2410c" }, action: "engineFiles", formats: ["rpgmaker"] },
  { id: "ink", group: "engines", badge: { text: "ink", color: "#7c3aed" }, action: "engineFiles", formats: ["ink"] },
  { id: "yarn", group: "engines", badge: { text: "Y", color: "#0e7490" }, action: "engineFiles", formats: ["yarn"] },
  { id: "json", group: "engines", badge: { text: "{ }", color: "#6b7280" }, action: "engineFiles", formats: ["json"] },
];

/** The article the Engine files dialog's "Setup guide" link opens for a format. */
export const helpArticleForFormat = (format: string): string =>
  HELP_ARTICLES.find((a) => a.formats?.includes(format))?.id ?? "engine-overview";

/** The article for an engine picked in the Engine files dialog / welcome. */
export const helpArticleForEngine = (engine: string | undefined): string =>
  engine && HELP_ARTICLES.some((a) => a.id === engine) ? engine : "engine-overview";

export type HelpCodeId = keyof typeof HELP_CODE;

// Code samples. Comments stay English on purpose (they're code). Paths assume the
// project folder is called "story" and sits inside the game project.
export const HELP_CODE = {
  godotTable: {
    lang: "GDScript",
    code: `var characters: RpgstTable = load("res://story/godot/tables/characters.tres")
var aria := characters.get_record("ARIA")   # { "ID": "ARIA", "Name": "Aria", … }
print(aria["Name"], " – ", aria["Role"])`,
  },
  godotCondition: {
    lang: "GDScript",
    code: `var dialogue: RpgstCondition = load("res://story/godot/conditions/dialogue.tres")
# Keys: the speaker's record ID, then each field's value (Stage, Interaction…)
for line in dialogue.lookup(["ARIA", "1", "1"]):
	print(line["value"])`,
  },
  godotJson: {
    lang: "GDScript",
    code: `var text := FileAccess.get_file_as_string("res://story/tables/characters.json")
var characters: Array = JSON.parse_string(text)`,
  },
  unity: {
    lang: "C#",
    code: `using RpgStoryToolkit;
using UnityEngine;

public class Npc : MonoBehaviour
{
    public RpgstTable characters;    // drag Story/unity/Tables/characters.asset here
    public RpgstCondition dialogue;  // drag Story/unity/Conditions/dialogue.asset here

    void Start()
    {
        var aria = characters.Find("ARIA");
        Debug.Log(aria.Get("Name") + " – " + aria.Get("Role"));

        // Keys: the speaker's record ID, then each field's value
        foreach (var line in dialogue.Find("ARIA", "1", "1"))
            Debug.Log(line.value);
    }
}`,
  },
  unrealBlueprint: {
    lang: "Blueprint",
    code: `Get Data Table Row
  Data Table: DT_Characters
  Row Name:   ARIA
  → Out Row (S_Character): Name, Role, Description`,
  },
  unrealCpp: {
    lang: "C++",
    code: `// FCharacterRow : FTableRowBase, with the same fields as the CSV columns
if (const FCharacterRow* Aria = CharactersTable->FindRow<FCharacterRow>(TEXT("ARIA"), TEXT("Npc")))
{
    UE_LOG(LogTemp, Log, TEXT("%s"), *Aria->Name);
}`,
  },
  gamemaker: {
    lang: "GML",
    code: `function rpgst_load(_path) {
    var _buf = buffer_load(_path);
    var _text = buffer_read(_buf, buffer_text);
    buffer_delete(_buf);
    return json_parse(_text);
}

// A table: an array of records, keyed by column name
var _characters = rpgst_load("story/tables/characters.json");
for (var i = 0; i < array_length(_characters); i++) {
    var _c = _characters[i];
    if (_c.ID == "ARIA") show_debug_message(_c.Name);
}

// A condition: results nested by speaker ID, then each field's value
var _dialogue = rpgst_load("story/conditions/dialogue.json");
var _lines = _dialogue.results[$ "ARIA"][$ "1"][$ "1"];
show_debug_message(_lines[0].value);`,
  },
  rpgmakerScript: {
    lang: "JavaScript",
    code: `$rpgst.Characters.ARIA.Name            // a record by its ID
$rpgst.Items.POTION.Price               // any column, by its name
$rpgst.lookup("Dialogue", "ARIA", 1, 1) // a condition's results at those keys`,
  },
  rpgmakerNote: {
    lang: "JavaScript",
    code: `// Extra columns become note tags: <Rarity:Rare>
$dataItems[3].meta.Rarity   // "Rare"`,
  },
  inkRuntime: {
    lang: "C#",
    code: `var story = new Ink.Runtime.Story(dialogueJson.text);
story.ChoosePathString("Stage_1_Interaction_1");   // one knot per scene
while (story.canContinue)
{
    string line = story.Continue();
    // story.currentTags holds "speaker:ARIA"
}`,
  },
  inkFile: {
    lang: "ink",
    code: `=== Stage_1_Interaction_1 ===
// Stage = 1, Interaction = 1
You made it through the pass. #speaker:ARIA
-> DONE`,
  },
  yarnFile: {
    lang: "Yarn",
    code: `title: Stage_1_Interaction_1
---
Aria: You made it through the pass. #speaker:ARIA
<<rpgst_set Characters ARIA Mood happy>>
===`,
  },
  yarnUnity: {
    lang: "C#",
    code: `dialogueRunner.AddCommandHandler<string, string, string, string>(
    "rpgst_set", (table, record, field, value) =>
    {
        // update your game state here
    });
dialogueRunner.StartDialogue("Stage_1_Interaction_1");`,
  },
  jsonTable: {
    lang: "JSON",
    code: `// tables/characters.json
[
  { "ID": "ARIA", "Name": "Aria", "Role": "Ranger", "Description": "…",
    "_icon": "assets/characters/ARIA/portrait.png" }
]`,
  },
  jsonCondition: {
    lang: "JSON",
    code: `// conditions/dialogue.json
{
  "fields": ["subject", "Stage", "Interaction"],
  "results": {
    "ARIA": { "1": { "1": [ { "kind": "text", "value": "You made it through the pass." } ] } }
  }
}`,
  },
} satisfies Record<string, { lang: string; code: string }>;

// ── Search ──────────────────────────────────────────────────────────────────

const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Every word of an article as one searchable string (title first, so it ranks). */
export function articleHaystack(a: HelpArticleText): string {
  const parts: string[] = [a.title, a.summary, a.keywords ?? ""];
  for (const b of a.blocks) {
    if ("p" in b) parts.push(b.p);
    else if ("h" in b) parts.push(b.h);
    else if ("tip" in b) parts.push(b.tip);
    else if ("steps" in b) parts.push(...b.steps);
    else if ("list" in b) parts.push(...b.list);
    else if ("code" in b) parts.push(HELP_CODE[b.code].code);
  }
  return fold(parts.join(" \n "));
}

/**
 * The articles matching every word of the query, best first: title matches, then
 * summary / keyword matches, then body matches; ties keep the article order.
 */
export function searchHelp(texts: Record<string, HelpArticleText>, query: string): string[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return HELP_ARTICLES.map((a) => a.id);
  const scored: { id: string; score: number; i: number }[] = [];
  HELP_ARTICLES.forEach((meta, i) => {
    const a = texts[meta.id];
    if (!a) return;
    const hay = articleHaystack(a);
    if (!words.every((w) => hay.includes(w))) return;
    const title = fold(a.title);
    const head = fold(a.summary + " " + (a.keywords ?? ""));
    let score = 0;
    for (const w of words) score += title.includes(w) ? 3 : head.includes(w) ? 2 : 1;
    scored.push({ id: meta.id, score, i });
  });
  return scored.sort((x, y) => y.score - x.score || x.i - y.i).map((s) => s.id);
}

/** Splits inline text into plain / **bold** / `code` pieces. */
export function inlinePieces(s: string): { kind: "text" | "bold" | "code"; text: string }[] {
  const out: { kind: "text" | "bold" | "code"; text: string }[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ kind: "text", text: s.slice(last, m.index) });
    out.push(m[1] != null ? { kind: "bold", text: m[1] } : { kind: "code", text: m[2] });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ kind: "text", text: s.slice(last) });
  return out;
}
