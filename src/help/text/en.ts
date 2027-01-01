import type { HelpArticleText } from "../helpContent";

// English help articles (the source; other languages translate these).
const en: Record<string, HelpArticleText> = {
  documents: {
    title: "Documents",
    summary: "Write your story, lore, quests and design notes, and keep them in folders.",
    keywords: "write story lore chapter folder heading bold list redact spoiler markdown",
    blocks: [
      { p: "Documents are where the words of your game live: chapters, quest outlines, character backstories, design notes. Each one is saved as a Markdown file in `documents/`, so your engine or your team can read it too." },
      { h: "Make and organise" },
      { steps: [
        "Click **+** on the **Documents** head in the sidebar to add one.",
        "Drag documents into folders, or right-click → **Move to folder…**. Folders can nest.",
        "Double-click a name (or press **F2**) to rename it.",
      ] },
      { h: "Write" },
      { list: [
        "The toolbar has bold, italic, headings, bullet and numbered lists and a divider. Type `- ` or `1. ` to start a list.",
        "Type `/` to link a word to a record (see **Link text to records**).",
        "**Redact** hides a passage from your public wiki; **Spoiler** blurs it until a reader clicks. Your own files keep the real text.",
      ] },
      { tip: "Press **Ctrl/⌘+K** and type to find anything: documents, tables, records and conditions by name, and any words inside your documents, record text and dialogue lines. Opening a result takes you to that exact spot." },
    ],
  },
  linking: {
    title: "Link text to records",
    summary: "Turn a name in your writing into a live link to a character, place or item.",
    keywords: "link chip mention slash record picker entity reference",
    blocks: [
      { p: "Links tie your writing to your data. When a document says “Aria”, it can point at the ARIA record, so renaming her updates every mention, and your engine files carry the link." },
      { steps: [
        "Type `/` in a document, a record's description, a condition line or a text cell.",
        "Start typing a name. Use **Tab** to switch tables, then **Enter** to link.",
        "No match? Pick **Create “…”** to make the record on the spot.",
      ] },
      { p: "You can also select text and press **Ctrl/⌘+L** (or the link button) to link what's already written." },
      { p: "Click a link chip to preview the record, open it, open it beside, change it or unlink it. **Alt+click** opens it in a second pane." },
      { tip: "In the engine files a link is saved as the text, where it sits, and the record's ID, so your game can highlight names or open a codex entry." },
    ],
  },
  tables: {
    title: "Tables and records",
    summary: "Keep structured game data (characters, items, enemies, quests) as tables of records.",
    keywords: "database table record row column field id stats items enemies spreadsheet paste import google sheets excel csv",
    blocks: [
      { p: "The **Database** holds your game data. A table (Characters, Items, Enemies…) has columns you define, and each row is a record with an **ID** like `ARIA` or `IRON_SWORD`. Your game looks records up by that ID, so it never changes when you rename something." },
      { h: "Build a table" },
      { steps: [
        "Click **+** on the **Database** head to add a table.",
        "Use **Column** to add fields: short text, long text, number or true/false. Short text cells can link records with `/`.",
        "Use **+ Record** to add rows. Type a name and press **Enter** for the next one; the record's ID comes from its name until you type your own.",
      ] },
      { h: "Work with it" },
      { list: [
        "**Find in table** filters by any word; a column's **⋯** sorts it. Neither changes the saved order.",
        "**Columns** (or **⋯** → Hide from this table) tidies your own view. It never changes the wiki, the record's page or your game files.",
        "Point at a row and press **Open** (or **Ctrl/⌘+Enter** in a cell) for a full page with every property and a rich description.",
        "Move like in a spreadsheet: **Enter** or **↓** goes to the row below, **Shift+Enter** or **↑** above, **Tab** to the next cell, **Esc** leaves the cell.",
        "Coming from Google Sheets or Excel? Copy the rows and paste them into the table. If the first row has column names, missing columns are made for you, and a row whose **ID** is already there updates that record. **Undo** shows for a few seconds after.",
        "The **Assets** column holds each record's images, sprites, audio and 3D models.",
        "Drag rows to reorder them; that order is the order in your engine files.",
      ] },
      { tip: "Every table is written to `tables/<table>.json` on save (plus any engine formats you turned on)." },
    ],
  },
  conditions: {
    title: "Conditions and dialogue",
    summary: "Map game state (act, stage, speaker…) to lines, values or record changes.",
    keywords: "dialogue condition script grid speaker branching lines barks quest state",
    blocks: [
      { p: "A condition answers “what happens when…?”. You choose the fields (for example **Stage** and **Interaction**), and each entry gives a result for one combination: a line of text, a value, or a change to a record's column. **Dialogue** is simply a condition with a speaker." },
      { h: "Write one" },
      { steps: [
        "Open **Conditions** in the sidebar and pick one, or click **+** to make a new one.",
        "Use **Fields** to set what the entries depend on (numbers, text, true/false or a record).",
        "In **Script** view, write lines like a screenplay: **Enter** adds the next line with the same speaker, **New block** moves to the next scene.",
        "Switch to **Grid** to see every entry as a row, one column per field.",
      ] },
      { p: "Each line's **⋯** menu changes its type (Text, Value, or Set a record's column) or gives it its own speaker and fields." },
      { tip: "Conditions are saved as `conditions/<name>.json`, nested by field value, and can also be written as Ink or Yarn scripts." },
    ],
  },
  import: {
    title: "Bring in files you already have",
    summary: "Import notes, Word files and spreadsheets as documents and tables.",
    keywords: "import markdown obsidian notion google docs word docx csv excel xlsx json text folder drop upload move bring existing notes",
    blocks: [
      { p: "Open **File → Import files…**, or drop files anywhere on the window. You see what each file becomes before anything is added." },
      { h: "What becomes what" },
      { list: [
        "**Markdown** (`.md`), **text** (`.txt`) and **Word** (`.docx`) files become documents. Headings, lists, bold and italic stay.",
        "**CSV**, **TSV**, **Excel** (`.xlsx`) and **JSON** files become tables: one record per row, one property per column. Each sheet of an Excel file is its own table.",
        "Pictures inside a document aren't brought in; their name stays in the text so you can see where they were.",
      ] },
      { h: "Move in a whole folder" },
      { steps: [
        "Drop the folder on the window (in the browser you can also press **Choose a folder**). Its subfolders are kept. An Obsidian vault works as it is.",
        "Import your spreadsheets first, or together with your notes: a `[[Name]]` in a note becomes a link when exactly one record has that name or ID.",
        "Press **Import**. **Undo** shows for a few seconds after.",
      ] },
      { tip: "Importing into a table you already have? A row whose **ID** is already there updates that record, and the rest are added. Empty cells never clear anything." },
    ],
  },
  assets: {
    title: "Assets, sprites and 3D models",
    summary: "Attach images, sprite sheets, animations, audio and 3D models to records.",
    keywords: "asset image sprite sheet animation frames aseprite 3d model gltf glb fbx vox audio upload",
    blocks: [
      { p: "Any file can belong to a record: portraits, sprite sheets, sounds, 3D models. Drop files on a record's page, its **Assets** cell, or the asset browser (**Records / Assets** switch at the top of a table)." },
      { list: [
        "**Animations:** numbered frames (`walk1.png`, `walk2.png`…) play as one animation. Sprite sheets are detected from the name (`_strip8`), Aseprite or TexturePacker JSON, or the gaps between frames.",
        "**3D models:** glTF/GLB, FBX, OBJ, COLLADA, STL, PLY and MagicaVoxel `.vox` preview with orbit, clips and wireframe.",
        "Click any file for the full viewer: zoom, play, set the grid, set it as the record's icon.",
      ] },
      { h: "On desktop" },
      { p: "A record's files live in `assets/<table>/<ID>/` inside your project folder. You can drop files straight into those folders in Finder or Explorer; the app picks up new, moved, renamed and deleted files when you come back to it." },
    ],
  },
  timeline: {
    title: "Timeline",
    summary: "Lay your story out in order: sections of documents, or a line you can drag.",
    keywords: "timeline order chapters acts sections gantt line sequence",
    blocks: [
      { p: "Open it from **Tools → Timeline**. It has two layouts, switched at the top." },
      { list: [
        "**Sections:** cards in order (acts, chapters, days). Use a section's **+** to add documents, records or a cover image, and **⋯** to rename, insert or remove it. Drag documents between sections.",
        "**Line:** a free line where documents are bars you can drag and stretch, and records are points or spans. Use **Add document** / **Add record**, then click the line where it goes.",
      ] },
      { tip: "On desktop the timeline opens in its own window, so you can keep it on a second screen." },
    ],
  },
  worldmap: {
    title: "World map",
    summary: "Put your world's map in the app and pin documents, records and labels on it.",
    keywords: "map pins regions fog of war player view measure scale travel labels",
    blocks: [
      { p: "Open it from **Tools → World map**. A map belongs to a record (your world, a city, a dungeon), so a city pinned on the world map can open its own map." },
      { steps: [
        "Give it a picture (drop, paste or choose one), or start from a blank **parchment**, **sea chart** or **grid**. Then name it or pick a record, and **Create map**.",
        "Pick a tool: **Document pin (D)**, **Record pin (R)**, **Text (T)** or **Measure (M)**, then click the map.",
        "Right-click a pin for its icon, colour, a private note, or to hide it from players.",
      ] },
      { list: [
        "**Measure** a route, then **Set scale from this line** to get distances and travel times.",
        "**View → Player view** hides secret pins; **Fog of war** lets you reveal areas as players explore.",
        "**Pins (P)** lists everything on the map; click one to fly to it.",
      ] },
    ],
  },
  wiki: {
    title: "Public wiki",
    summary: "Publish chosen documents and tables as a website your players can read.",
    keywords: "wiki publish website share fandom redact spoiler seo layout theme",
    blocks: [
      { p: "Turn your lore into a fan wiki at `app.rpgstorytoolkit.com/<your-name>`, with search, record pages, backlinks and your map. It updates every time you save." },
      { steps: [
        "**File → Publish as a wiki**.",
        "Tick the documents and tables to include, pick an address, a layout, colours and a cover.",
        "Press **Preview as a visitor** to check it, then **Publish**.",
      ] },
      { list: [
        "**Redact** text in the editor to keep it off the wiki completely; **Spoiler** shows it blurred until clicked.",
        "The globe button on a column or property shows, redacts or hides it on the wiki (for example a boss's health).",
        "Map pins marked secret and pin notes never reach the wiki.",
      ] },
      { tip: "Publishing needs Pro. On desktop the wiki is published from your synced web copy." },
    ],
  },
  sync: {
    title: "Desktop, web and sync",
    summary: "Where your project lives, how backups work, and syncing desktop with the web.",
    keywords: "sync desktop web backup restore offline vault folder pro merge conflict",
    blocks: [
      { p: "The **desktop app** keeps each project in a folder on your computer and writes plain game files there on every save. It's free and works offline. The **web app** keeps projects in your account." },
      { p: "With Pro you can link a desktop project to the web: the **sync pill** in the top bar shows its state and opens **Where this project lives**." },
      { list: [
        "**Sync now** merges both sides item by item. If the same thing was changed in both places you keep both versions and pick one in **Review**.",
        "**Auto** syncs a few seconds after each save.",
        "Backups are taken before every merge or pull. **File → Restore a backup…** brings one back.",
        "Open the same project in two places and one edits while the other follows along.",
      ] },
    ],
  },
  ai: {
    title: "Connect your AI",
    summary: "Let Claude, ChatGPT, Cursor and other AI apps read and edit your project.",
    keywords: "ai mcp claude chatgpt cursor assistant agent connect",
    blocks: [
      { p: "Your AI assistant can read your documents and tables and make edits the same way you would: adding records, linking names, writing dialogue. Edits show up in the app straight away." },
      { steps: [
        "Click **Connect your AI** at the end of the top bar.",
        "Pick **Claude**, **ChatGPT** or **Cursor, Claude Code and more** and follow the steps shown.",
        "Ask your assistant something like “List the characters in my project” to check it works.",
      ] },
      { list: [
        "**Desktop:** free. Claude Desktop installs a one-click extension that works on your local projects.",
        "**Web:** free accounts get 50 AI requests a month (each look-up or edit counts as one); Pro has no limit. Add the connector address shown in the menu to your AI app and sign in.",
        "Before AI edits, a backup of the project is saved.",
      ] },
    ],
  },
  shortcuts: {
    title: "Keyboard shortcuts",
    summary: "The keys that save the most time.",
    keywords: "keyboard shortcuts keys hotkeys",
    blocks: [
      { list: [
        "**Ctrl/⌘+K:** search names and everything you've written",
        "**Ctrl/⌘+Shift+F:** search the project for the selected text",
        "**Ctrl/⌘+\\:** open something beside the current page",
        "**Alt+click** a sidebar item or link: open it beside",
        "**/**: link a record while you type",
        "**Ctrl/⌘+L:** link the selected text",
        "**Ctrl/⌘+B / I:** bold / italic",
        "**Ctrl/⌘+Shift+X:** redact the selection",
        "**F2:** rename the selected sidebar item",
        "**Ctrl/⌘+S:** save now",
        "**F1:** this help center",
        "World map: **D** document pin, **R** record pin, **T** text, **M** measure, **P** pins, **V** player view, **F** fit",
      ] },
    ],
  },

  "engine-overview": {
    title: "How your game reads your project",
    summary: "Where the files are written, which formats to pick, and the rules that keep it safe.",
    keywords: "engine files export formats folder vault json csv zip game files setup",
    blocks: [
      { p: "Everything you write is saved as plain files your engine can read: tables as data, conditions as dialogue data, documents as Markdown, assets as normal files. You keep writing in RPG Story Toolkit; your game reads the result." },
      { h: "1. Choose your formats" },
      { p: "Open **File → Engine files…** and click your engine. The right formats tick themselves (JSON and Markdown are always available). Each extra format gets its own folder, like `godot/` or `unity/`." },
      { h: "2. Put the files where your game can see them" },
      { list: [
        "**Desktop:** your project is a folder, rewritten on every save. Keep it inside your game project (for example `res://story` in Godot or `Assets/Story` in Unity) and the engine picks up changes as you work.",
        "**Web:** use **Download ZIP** in the same dialog (or **File → Export → Engine files**) and unzip it into your game project.",
      ] },
      { h: "3. Read records by ID" },
      { p: "Look records up by their **ID** (`ARIA`, `IRON_SWORD`), never by name. IDs stay the same when you rename a character." },
      { tip: "Edit in the app, not in the generated files: they're written again on every save. If a file was changed outside the app, it's copied to `.evenstory/backups/engine-edits/` before being replaced. The RPG Maker database is the exception: it syncs both ways." },
    ],
  },
  godot: {
    title: "Godot",
    summary: "Load tables and conditions as typed Godot resources (.tres).",
    keywords: "godot gdscript tres resource res://",
    blocks: [
      { steps: [
        "**File → Engine files…** → click **Godot**. This turns on the Godot format.",
        "Desktop: create your project (or move it) inside your Godot project folder, for example `my_game/story/`. Web: unzip the download there.",
        "Godot imports `story/godot/rpgst_table.gd` and `rpgst_condition.gd`, which add the `RpgstTable` and `RpgstCondition` classes.",
        "Load a table and read a record by ID:",
      ] },
      { code: "godotTable" },
      { p: "Conditions (including Dialogue) work the same way. `lookup` takes the speaker's record ID, then each field's value:" },
      { code: "godotCondition" },
      { p: "Prefer plain data? The JSON files work in Godot too:" },
      { code: "godotJson" },
      { tip: "Tables in folders keep their folder: a Locations table in a World folder is `godot/tables/world/locations.tres`. Godot reloads a resource when the file changes on save." },
    ],
  },
  unity: {
    title: "Unity",
    summary: "Drag tables and conditions into the Inspector as ScriptableObject assets.",
    keywords: "unity c# csharp scriptableobject asset inspector",
    blocks: [
      { steps: [
        "**File → Engine files…** → click **Unity**. This turns on the Unity format.",
        "Desktop: put your project folder inside your Unity project's `Assets` folder, for example `Assets/Story`. Web: unzip the download there.",
        "Unity compiles `Story/unity/RpgstTable.cs` and `RpgstCondition.cs` (namespace `RpgStoryToolkit`).",
        "Add a public `RpgstTable` or `RpgstCondition` field to a script and drag an `.asset` from `Story/unity/Tables` or `Story/unity/Conditions` onto it.",
      ] },
      { code: "unity" },
      { list: [
        "`Get`, `GetInt`, `GetFloat` and `GetBool` read a column by its name.",
        "`Find(...)` on a condition takes the speaker's record ID, then each field's value, and returns every matching entry (`kind`, `value`, and for column results `collection`, `record`, `field`).",
      ] },
      { tip: "Unity reimports the assets when you switch back to the editor after a save." },
    ],
  },
  unreal: {
    title: "Unreal Engine",
    summary: "Import tables as DataTables from CSV.",
    keywords: "unreal ue5 datatable csv struct blueprint c++",
    blocks: [
      { steps: [
        "**File → Engine files…** → click **Unreal**. This turns on CSV.",
        "In Unreal, make a structure (Blueprint **Structure**, or a C++ struct based on `FTableRowBase`) with a field for each column you need, named like the column (`Name`, `Role`…). Leave out `ID`.",
        "Drag `csv/tables/characters.csv` into the Content Browser, choose **DataTable** and your structure.",
        "The first column, **ID**, becomes the row name, so you look rows up by ID.",
      ] },
      { code: "unrealBlueprint" },
      { code: "unrealCpp" },
      { p: "When the app saves new data, right-click the DataTable → **Reimport**. To have it happen by itself, turn on **Auto Reimport** in Editor Preferences and keep your project folder inside the Unreal project." },
      { tip: "Columns your structure doesn't have are skipped with a warning, so you only need the fields your game uses. `_icon` and `_links` columns only appear when a record has an icon or a linked name." },
    ],
  },
  gamemaker: {
    title: "GameMaker",
    summary: "Read the JSON files as included files.",
    keywords: "gamemaker gml json included files datafiles",
    blocks: [
      { steps: [
        "JSON is on by default, so there's nothing to turn on.",
        "Put your project folder in the GameMaker project's `datafiles` folder (for example `datafiles/story`) so the files ship as **Included Files**. Web: unzip the download there.",
        "Load a file with `buffer_load` and `json_parse`:",
      ] },
      { code: "gamemaker" },
      { tip: "Column names become struct fields, so `_c.Name` works. Use `[$ \"…\"]` for names with spaces." },
    ],
  },
  rpgmaker: {
    title: "RPG Maker MZ / MV",
    summary: "Sync tables straight into your RPG Maker database, or load everything with a plugin.",
    keywords: "rpg maker mz mv database actors items weapons armors enemies plugin note tags",
    blocks: [
      { h: "Option A: sync with the RPG Maker database (desktop)" },
      { steps: [
        "**File → Engine files…** → click **RPG Maker**.",
        "Under **RPG Maker database**, pick which table goes into which file (Characters → Actors, Items → Items…).",
        "Under **Syncing with**, click **Change…** and choose your RPG Maker project folder.",
        "Save. Your records appear in RPG Maker's database. Name, description, price, icon and stats go into RPG Maker's own fields; other columns become note tags.",
      ] },
      { code: "rpgmakerNote" },
      { list: [
        "It works both ways: edits made in RPG Maker's database come back into your tables.",
        "Entries you made yourself in RPG Maker are never touched. **Bring them in** imports them as records.",
        "RPG Maker's editor keeps its own copy, so close and reopen the project in RPG Maker after saving here.",
        "Keep your story project **outside** the RPG Maker project folder: Deployment copies that whole folder into the game.",
      ] },
      { h: "Option B: the RPGST_Data plugin" },
      { steps: [
        "Tick **RPG Maker** under data formats.",
        "Copy `rpgmaker/RPGST_Data.js` into your game's `js/plugins` folder and turn it on in the Plugin Manager.",
        "Set its **Data folder** parameter to where the `rpgmaker` folder is, relative to your game folder.",
        "Use `$rpgst` in scripts, script calls and conditional branches:",
      ] },
      { code: "rpgmakerScript" },
    ],
  },
  ink: {
    title: "Ink",
    summary: "Write conditions out as ink scripts, one knot per scene.",
    keywords: "ink inky inkle narrative script knot",
    blocks: [
      { steps: [
        "**File → Engine files…** → tick **Ink** under dialogue formats.",
        "Each condition becomes `ink/<condition>.ink`, with one knot per scene, named from its field values.",
        "Open it in Inky or add it to your ink project (for example with the ink Unity integration).",
      ] },
      { code: "inkFile" },
      { p: "From game code, jump to a scene's knot and read the lines; the speaker's record ID is in the tags:" },
      { code: "inkRuntime" },
      { list: [
        "Value results are lines tagged `#kind:value`; record changes are tagged `#kind:column` with the table, record and field.",
        "Links to records become plain text in ink.",
      ] },
    ],
  },
  yarn: {
    title: "Yarn Spinner",
    summary: "Write conditions out as Yarn scripts, one node per scene.",
    keywords: "yarn spinner yarnspinner dialogue node unity godot",
    blocks: [
      { steps: [
        "**File → Engine files…** → tick **Yarn** under dialogue formats.",
        "Each condition becomes `yarn/<condition>.yarn`, with one node per scene, titled from its field values.",
        "Add the files to your **Yarn Project** (keep the folder inside your Unity or Godot project).",
      ] },
      { code: "yarnFile" },
      { p: "Start a scene by its node title. Value and record-change results are the commands `<<rpgst_value>>` and `<<rpgst_set>>`; add handlers for the ones you use:" },
      { code: "yarnUnity" },
      { tip: "Lines are written as `Speaker: text #speaker:RECORD_ID`. Links to records become plain text in Yarn." },
    ],
  },
  json: {
    title: "JSON (any engine)",
    summary: "The plain JSON and Markdown files every project writes, for custom engines and tools.",
    keywords: "json markdown custom engine format schema tables conditions documents defold bevy love2d phaser",
    blocks: [
      { p: "Every project writes these by default, so any engine or tool that reads JSON can use your data (Defold, Bevy, LÖVE, Phaser, your own engine…)." },
      { list: [
        "`tables/<table>.json`: an array of records, one object per record, keyed by column name.",
        "`conditions/<condition>.json`: `fields` (in order, `subject` first when entries have a speaker) and `results`, nested by each field's value down to a list of results.",
        "`documents/<doc>.md`: Markdown, with record links as `[text](../tables/<table>.json#ID)`.",
        "`assets/<table>/<ID>/…`: each record's files.",
      ] },
      { code: "jsonTable" },
      { code: "jsonCondition" },
      { p: "A result has a `kind`: `text` (a line), `value` (a typed value), or `column` (set `record.field` to `value`). Text with record links carries a `links` list with each link's position and record ID." },
    ],
  },
};

export default en;
