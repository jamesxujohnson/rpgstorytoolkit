# RPG Story Toolkit

![RPG Story Toolkit: your story is game data](public/og-image.png)

**Write lore, stats and game data your game can read.**

A story and game-data tool for game developers. Write your chapters, lore and
dialogue, keep every character, item and place as a record, link the two as you
type, and your engine loads it all in its own format: Godot, Unity, Unreal,
RPG Maker, Ink or Yarn.

- **Web:** [app.rpgstorytoolkit.com](https://app.rpgstorytoolkit.com)
- **Desktop app for Mac and Windows:** [rpgstorytoolkit.com](https://rpgstorytoolkit.com)

---

## Why it's open

I'm a game developer. I built RPG Story Toolkit to help me write and organize my
own RPG, and figured other people might get something out of it too. So it's
here, free and open.

If you've got specific needs for your own game or project, dig in and adapt it
however you like. The license just asks that you don't sell it or run it as a
commercial service (see [License](#license)).

## What it does

- **Write and link**: a rich-text editor for story, lore and dialogue. Type `/`
  to link a character, item or place, or create it right there. Rename it once
  and every chapter follows.
- **Search everything**: Ctrl/Cmd+K finds any name, or any words inside your
  documents, records and dialogue, and opens the exact line.
- **Game database**: tables of records (characters, items, enemies, quests,
  anything) with the fields you choose and IDs your code can use. Copy rows from
  Google Sheets or Excel and paste them straight in.
- **Import what you have**: drop your Markdown, Word and text files on the window
  and they become documents. Excel, CSV and JSON files become tables, or update
  the ones you already have.
- **Dialogue and conditions**: write branching dialogue like a script, grouped
  by act and scene, or check every line in a grid. A line can also set a value
  or a record's column.
- **Your engine's own format**: turn on the formats each project needs. Godot
  resources (`.tres`), Unity ScriptableObjects (`.asset`), CSV for Unreal
  DataTables, RPG Maker MZ and MV data, and Ink and Yarn dialogue, next to the
  default JSON and Markdown.
- **Sprites and 3D models**: drop a sprite sheet, numbered frames or an
  Aseprite export on a record and watch it play. glTF, FBX, OBJ, COLLADA, STL,
  PLY and MagicaVoxel models preview in 3D with their animations.
- **Timeline and world map**: lay the story out on a timeline, pin places on
  your own map images, write region and road names on the map, and measure
  routes and travel times once you set a scale.
- **Publish a wiki**: turn your world into a public wiki in one click, with
  three layouts, six themes, search and infoboxes. Redact or spoiler-mark lore
  and the hidden words never leave your project.
- **AI assistants**: an MCP server lets Claude and other MCP apps read and edit
  a project with the app's own rules, so links and IDs stay intact. Free with
  the desktop app; on the web, free accounts get 50 requests a month and Pro has
  no limit. Setup and the full tool list:
  [mcp-server/README.md](mcp-server/README.md).

## What it looks like

### Link as you type

Type `/` in a chapter to link a character, place or item. The picker suggests
records used nearby, and can create a new one on the spot.

![Typing / in a chapter opens a record picker with Emberfall, Aria and other records](docs/screenshots/link-as-you-type.webp)

### Tables of records

Characters, items, enemies, quests: the fields you choose, IDs your code can
use, and each record's sprites right in the row.

![A Characters table with ID, Name, Role, HP, Level and Boss columns](docs/screenshots/tables.webp)

### Dialogue, written like a script

Lines grouped by act and scene, each with its speaker and conditions. Switch to
a grid to check every line at once.

![The Dialogue condition in Script view, with an outline and a speakers list](docs/screenshots/dialogue.webp)

### Assets, sprites and 3D models

Every record's files in one place. Sprite sheets and numbered frames are
detected and play on their own, and 3D models preview with their animations.

![The asset browser filtered to sprites, grouped by character](docs/screenshots/asset-browser.webp)

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/sprite-viewer.webp" alt="The sprite viewer playing an 8-frame run cycle, with the detected grid and a pixel-art toggle"></td>
<td width="50%" valign="top"><img src="docs/screenshots/3d-models.webp" alt="A glTF robot in the 3D viewer, with its animation list and mesh stats"></td>
</tr>
</table>

### Files your engine reads

Pick your engine and the project writes its own formats: Godot resources, Unity
ScriptableObjects, CSV for Unreal, RPG Maker data, Ink and Yarn.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screenshots/engine-files.webp" alt="The Engine files window with Godot picked and a preview of the project folder"></td>
<td width="50%" valign="top"><img src="docs/screenshots/wiki.webp" alt="A published wiki in the Magazine layout, with a cover banner and table tiles"><br><b>Publish a wiki</b> with search, infoboxes and three layouts. Redacted lore never leaves your project.</td>
</tr>
</table>

## Local-first, engine-readable

This is the part game developers care about. The **desktop app** stores your
whole project as a folder of **plain files on your own computer**:

```
your-project/
  documents/<folder>/<doc>.md        # Markdown, with record links
  tables/<folder>/<table>.json       # arrays of records
  conditions/<condition>.json        # dialogue and other conditions
  assets/<table>/<recordId>/...      # each record's files, at any depth
  godot/ unity/ csv/ rpgmaker/ ink/ yarn/   # the engine formats you turn on
```

Your game engine can read these files **live**, with no exporter and no
copy-paste. Edit a value in the app, save, and it's there on the next run. If a
file was changed outside the app, it's backed up before the app replaces it.
You own the files; nothing locks you in.

## Two products, one codebase

- **Web app** — React 19 + TypeScript (Vite), Supabase backend, deployed on
  Vercel.
- **Desktop app** — the same frontend wrapped in [Tauri 2](https://tauri.app)
  (`src-tauri/`), using a local vault folder instead of the cloud. A runtime
  platform abstraction (`src/platform/`) decides storage: Supabase on web, local
  files on desktop.

## Getting started

Requirements: [Node.js](https://nodejs.org) (18+) and npm. For the desktop app
you'll also need [Rust](https://rustup.rs) (for Tauri).

```bash
npm install

npm run dev          # web dev server with hot reload
npm run build        # type-check + production build
npm run lint         # eslint

npm run tauri dev    # run the desktop app (compiles src-tauri)
npm run tauri build  # build a desktop bundle
```

The web app expects a Supabase project. Copy `.env.example` if present, or set:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

The desktop app needs no backend to run, since it stores everything in a local
folder you choose.

## Project layout

```
src/                 React app (editor, database, conditions, timeline, world map, wiki)
src/platform/        web (Supabase) vs desktop (local vault) storage
src/mcp/             the AI tools (MCP), shared by desktop and web
src-tauri/           Tauri 2 desktop shell + Rust file commands
mcp-server/          the local MCP server for the desktop app (see its README)
api/                 web endpoints (remote MCP, wiki previews, sitemaps)
docs/screenshots/    the pictures in this README
```

## Contributing

This is primarily a one-person project shared in the open. You're welcome to
open issues or PRs, but please keep in mind the license below and that I may not
merge everything. If you build something cool on top of it, I'd love to hear
about it.

## License

[PolyForm Noncommercial License 1.0.0](./LICENSE).

You can read, modify, and use this software freely for **noncommercial**
purposes, including personal and hobby projects. You **cannot** use it
commercially, including selling it or running it as a paid or competing service.
See [`LICENSE`](./LICENSE) for the full terms.
