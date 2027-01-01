# RPG Story Toolkit MCP server

Let your AI assistant read and edit your game's lore, characters, stats and dialogue in [RPG Story Toolkit](https://rpgstorytoolkit.com), the story and game data editor for game developers.

RPG Story Toolkit keeps a game's story documents, tables of records (characters, items, places, quests) and dialogue in one project, and saves them as files Godot, Unity, Unreal and RPG Maker read. This server gives Claude, ChatGPT, Cursor and any other MCP app the same tools, with the app's own rules:

- record IDs stay unique, in the `UPPER_SNAKE` form your game uses;
- renaming a record relabels every link to it, in documents, descriptions and dialogue;
- deleting a record also removes its map pins, timeline entries and dialogue references;
- record links in text are real links, written as `[shown text](record:Table#RECORD_ID)`.

## Connect

### Web projects (remote)

Endpoint: `https://app.rpgstorytoolkit.com/mcp` (Streamable HTTP, sign-in with OAuth). Free accounts get 50 requests a month on their web project; Pro has no limit.

- **Claude**: Settings → Connectors → Add custom connector, then paste the address. RPG Story Toolkit is also in Claude's connector directory.
- **ChatGPT**: Plugins → + → Add custom MCP server, then paste it as the Server URL with OAuth.
- **Claude Code**: `claude mcp add --transport http rpg-story-toolkit https://app.rpgstorytoolkit.com/mcp`
- **Cursor and others**: add the address as a remote MCP server.

Sign in to RPG Story Toolkit when asked and press Allow.

### Desktop projects (local, free)

In the desktop app, open **Connect your AI** in the top bar:

- **Claude Desktop**: download the extension (`rpg-story-toolkit.mcpb`) and open it.
- **Other apps**: run [`rpgst-mcp.mjs`](https://app.rpgstorytoolkit.com/rpgst-mcp.mjs) with Node 18 or later. It finds the projects you've opened in the app by itself (or pass `--vault <folder>`). Add `--read-only` to offer only the reading tools.

Everything stays on your computer. Changes show up in the open app straight away, and a backup is kept before an editing session.

## Tools

| Tool | What it does |
| --- | --- |
| `list_projects` | Your projects |
| `get_overview` | Documents, tables and conditions in a project, with counts |
| `search` | Search documents, records and dialogue |
| `read_document` | A document as Markdown, with its record links |
| `create_document` | A new document |
| `update_document` | Replace or append text, link a phrase to a record, rename or move |
| `delete_document` | Delete a document |
| `get_table` | A table's columns and records |
| `get_record` | One record, with everything that links to it |
| `upsert_records` | Add or update records |
| `delete_records` | Delete records |
| `create_table` | A new table |
| `update_table` | Add or rename columns, or change its colour |
| `get_condition` | A condition such as Dialogue, line by line |
| `edit_condition` | Add, change or remove lines |
| `create_condition` | A new condition |

## Try asking

- "List my characters and say which ones have no description yet."
- "Add a blacksmith called Maren to Characters and link her name in Chapter 2."
- "Write three lines for Vesk when the player first meets her."

## More

- Setup guide: [rpgstorytoolkit.com/ai](https://rpgstorytoolkit.com/ai)
- Privacy: [rpgstorytoolkit.com/privacy](https://rpgstorytoolkit.com/privacy#ai-assistants)
- Licence: PolyForm Noncommercial 1.0.0, like the rest of this repository.
