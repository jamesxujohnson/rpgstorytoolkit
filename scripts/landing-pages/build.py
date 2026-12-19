#!/usr/bin/env python3
"""Builds the search landing pages on rpgstorytoolkit.com (English only).

One page per engine (/godot, /unity, /unreal, /rpg-maker, /ink-yarn) and two fair
comparisons (/world-anvil-alternative, /articy-draft-alternative). The copy lives
in PAGES below; the look, the GA4 + consent snippet and the fonts are taken from
landing/index.html so the pages stay in step with the home page.

  python3 scripts/landing-pages/build.py      # writes landing/<slug>.html, sitemap.xml entries, llms.txt list

Screenshots are real app captures in landing/img/pages/ (see README.md beside this
script for how they were taken). Brand rules for the copy: game devs only, no
"JSON" in the copy, no location, never ask for votes. Comparison rows must be
facts checked on the other tool's own pages; say when they were checked.
"""
import html, json, os, re
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
LANDING = os.path.join(ROOT, 'landing')
SITE = 'https://rpgstorytoolkit.com'
APP = 'https://app.rpgstorytoolkit.com'
DMG = 'https://github.com/jamesxujohnson/rpgstorytoolkit/releases/latest/download/RPG-Story-Toolkit-mac-universal.dmg'
EXE = 'https://github.com/jamesxujohnson/rpgstorytoolkit/releases/latest/download/RPG-Story-Toolkit-windows-x64-setup.exe'

# Shared answers (kept identical on every page so they never disagree).
FREE_A = ('The desktop app for Mac and Windows is free with no limits, and your project stays a folder on your computer. '
          'The web app is free to try (3 documents, 1 project). Pro is $5 a month or $50 a year and adds unlimited web '
          'documents and projects, sync between the desktop app and the web, and the web AI connector.')
AI_A = ('Yes. Claude, ChatGPT, Cursor and other MCP apps can read and edit your documents, tables and dialogue through '
        'the built-in connector, and your engine files update the same way. It is optional: nothing in the app needs AI. '
        '<a href="/ai">How to connect one</a>.')

PAGES = [
    {
        'slug': 'godot',
        'nav': 'Godot',
        'title': 'Godot dialogue and game data editor · RPG Story Toolkit',
        'desc': 'Write your Godot game\'s characters, items, stats and dialogue in one app. Every save writes typed .tres '
                'resources you load with load(). Free desktop app for Mac and Windows.',
        'kick': 'Godot 4',
        'h1': 'Lore, stats and dialogue <em>as Godot resources</em>',
        'lead': 'Write your story and keep characters, items and quests as tables. RPG Story Toolkit saves them into your '
                'Godot project as .tres resources with a small typed script, so your game loads them like any other file.',
        'shot': ('ef-godot.webp', 1600, 890, 'The Engine files dialog with Godot picked: tables and conditions as .tres resources, and the folder they go in.'),
        'code_title': 'What your game sees',
        'code': '''<i># written by RPG Story Toolkit on every save</i>
var chars: RpgstTable = load(<b>"res://story/godot/tables/characters.tres"</b>)
var vesk := chars.get_record(<b>"CHR_VESK"</b>)
$Name.text = vesk[<b>"Name"</b>]   <i># "Vesk"</i>
health = vesk[<b>"HP"</b>]          <i># 240</i>

<i># dialogue: the speaker's ID, then your own fields (act, stage...)</i>
var dialogue: RpgstCondition = load(<b>"res://story/godot/conditions/dialogue.tres"</b>)
for line in dialogue.lookup([<b>"CHR_ARIA"</b>, <b>"1"</b>, <b>"2"</b>]):
    $Say.text = line.value''',
        'steps': [
            ('Open it in your game folder', 'Create a story project inside your Godot project, or open one you already have. The app spots project.godot and suggests the Godot format.'),
            ('Tick Godot', 'Open File → Engine files and tick Godot. Tables go to godot/tables and conditions (your dialogue is one) to godot/conditions, with rpgst_table.gd and rpgst_condition.gd beside them.'),
            ('Write, save, play', 'Each save rewrites only the files that changed, so Godot reloads them. Nothing else in your project moves.'),
        ],
        'details': [
            ('Typed resources', 'class_name RpgstTable and RpgstCondition, so you get autocomplete, and an <code>@export var chars: RpgstTable</code> shows up in the Inspector.'),
            ('Records by ID', '<code>get_record("CHR_VESK")</code> gives a Dictionary keyed by column name. Renaming a character never changes its ID.'),
            ('Dialogue lookups', '<code>lookup()</code> takes the speaker and your field values and returns the lines, values or record changes for that moment.'),
            ('Art beside the data', 'Each record can have its own folder of sprites and models. The app previews sprite sheets, frame sequences and glTF, FBX or OBJ models, and skips Godot\'s .import files.'),
            ('No plugin', 'Two plain GDScript files written next to the resources. Nothing to install in the editor.'),
            ('Checked in Godot', 'Every file loads in Godot 4.8. If you also write CSV copies, each gets an import setting so Godot doesn\'t treat it as a translation.'),
        ],
        'faq': [
            ('Do I need a Godot plugin?', 'No. The two scripts are plain GDScript files written beside the resources, so there is nothing to install or enable.'),
            ('Can I edit the .tres files by hand?', 'They are written again on every save, so make changes in the app. If a file was changed outside the app, it is backed up before it is replaced.'),
            ('Which Godot versions does it support?', 'Godot 4. The files are checked against the latest Godot 4 release (4.8 in December 2026).'),
            ('Is it free?', FREE_A),
            ('Can an AI assistant edit my Godot data?', AI_A),
        ],
    },
    {
        'slug': 'unity',
        'nav': 'Unity',
        'title': 'Unity ScriptableObject editor for story and game data · RPG Story Toolkit',
        'desc': 'Write characters, items, stats and dialogue outside Unity and get ScriptableObject .asset files with C# '
                'classes, updated on every save. Free desktop app for Mac and Windows.',
        'kick': 'Unity',
        'h1': 'Story and stats, <em>as ScriptableObjects</em>',
        'lead': 'Keep your game\'s characters, items, quests and dialogue in an app made for writing them. Each table and '
                'condition is saved into your Unity project as a ScriptableObject asset you drag onto a field in the Inspector.',
        'shot': ('ef-unity.webp', 1600, 865, 'The Engine files dialog with Unity picked: tables and conditions as ScriptableObject assets with their C# classes.'),
        'code_title': 'What your game sees',
        'code': '''using RpgStoryToolkit;

public RpgstTable characters;    <i>// drag characters.asset here</i>
public RpgstCondition dialogue;  <i>// and dialogue.asset here</i>

var vesk = characters.Find(<b>"CHR_VESK"</b>);
nameLabel.text = vesk.Get(<b>"Name"</b>);   <i>// "Vesk"</i>
health = vesk.GetInt(<b>"HP"</b>);          <i>// 240</i>

foreach (var line in dialogue.Find(<b>"CHR_ARIA"</b>, <b>"1"</b>, <b>"2"</b>))
    Say(line.value);''',
        'steps': [
            ('Open it in your project', 'Create a story project inside your Unity project\'s Assets folder, or open one you already have. The app spots the Unity project around it and suggests the Unity format.'),
            ('Tick Unity', 'Open File → Engine files and tick Unity. Tables go to unity/Tables and conditions to unity/Conditions, with RpgstTable.cs and RpgstCondition.cs beside them.'),
            ('Save and switch back', 'Unity picks up the changed assets when you return to the editor. Only files that changed are rewritten.'),
        ],
        'details': [
            ('Plain C# classes', 'RpgstTable and RpgstCondition are short ScriptableObject classes in the RpgStoryToolkit namespace. Read them, extend them, no package to install.'),
            ('References hold', 'The scripts ship with fixed GUIDs, and assets keep their .meta files when they are rewritten, so links in your scenes and prefabs stay put.'),
            ('Typed getters', '<code>Get</code>, <code>GetInt</code>, <code>GetFloat</code> and <code>GetBool</code> on every record, found by its ID.'),
            ('Dialogue lookups', '<code>Find</code> on a condition takes the speaker\'s ID and your field values and returns the matching lines, values or record changes.'),
            ('Art beside the data', 'Each record can have its own folder of sprites, sounds and 3D models, previewed in the app.'),
            ('Checked', 'The scripts compile as C# 9 and the assets are valid Unity YAML.'),
        ],
        'faq': [
            ('Do I need a Unity package?', 'No. Two C# files are written next to the assets. There is nothing to import from the Asset Store or the Package Manager.'),
            ('Can I edit the assets in the Inspector?', 'You can, but the next save from the app replaces them, so make changes in the app. A file changed outside the app is backed up before it is replaced.'),
            ('Where should the story project live?', 'Anywhere inside Assets works, for example Assets/Story. The unity/ folder it writes is the part your game uses.'),
            ('Is it free?', FREE_A),
            ('Can an AI assistant edit my Unity data?', AI_A),
        ],
    },
    {
        'slug': 'unreal',
        'nav': 'Unreal',
        'title': 'Unreal Engine DataTable CSVs from your story and stats · RPG Story Toolkit',
        'desc': 'Write characters, items, stats and dialogue in one app and get CSV files ready to import as Unreal Engine '
                'DataTables, ID column first. Free desktop app for Mac and Windows.',
        'kick': 'Unreal Engine',
        'h1': 'Your game data, <em>ready for DataTables</em>',
        'lead': 'Write lore, stats and dialogue where they are easy to edit. Each table is saved as a CSV with the ID column '
                'first, the way Unreal\'s DataTable import expects, and Reimport picks up your changes.',
        'shot': ('ef-unreal.webp', 1600, 865, 'The Engine files dialog with Unreal picked: one CSV per table, ID column first, ready to import as a DataTable.'),
        'code_title': 'What your game sees',
        'code': '''<i>// csv/tables/characters.csv, written on every save</i>
<b>ID</b>,Name,Role,HP
<b>CHR_VESK</b>,Vesk,Ash Warden,240
<b>CHR_ARIA</b>,Aria,Scout,120

<i>// C++ (or Get Data Table Row in Blueprints)</i>
FCharacterRow* Vesk = Characters->FindRow&lt;FCharacterRow&gt;(<b>TEXT("CHR_VESK")</b>, TEXT(""));
NameText->SetText(FText::FromString(Vesk->Name));   <i>// "Vesk"</i>''',
        'steps': [
            ('Write your tables', 'Characters, items, quests: any columns you like, with an ID for each record.'),
            ('Tick CSV', 'Open File → Engine files and tick CSV (or pick the Unreal chip). Tables go to csv/tables and conditions to csv/conditions.'),
            ('Import once, reimport after', 'Make a row struct with the same column names, import the CSV as a DataTable with it, and press Reimport after you save new changes.'),
        ],
        'details': [
            ('ID column first', 'Row names are your record IDs, which stay the same when you rename a character or item.'),
            ('Standard CSV', 'Quoted by the RFC 4180 rules, so commas, quotes and line breaks inside your text are safe.'),
            ('Icons and links', 'A record\'s icon and any record links in its text come along in their own columns (_icon, _links). Read them or leave them out of your struct.'),
            ('Dialogue too', 'Conditions are written as CSVs as well, one row per line with the speaker, your field values and the result.'),
            ('Any engine with CSV', 'The same files work in GameMaker, Defold or your own engine.'),
            ('Art beside the data', 'Each record can have its own folder of sprites, sounds and 3D models, previewed in the app.'),
        ],
        'faq': [
            ('Do I need an Unreal plugin?', 'No. Unreal imports CSV into DataTables on its own. You only make the row struct once.'),
            ('Does it work with Blueprints?', 'Yes. Use Get Data Table Row with the record\'s ID as the row name.'),
            ('Can I edit the DataTable in Unreal?', 'Edits made in Unreal stay in the DataTable asset and are replaced on the next reimport. Make changes in the app, save, then reimport.'),
            ('Is it free?', FREE_A),
            ('Can an AI assistant edit my game data?', AI_A),
        ],
    },
    {
        'slug': 'rpg-maker',
        'nav': 'RPG Maker',
        'title': 'RPG Maker MZ and MV database editor, synced both ways · RPG Story Toolkit',
        'desc': 'Write your actors, items, skills and enemies next to your story and keep them in your RPG Maker MZ or MV '
                'database. Edits made in RPG Maker come back too. Free desktop app for Mac and Windows.',
        'kick': 'RPG Maker MZ / MV',
        'h1': 'Your RPG Maker database, <em>synced both ways</em>',
        'lead': 'Map a table to Actors, Items, Skills, Enemies or any other database file. RPG Story Toolkit writes your '
                'records into the project\'s own data files, and when you edit one of them in RPG Maker, the change comes back.',
        'shot': ('ef-rpgmaker.webp', 1600, 914, 'The Engine files dialog linked to an RPG Maker MZ project: each table mapped to a database file such as Items.'),
        'code_title': 'What your game sees',
        'code': '''<i>// Database → Actors → #3 Vesk, kept in step with your Characters table</i>
$gameActors.actor(3).name()   <i>// "Vesk"</i>
$dataActors[3].params         <i>// stats from your ATK, DEF... columns</i>
$dataActors[3].meta.Role      <i>// "Ash Warden", from the note tags</i>''',
        'steps': [
            ('Link your RPG Maker project', 'Open File → Engine files and pick your project under Syncing with. Keep the story project outside the RPG Maker folder, so Deployment doesn\'t ship it with your game.'),
            ('Map tables to the database', 'Characters to Actors, Items to Items, a bestiary to Enemies. The app guesses from the table names; change any of them.'),
            ('Edit in either place', 'Change a price in RPG Maker and it shows up in the app. Change it in the app and it is written to the database.'),
        ],
        'details': [
            ('RPG Maker\'s own fields', 'Name, description, price, icon and stats such as ATK or Defense go into the real fields. Every other column becomes a note tag.'),
            ('Only its own entries', 'Entries the app writes carry an <code>&lt;rpgst:ID&gt;</code> note tag. Everything else in your database is left alone, and entry numbers never shift.'),
            ('Bring your database in', 'Already have actors and items? Import them as records once and they sync both ways from then on.'),
            ('Backups first', 'A database file changed outside the app is backed up before the app writes to it. The newest ten are kept.'),
            ('Clashes are reported', 'If both sides changed the same value, the app keeps its version and lists the pairs. If RPG Maker\'s editor would put an old value back, it tells you to reopen the project there.'),
            ('MZ and MV', 'Both use the same data files, so both work. Optional RPGST_Data.js plugin loads your other tables (lore, quests, dialogue) into <code>$rpgst</code>.'),
        ],
        'faq': [
            ('Which database files can it write?', 'Actors, Classes, Skills, Items, Weapons, Armors, Enemies and States. Each file can be mapped to one table.'),
            ('Will it overwrite my existing entries?', 'No. It only changes entries it wrote itself, marked with an &lt;rpgst:ID&gt; note tag. Your own entries stay as they are.'),
            ('Does it work with RPG Maker MV?', 'Yes. MV and MZ use the same data files.'),
            ('Do I need a plugin?', 'Not for the database sync. The RPGST_Data.js plugin is optional, for tables that are not database entries.'),
            ('Is it free?', 'Yes. The database sync runs in the desktop app for Mac and Windows, which is free with no limits, because it writes into your RPG Maker project folder.'),
        ],
    },
    {
        'slug': 'ink-yarn',
        'nav': 'Ink and Yarn',
        'title': 'Write branching dialogue, get Ink and Yarn Spinner scripts · RPG Story Toolkit',
        'desc': 'Write dialogue by speaker and scene, linked to your characters, and get .ink and .yarn files on every '
                'save. Free desktop app for Mac and Windows.',
        'kick': 'Ink · Yarn Spinner',
        'h1': 'Write dialogue, <em>get Ink and Yarn</em>',
        'lead': 'Write lines in a script view, grouped by speaker and scene, with every speaker linked to their record. '
                'Each save turns your dialogue into an .ink and a .yarn file, one knot or node per scene.',
        'shot': ('app-dialogue.webp', 1600, 486, 'The dialogue editor in Script view: lines grouped by speaker under act and stage headings.'),
        'shot2': ('ef-ink.webp', 1600, 1143, 'The Engine files dialog with Ink and Yarn Spinner ticked, and the files they write.'),
        'code_title': 'What your game sees',
        'code': '''<i>// ink/dialogue.ink</i>
=== <b>Act_1_Stage_2</b> ===
<i>// Act = 1, Stage = 2</i>
Back so soon? Keep your blade close. #speaker:CHR_ARIA
-&gt; DONE

<i>// yarn/dialogue.yarn</i>
title: <b>Act_1_Stage_2</b>
act: 1
stage: 2
---
Aria: Back so soon? Keep your blade close. #speaker:CHR_ARIA
===''',
        'steps': [
            ('Add your speakers', 'A Characters table with an ID for each character. Each line\'s speaker is one of them.'),
            ('Write in the script view', 'Lines group under headings made of your own fields: act, stage, quest step, anything. Enter adds the next line, and you can link items and places inside a line.'),
            ('Tick Ink or Yarn', 'Open File → Engine files and tick Ink, Yarn or both. ink/ and yarn/ are written again on every save.'),
        ],
        'details': [
            ('Speaker as a tag', '<code>#speaker:RECORD_ID</code> on every line, so your game can look up the portrait or voice.'),
            ('Values and flags', 'Lines that set a value or change a record (give 50 gold, mark a quest done) come through as tags in Ink and <code>&lt;&lt;rpgst_value&gt;&gt;</code> / <code>&lt;&lt;rpgst_set&gt;&gt;</code> commands in Yarn.'),
            ('Checked with the compilers', 'Ink files compile with inklecate 1.2.1 and Yarn files with Yarn Spinner 3.3.'),
            ('One thing is dropped', 'Links to records inside a line become plain text, since Ink and Yarn have no links.'),
            ('Script or grid', 'Write in the script view, or switch to a grid with one row per line to check every field at once.'),
            ('Other engines too', 'The same dialogue can go to Godot, Unity, CSV or RPG Maker at the same time.'),
        ],
        'faq': [
            ('Do I need to know Ink or Yarn syntax?', 'No. You write plain lines and the files are generated. If you also write Ink by hand, keep the generated file separate and INCLUDE it.'),
            ('Can it read my existing .ink or .yarn files?', 'Not yet. The files go one way, from the app to your game.'),
            ('Do the Yarn commands need setting up?', 'Only if you use value or record-change lines: register rpgst_value and rpgst_set as commands in your Dialogue Runner. Plain lines need nothing.'),
            ('Is it free?', FREE_A),
            ('Can an AI assistant write dialogue with me?', AI_A),
        ],
    },
    {
        'slug': 'world-anvil-alternative',
        'nav': 'World Anvil alternative',
        'compare': 'World Anvil',
        'title': 'A World Anvil alternative for game developers · RPG Story Toolkit',
        'desc': 'World Anvil is built for worldbuilding articles and tabletop campaigns. RPG Story Toolkit is built for game '
                'developers: lore linked to typed records, dialogue, and files your engine reads.',
        'kick': 'Compare',
        'h1': 'A World Anvil alternative <em>for game developers</em>',
        'lead': 'World Anvil is great for worldbuilding articles and tabletop campaigns. If you are making a video game, you '
                'probably also want stats, items and dialogue your engine can load. That is what RPG Story Toolkit is for.',
        'shot': ('app-table.webp', 1600, 411, 'A Characters table in RPG Story Toolkit: typed columns, each record with its own ID and page.'),
        'rows': [
            ('Made for', 'Worldbuilders, writers and tabletop game masters', 'Game developers'),
            ('Lore', 'Articles from templates, with a public world page', 'Documents with record links, and an optional public wiki'),
            ('Game data', 'Statblocks for tabletop systems', 'Typed tables (characters, items, quests) and conditions for dialogue and game state'),
            ('Files for your engine', 'Advanced world export on the Master plan and up', 'Godot, Unity, Unreal CSV, RPG Maker, Ink and Yarn, written on every save'),
            ('Where it runs', 'In the browser', 'Free desktop app for Mac and Windows, plus a web app'),
            ('Free plan', 'Freeman: 2 worlds, 42 published articles, 2 maps, 2 timelines', 'Desktop: no limits. Web: 3 documents, 1 project'),
            ('Maps and timelines', 'Yes', 'Yes: map pins, fog of war, travel times; timeline sections or a line view'),
            ('Tabletop tools', 'Foundry VTT integration, statblocks for many systems', 'No, it is built for video games'),
        ],
        'pick_them': 'You run a tabletop campaign, want readers to follow your world, or mostly write long articles rather than game data.',
        'pick_us': 'You are building a game in Godot, Unity, Unreal or RPG Maker and want the lore and the game data in one place, as files your game reads.',
        'checked': 'World Anvil details are from its own pricing and feature pages, checked in December 2026.',
        'details': [
            ('Lore that links to data', 'Select a name in your story and link it to the record. Rename the character and every link follows.'),
            ('Typed records', 'Characters, items, quests or anything else, with number, text and true/false columns, each record with its own page.'),
            ('Dialogue and state', 'Conditions map your own fields (act, stage, quest step) to lines, values or record changes.'),
            ('Engine files', 'Pick your engine once. Every save keeps its files up to date in your game folder.'),
            ('A public wiki', 'Publish your world as a searchable wiki with three layouts and six themes. Redacted text never leaves your project.'),
            ('Maps and timeline', 'Your own map images with pins, notes, regions, fog of war and travel times, and a timeline of your story.'),
        ],
        'faq': [
            ('Can I publish a wiki like on World Anvil?', 'Yes. Publish any pages and tables as a public wiki with three layouts and six colour themes. Spoilers are click to reveal, and redacted text is never published.'),
            ('Can I import my World Anvil world?', 'There is no direct import yet. You can paste articles in as documents and turn names into record links as you go.'),
            ('Does it work for tabletop campaigns?', 'It can hold the lore, but it is built for video games: there are no statblocks for tabletop systems and no virtual tabletop link.'),
            ('Is it free?', FREE_A),
        ],
    },
    {
        'slug': 'articy-draft-alternative',
        'nav': 'articy:draft alternative',
        'compare': 'articy:draft X',
        'title': 'An articy:draft alternative for solo and indie game devs · RPG Story Toolkit',
        'desc': 'articy:draft X is a full narrative-design suite. RPG Story Toolkit is a lighter tool for solo and indie devs: '
                'lore, typed game data and dialogue, saved as files your engine reads.',
        'kick': 'Compare',
        'h1': 'A lighter articy:draft alternative <em>for indie devs</em>',
        'lead': 'articy:draft X is a powerful narrative-design suite with a visual flow editor and engine importers. If you '
                'are a solo dev or a small team and mostly need lore, stats and dialogue in one place, as files your engine '
                'reads straight away, RPG Story Toolkit is a lighter fit.',
        'shot': ('app-dialogue.webp', 1600, 486, 'Dialogue in RPG Story Toolkit: a script view grouped by speaker, act and stage.'),
        'rows': [
            ('Made for', 'Narrative designers and teams', 'Solo and indie game developers'),
            ('Dialogue', 'Visual flow graph with branches', 'Script and grid views by speaker and scene, with conditions'),
            ('Game data', 'Entities built from templates', 'Typed tables of records, each with its own page'),
            ('Getting it into the engine', 'Official importers for Unity and Unreal', 'Writes Godot, Unity, Unreal CSV, RPG Maker, Ink and Yarn files directly, no importer'),
            ('Platforms', 'Windows and macOS', 'Mac and Windows desktop app, plus a web app'),
            ('Free version', 'Up to 700 objects per project, commercial use allowed', 'Desktop app free with no limits'),
        ],
        'pick_them': 'You want to see branching dialogue as a graph, your team already has an articy pipeline, or you rely on its Unity and Unreal importers.',
        'pick_us': 'You want lore, stats and dialogue written quickly as plain files in your game folder, you want your RPG Maker database kept in step, or you want a public wiki for your world.',
        'checked': 'articy:draft X details are from its own website, checked in December 2026.',
        'details': [
            ('Write, then link', 'Write your story in a normal editor and link names to records. Rename a record and every link follows.'),
            ('Dialogue as a script', 'Lines grouped by speaker under headings made of your own fields. Enter adds the next line.'),
            ('Typed records', 'Characters, items, quests or anything else, with number, text and true/false columns.'),
            ('Engine files', 'Pick your engine once. Every save keeps its files up to date in your game folder, with no importer to install.'),
            ('RPG Maker, both ways', 'Tables sync with an RPG Maker MZ or MV database in both directions.'),
            ('A public wiki', 'Publish your world as a searchable wiki, with spoilers that readers click to reveal.'),
        ],
        'faq': [
            ('Does it have a flow graph like articy:draft?', 'No. Dialogue is written as a script, grouped by speaker and scene, with conditions that pick lines by your own fields. If you think in graphs, articy:draft is the better fit.'),
            ('Can I import an articy:draft project?', 'There is no importer yet.'),
            ('Which engines does it write for?', 'Godot (.tres resources), Unity (ScriptableObject assets), Unreal (DataTable CSVs), RPG Maker MZ and MV (the database, both ways), and Ink and Yarn Spinner scripts.'),
            ('Is it free?', FREE_A),
        ],
    },
]

# ── shared pieces, read from the home page so they never drift ─────────────────────────────

def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)


INDEX = read(os.path.join(LANDING, 'index.html'))
GTAG = re.search(r'  <!-- Google tag \(gtag\.js\) -->\n  <script>.*?</script>\n', INDEX, re.S).group(0)
FONTS = '\n'.join(l for l in INDEX.splitlines()
                  if l.startswith('@font-face') and ("'DM Sans'" in l or "'JetBrains Mono'" in l))
assert GTAG and FONTS.count('@font-face') == 4, 'home page markers moved: update build.py'

CSS = '''
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
:root { --bg:#050605; --surface:#0c0e0b; --surface2:#131611; --border:#262c20; --gold:#c6f03a; --gold-lt:#d4ff3a; --gold-dim:#5a6e1c;
  --text:#eef2e6; --text-dim:#8a9479; --text-mid:#b9c2a8; --f-head:'JetBrains Mono', ui-monospace, monospace; --f-body:'DM Sans', sans-serif; }
html { scroll-behavior: smooth; }
body { background: var(--bg); color: var(--text); font-family: var(--f-body); font-size: 16px; line-height: 1.65; overflow-x: hidden; }
a { color: inherit; }
code { font: 500 0.88em var(--f-head); color: var(--gold-lt); background: rgba(212,255,58,0.07); padding: 1px 5px; }
nav { position: fixed; top: 0; left: 0; right: 0; z-index: 100; display: flex; align-items: center; justify-content: space-between; padding: 0 5vw; height: 68px;
  background: rgba(5,6,5,0.86); -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px); border-bottom: 1px solid rgba(212,255,58,0.12); }
.nav-logo { display: flex; align-items: center; gap: 10px; text-decoration: none; }
.nav-logo img { height: 34px; width: auto; filter: drop-shadow(0 0 6px rgba(212,255,58,0.4)); image-rendering: pixelated; }
.nav-logo span { font: 700 0.95rem/1.2 var(--f-head); color: var(--gold-lt); letter-spacing: 0.06em; }
.nav-links { display: flex; align-items: center; gap: 6px; }
.nav-links a { text-decoration: none; font-size: 0.82rem; font-weight: 500; padding: 7px 12px; color: var(--text-mid); letter-spacing: 0.04em; }
.nav-links a:hover { color: var(--gold-lt); }
.nav-links .btn-signup { background: var(--gold); color: #050605; font-weight: 600; border-radius: 2px; }
.nav-links .btn-signup:hover { background: var(--gold-lt); color: #050605; }
main { padding-top: 68px; }
.pg-hero, .pg-sec { padding: 84px 5vw; }
.pg-in { max-width: 1180px; margin: 0 auto; }
.pg-crumb { font: 600 0.72rem var(--f-head); letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 22px; }
.pg-crumb a { text-decoration: none; color: var(--text-dim); }
.pg-crumb a:hover { color: var(--gold-lt); }
.pg-kick { font: 700 0.75rem var(--f-head); letter-spacing: 0.12em; text-transform: uppercase; color: var(--gold-lt); margin-bottom: 14px; }
.pg-kick::before { content: '// '; color: var(--text-dim); }
h1 { font: 800 clamp(2.3rem, 5.4vw, 4.4rem)/1 var(--f-head); text-transform: uppercase; letter-spacing: -0.02em; max-width: 980px; margin: 0 0 22px; }
h1 em, h2 em { font-style: normal; color: var(--gold-lt); }
.pg-lead { font-size: 1.2rem; line-height: 1.6; color: var(--text-mid); max-width: 700px; margin: 0 0 32px; }
.pg-ctas { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.btn-primary, .btn-ghost { display: inline-flex; align-items: center; gap: 8px; font: 700 0.8rem var(--f-head); letter-spacing: 0.08em; text-transform: uppercase;
  padding: 14px 24px; border-radius: 2px; text-decoration: none; cursor: pointer; transition: all .2s; }
.btn-primary { background: var(--gold); color: #050605; box-shadow: 0 0 0 1px rgba(212,255,58,0.4), 0 6px 30px rgba(212,255,58,0.25); }
.btn-primary:hover { background: var(--gold-lt); transform: translateY(-1px); }
.btn-ghost { border: 2px solid var(--border); color: var(--text); background: transparent; padding: 12px 22px; }
.btn-ghost:hover { border-color: var(--gold-lt); color: var(--gold-lt); }
.btn-primary svg, .btn-ghost svg { width: 16px; height: 16px; }
.pg-link { font-size: 0.95rem; color: var(--text-mid); text-decoration: underline; text-underline-offset: 3px; margin-inline-start: 6px; }
.pg-link:hover { color: var(--gold-lt); }
.pg-trust { margin-top: 16px; font: 600 0.76rem var(--f-head); letter-spacing: 0.04em; color: var(--text-dim); }
.pg-trust b { color: var(--gold-lt); font-weight: 700; }
.pg-shot { margin: 56px 0 0; border: 2px solid var(--border); background: var(--surface); padding: 10px; }
.pg-shot img { display: block; width: 100%; height: auto; }
.pg-shot figcaption { font-size: 0.85rem; color: var(--text-dim); padding: 10px 4px 2px; }
.pg-sec { border-top: 1px solid var(--border); }
h2 { font: 800 clamp(1.6rem, 3.4vw, 2.4rem)/1.08 var(--f-head); text-transform: uppercase; letter-spacing: -0.02em; margin: 0 0 26px; }
.pg-code { background: #090a08; border: 1px solid #1f241a; padding: 18px 20px; margin: 0; font: 500 0.86rem/1.7 var(--f-head); color: #cfd8bf; white-space: pre; overflow-x: auto; text-align: left; }
.pg-code i { color: #6c7660; font-style: normal; }
.pg-code b { color: var(--gold-lt); font-weight: 600; }
.pg-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 2px solid var(--border); background: rgba(12,14,11,0.6); }
.pg-step { padding: 26px 24px; border-inline-end: 2px solid var(--border); }
.pg-step:last-child { border-inline-end: 0; }
.pg-num { display: inline-block; font: 700 0.8rem var(--f-head); color: #050605; background: var(--gold-lt); padding: 2px 8px; margin-bottom: 14px; }
.pg-step h3, .pg-d h3 { font: 700 1rem var(--f-head); color: var(--text); margin: 0 0 8px; }
.pg-step p, .pg-d p { font-size: 0.95rem; line-height: 1.6; color: var(--text-mid); }
.pg-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 2px solid var(--border); }
.pg-d { padding: 26px 24px; border-inline-end: 2px solid var(--border); border-bottom: 2px solid var(--border); }
.pg-d:nth-child(3n) { border-inline-end: 0; }
.pg-d:nth-last-child(-n+3) { border-bottom: 0; }
.pg-cmp { width: 100%; border-collapse: collapse; border: 2px solid var(--border); font-size: 0.95rem; }
.pg-cmp th, .pg-cmp td { padding: 14px 16px; border-bottom: 1px solid var(--border); text-align: start; vertical-align: top; line-height: 1.5; }
.pg-cmp thead th { font: 700 0.78rem var(--f-head); letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-dim); background: var(--surface); }
.pg-cmp thead th.us { color: #050605; background: var(--gold-lt); }
.pg-cmp tbody th { font: 700 0.85rem var(--f-head); color: var(--text); width: 22%; }
.pg-cmp td { color: var(--text-mid); }
.pg-cmp td.us { color: var(--text); background: rgba(212,255,58,0.04); }
.pg-note { margin-top: 14px; font-size: 0.85rem; color: var(--text-dim); }
.pg-note a { color: var(--text-mid); }
.pg-picks { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 28px; }
.pg-pick { border: 2px solid var(--border); padding: 22px 24px; background: var(--surface); }
.pg-pick.us { border-color: rgba(212,255,58,0.45); }
.pg-pick h3 { font: 700 0.85rem var(--f-head); letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-dim); margin: 0 0 8px; }
.pg-pick.us h3 { color: var(--gold-lt); }
.pg-pick p { color: var(--text-mid); line-height: 1.6; }
.pg-faq details { border-bottom: 1px solid var(--border); }
.pg-faq details:first-child { border-top: 1px solid var(--border); }
.pg-faq summary { cursor: pointer; list-style: none; padding: 18px 34px 18px 0; position: relative; font: 700 1rem var(--f-head); color: var(--text); }
.pg-faq summary::-webkit-details-marker { display: none; }
.pg-faq summary::after { content: '+'; position: absolute; right: 4px; top: 16px; color: var(--gold-lt); font-size: 1.2rem; }
.pg-faq details[open] summary::after { content: '−'; }
.pg-faq summary:focus-visible { outline: 2px solid var(--gold-lt); outline-offset: 2px; }
.pg-faq details p { color: var(--text-mid); line-height: 1.65; padding: 0 0 20px; max-width: 820px; }
.pg-faq details p a { color: var(--gold-lt); }
.pg-rel { display: flex; flex-wrap: wrap; gap: 10px; }
.pg-rel a { text-decoration: none; font: 700 0.85rem var(--f-head); padding: 11px 16px; border: 1px solid var(--border); color: var(--text-mid); }
.pg-rel a:hover { border-color: var(--gold-lt); color: var(--gold-lt); }
.pg-cta { text-align: center; padding: 96px 5vw; border-top: 1px solid var(--border); background: radial-gradient(ellipse at 50% 0%, rgba(212,255,58,0.08), transparent 60%); }
.pg-cta h2 { margin-bottom: 14px; }
.pg-cta p { color: var(--text-mid); margin: 0 auto 28px; max-width: 560px; font-size: 1.1rem; }
.pg-cta .pg-ctas { justify-content: center; }
footer { background: var(--bg); padding: 40px 5vw; border-top: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 20px; }
.footer-logo { display: flex; align-items: center; gap: 10px; text-decoration: none; }
.footer-logo img { height: 28px; width: auto; opacity: 0.7; image-rendering: pixelated; }
.footer-logo span { font: 0.8rem var(--f-head); color: var(--text-dim); letter-spacing: 0.06em; }
.footer-links { display: flex; gap: 18px; flex-wrap: wrap; }
.footer-links a, .cookie-link { text-decoration: none; font-size: 0.8rem; color: var(--text-dim); letter-spacing: 0.04em; }
.footer-links a:hover, .cookie-link:hover { color: var(--gold); }
.footer-copy { font-size: 0.75rem; color: var(--text-dim); letter-spacing: 0.04em; }
.cookie-bar { display: none; position: fixed; left: 0; right: 0; bottom: 0; z-index: 500; padding: 10px 5vw; text-align: center; background: var(--surface); border-top: 1px solid var(--border); box-shadow: 0 -8px 32px rgba(0,0,0,0.45); }
.cookie-bar p { display: inline; font-size: 0.85rem; line-height: 1.55; color: var(--text-mid); margin: 0 14px 0 0; }
.cookie-bar a { color: var(--gold-lt); }
.cookie-actions { display: inline-flex; gap: 8px; vertical-align: middle; margin: 4px 0; }
.cookie-actions button { font: inherit; font-size: 0.84rem; font-weight: 600; cursor: pointer; padding: 8px 16px; border-radius: 8px; border: 1px solid var(--border); background: transparent; color: var(--text-mid); }
.cookie-actions button:hover { color: var(--text); border-color: var(--gold-dim); }
.cookie-actions .cookie-yes { color: #050605; background: linear-gradient(135deg, var(--gold-lt), var(--gold)); border-color: transparent; }
.cookie-link { background: none; border: 0; padding: 0; font: inherit; font-size: 0.8rem; cursor: pointer; }
@media (max-width: 900px) {
  .nav-links a:not(.btn-signup) { display: none; }
  .pg-hero, .pg-sec { padding: 64px 5vw; }
  .pg-steps, .pg-grid, .pg-picks { grid-template-columns: 1fr; }
  .pg-step { border-inline-end: 0; border-bottom: 2px solid var(--border); }
  .pg-step:last-child { border-bottom: 0; }
  .pg-d, .pg-d:nth-child(3n) { border-inline-end: 0; border-bottom: 2px solid var(--border); }
  .pg-d:nth-last-child(-n+3) { border-bottom: 2px solid var(--border); }
  .pg-d:last-child { border-bottom: 0; }
  .pg-code { font-size: 0.74rem; }
  .pg-cmp { font-size: 0.85rem; }
  .pg-cmp th, .pg-cmp td { padding: 10px 8px; }
  .pg-shot { margin-top: 40px; padding: 6px; }
  .footer-links { justify-content: center; }
}
'''

APPLE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.37 12.6c-.02-2.3 1.88-3.4 1.96-3.45-1.07-1.56-2.73-1.78-3.32-1.8-1.41-.14-2.76.83-3.47.83-.72 0-1.82-.81-2.99-.79-1.54.02-2.96.9-3.75 2.27-1.6 2.77-.41 6.88 1.15 9.13.76 1.1 1.67 2.34 2.86 2.3 1.15-.05 1.58-.74 2.97-.74 1.38 0 1.77.74 2.98.72 1.24-.02 2.02-1.12 2.77-2.23.87-1.28 1.23-2.52 1.25-2.58-.03-.01-2.39-.92-2.41-3.66zM14.1 5.86c.63-.77 1.06-1.83.94-2.89-.91.04-2.02.61-2.67 1.37-.58.67-1.1 1.76-.96 2.8 1.02.08 2.06-.52 2.69-1.28z"/></svg>'
WIN = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.1 10.4 4v7.1H3zm0 13.8 7.4 1.1v-7H3zm8.3 1.2L21 21.5V13h-9.7zm0-16.2V11H21V2.5z"/></svg>'


def ctas():
    return ('<div class="pg-ctas">'
            '<a class="btn-primary" href="%s">%s Download for Mac</a>'
            '<a class="btn-ghost" href="%s">%s Windows</a>'
            '<a class="pg-link" href="%s">Or try it in your browser →</a>'
            '</div>') % (DMG, APPLE, EXE, WIN, APP)


def strip(s):
    return html.unescape(re.sub(r'<[^>]+>', '', s))


def page(p):
    slug, url = p['slug'], '%s/%s' % (SITE, p['slug'])
    esc = html.escape
    title_plain = strip(p['h1'])
    shot = p['shot']
    img = lambda s, eager: ('<figure class="pg-shot"><img src="/img/pages/%s" width="%d" height="%d" alt="%s"%s />'
                            '<figcaption>%s</figcaption></figure>') % (
        s[0], s[1], s[2], esc(s[3]), '' if eager else ' loading="lazy" decoding="async"', esc(s[3]))
    others = [q for q in PAGES if q['slug'] != slug]
    graph = [
        {'@type': 'WebPage', '@id': url, 'url': url, 'name': p['title'], 'description': p['desc'], 'inLanguage': 'en',
         'isPartOf': {'@type': 'WebSite', 'name': 'RPG Story Toolkit', 'url': SITE + '/'},
         'about': {'@type': 'SoftwareApplication', 'name': 'RPG Story Toolkit', 'applicationCategory': 'DeveloperApplication',
                   'operatingSystem': 'macOS, Windows, Web', 'url': SITE + '/',
                   'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}},
         'primaryImageOfPage': SITE + '/img/pages/' + shot[0]},
        {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'RPG Story Toolkit', 'item': SITE + '/'},
            {'@type': 'ListItem', 'position': 2, 'name': p['nav'], 'item': url}]},
        {'@type': 'FAQPage', 'mainEntity': [
            {'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': strip(a)}} for q, a in p['faq']]},
    ]
    jsonld = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=1).replace('</', '<\\/')

    out = []
    w = out.append
    w('<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n')
    w('  <!-- Generated by scripts/landing-pages/build.py: edit the copy there, then run it. -->\n')
    w(GTAG)
    w('  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n')
    w('  <title>%s</title>\n' % esc(p['title']))
    w('  <meta name="description" content="%s" />\n' % esc(p['desc']))
    w('  <link rel="icon" type="image/png" href="/favicon.png" />\n  <link rel="apple-touch-icon" href="/favicon.png" />\n')
    w('  <link rel="canonical" href="%s" />\n' % url)
    w('  <meta name="robots" content="index, follow, max-image-preview:large" />\n  <meta name="theme-color" content="#050605" />\n')
    w('  <meta property="og:type" content="website" />\n  <meta property="og:site_name" content="RPG Story Toolkit" />\n')
    w('  <meta property="og:url" content="%s" />\n' % url)
    w('  <meta property="og:title" content="%s" />\n' % esc(p['title']))
    w('  <meta property="og:description" content="%s" />\n' % esc(p['desc']))
    w('  <meta property="og:image" content="https://app.rpgstorytoolkit.com/og-image.png" />\n'
      '  <meta property="og:image:width" content="1200" />\n  <meta property="og:image:height" content="630" />\n')
    w('  <meta name="twitter:card" content="summary_large_image" />\n  <meta name="twitter:creator" content="@jamesxujohnson" />\n')
    w('  <meta name="twitter:title" content="%s" />\n' % esc(p['title']))
    w('  <meta name="twitter:description" content="%s" />\n' % esc(p['desc']))
    w('  <meta name="twitter:image" content="https://app.rpgstorytoolkit.com/og-image.png" />\n')
    w('  <link rel="preload" href="/fonts/jetbrains-mono-latin.woff2" as="font" type="font/woff2" crossorigin />\n')
    w('  <script type="application/ld+json">\n%s\n  </script>\n' % jsonld)
    w('  <style>\n%s\n%s  </style>\n</head>\n<body>\n' % (FONTS, CSS))
    w('''  <nav>
    <a class="nav-logo" href="/"><img src="/favicon.png" width="40" height="40" alt="" /><span>RPG Story<br>Toolkit</span></a>
    <div class="nav-links">
      <a href="/#how">How it works</a>
      <a href="/#engines">Engines</a>
      <a href="/#pricing">Pricing</a>
      <a href="/ai">AI assistants</a>
      <a href="%s" class="btn-signup">Open App →</a>
    </div>
  </nav>
  <main id="main">
''' % APP)
    # hero
    w('  <section class="pg-hero"><div class="pg-in">\n')
    w('    <div class="pg-crumb"><a href="/">RPG Story Toolkit</a> / %s</div>\n' % esc(p['nav']))
    w('    <div class="pg-kick">%s</div>\n' % esc(p['kick']))
    w('    <h1>%s</h1>\n' % p['h1'])
    w('    <p class="pg-lead">%s</p>\n' % p['lead'])
    w('    %s\n' % ctas())
    w('    <p class="pg-trust"><b>Free</b> desktop app · No account needed · Mac and Windows</p>\n')
    w('    %s\n' % img(shot, True))
    w('  </div></section>\n')
    if 'rows' in p:
        w('  <section class="pg-sec" id="compare"><div class="pg-in">\n')
        w('    <div class="pg-kick">Side by side</div>\n    <h2>%s <em>vs RPG Story Toolkit</em></h2>\n' % esc(p['compare']))
        w('    <table class="pg-cmp">\n      <thead><tr><th scope="col"></th><th scope="col">%s</th><th scope="col" class="us">RPG Story Toolkit</th></tr></thead>\n      <tbody>\n' % esc(p['compare']))
        for label, them, us in p['rows']:
            w('        <tr><th scope="row">%s</th><td>%s</td><td class="us">%s</td></tr>\n' % (esc(label), esc(them), esc(us)))
        w('      </tbody>\n    </table>\n')
        w('    <p class="pg-note">%s Something out of date? Tell us at <a href="mailto:hello@rpgstorytoolkit.com">hello@rpgstorytoolkit.com</a>.</p>\n' % esc(p['checked']))
        w('    <div class="pg-picks">\n')
        w('      <div class="pg-pick"><h3>%s is the better pick if</h3><p>%s</p></div>\n' % (esc(p['compare']), esc(p['pick_them'])))
        w('      <div class="pg-pick us"><h3>RPG Story Toolkit fits better if</h3><p>%s</p></div>\n' % esc(p['pick_us']))
        w('    </div>\n  </div></section>\n')
    if 'code' in p:
        w('  <section class="pg-sec" id="code"><div class="pg-in">\n')
        w('    <div class="pg-kick">In your game</div>\n    <h2>%s</h2>\n' % esc(p['code_title']))
        w('<pre class="pg-code" dir="ltr">%s</pre>\n' % p['code'])
        w('  </div></section>\n')
    if 'steps' in p:
        w('  <section class="pg-sec" id="how"><div class="pg-in">\n')
        w('    <div class="pg-kick">Set it up</div>\n    <h2>Three steps</h2>\n    <div class="pg-steps">\n')
        for i, (h, t) in enumerate(p['steps'], 1):
            w('      <div class="pg-step"><span class="pg-num">0%d</span><h3>%s</h3><p>%s</p></div>\n' % (i, esc(h), t))
        w('    </div>\n')
        if 'shot2' in p:
            w('    %s\n' % img(p['shot2'], False))
        w('  </div></section>\n')
    w('  <section class="pg-sec" id="details"><div class="pg-in">\n')
    w('    <div class="pg-kick">What you get</div>\n    <h2>%s</h2>\n    <div class="pg-grid">\n'
      % ('Built for game devs' if 'rows' in p else 'The details'))
    for h, t in p['details']:
        w('      <div class="pg-d"><h3>%s</h3><p>%s</p></div>\n' % (esc(h), t))
    w('    </div>\n  </div></section>\n')
    w('  <section class="pg-sec pg-faq" id="faq"><div class="pg-in">\n    <div class="pg-kick">FAQ</div>\n    <h2>Questions</h2>\n')
    for q, a in p['faq']:
        w('    <details><summary>%s</summary><p>%s</p></details>\n' % (esc(q), a))
    w('  </div></section>\n')
    w('  <section class="pg-sec" id="more"><div class="pg-in">\n    <div class="pg-kick">More</div>\n    <h2>Other engines and comparisons</h2>\n    <div class="pg-rel">\n')
    for q in others:
        w('      <a href="/%s">%s</a>\n' % (q['slug'], esc(q['nav'])))
    w('      <a href="/ai">AI assistants</a>\n      <a href="/">Everything else</a>\n    </div>\n  </div></section>\n')
    w('  <section class="pg-cta">\n    <h2>Write lore, stats and game data <em>your game can read</em></h2>\n')
    w('    <p>Free on Mac and Windows. Your project stays a folder of files on your computer.</p>\n')
    w('    %s\n  </section>\n  </main>\n' % ctas())
    w('''  <footer>
    <a class="footer-logo" href="/"><img src="/favicon.png" width="40" height="40" alt="" /><span>RPG Story Toolkit</span></a>
    <div class="footer-links">
%s      <a href="/ai">AI assistants</a>
      <a href="https://github.com/jamesxujohnson/rpgstorytoolkit" target="_blank" rel="noopener">GitHub</a>
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="%s">Open App</a>
      <button type="button" class="cookie-link" id="cookie-reopen">Cookies</button>
    </div>
    <div class="footer-copy">© 2026 RPG Story Toolkit</div>
  </footer>
''' % (''.join('      <a href="/%s">%s</a>\n' % (q['slug'], esc(q['nav'])) for q in PAGES if q['slug'] != slug), APP))
    w(TAIL)
    return ''.join(out)


TAIL = '''  <div class="cookie-bar" id="cookie-bar" role="dialog" aria-live="polite" aria-label="Cookies">
    <p>We use Google Analytics to see how people find and use the site, so we know what to improve. No ads, nothing sold. See our <a href="/privacy">privacy policy</a>.</p>
    <div class="cookie-actions">
      <button type="button" id="cookie-no">No thanks</button>
      <button type="button" id="cookie-yes" class="cookie-yes">Allow</button>
    </div>
  </div>
  <script>
    // Consent bar: same key and behaviour as the home page.
    (function () {
      var KEY = 'rpgst_consent';
      var bar = document.getElementById('cookie-bar');
      function choose(value) {
        try { localStorage.setItem(KEY, value); } catch (e) {}
        if (typeof gtag === 'function') {
          gtag('consent', 'update', { analytics_storage: value });
          gtag('event', 'consent_choice', { choice: value });
        }
        bar.style.display = 'none';
      }
      document.getElementById('cookie-yes').addEventListener('click', function () { choose('granted'); });
      document.getElementById('cookie-no').addEventListener('click', function () { choose('denied'); });
      document.getElementById('cookie-reopen').addEventListener('click', function () { bar.style.display = 'block'; });
      var s = null;
      try { s = localStorage.getItem(KEY); } catch (e) {}
      if (s !== 'granted' && s !== 'denied') setTimeout(function () { bar.style.display = 'block'; }, 1200);
    })();

    // Invite links (?ref=CODE) carry over to the app, like on the home page.
    (function () {
      var m = /[?&]ref=([A-Za-z0-9]{8})(?:&|#|$)/.exec(location.search);
      var code = m ? m[1].toUpperCase() : null;
      try { if (code) sessionStorage.setItem('rpgst_ref', code); else code = sessionStorage.getItem('rpgst_ref'); } catch (e) {}
      if (!code || !/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return;
      var links = document.querySelectorAll('a[href^="https://app.rpgstorytoolkit.com"]');
      for (var i = 0; i < links.length; i++) { var u = new URL(links[i].href); u.searchParams.set('ref', code); links[i].href = u.toString(); }
    })();

    // Conversion tracking: the same events as the home page (open_app, download_desktop, ...).
    (function () {
      function ev(name, params) { if (typeof gtag === 'function') gtag('event', name, params || {}); }
      function where(el) {
        var sec = el.closest('section, nav, footer');
        if (!sec) return 'page';
        return sec.id || (typeof sec.className === 'string' && sec.className.trim().split(/\\s+/)[0]) || sec.tagName.toLowerCase();
      }
      document.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('a') : null;
        if (!a) return;
        var href = a.getAttribute('href') || '';
        var page = location.pathname.replace(/^\\/|\\.html$/g, '');
        if (/\\.(dmg|exe)(\\?|$)/i.test(href)) ev('download_desktop', { link_location: where(a), platform: /\\.exe/i.test(href) ? 'windows' : 'mac', page: page });
        else if (/app\\.rpgstorytoolkit\\.com/.test(href)) ev('open_app', { link_location: where(a), link_text: (a.textContent || '').trim().slice(0, 40), page: page });
        else if (/github\\.com/.test(href)) ev('click_github', { link_location: where(a), page: page });
        else if (/^\\/ai(\\.html)?(#|$)/.test(href)) ev('click_ai', { link_location: where(a), page: page });
      }, true);
    })();
  </script>
</body>
</html>
'''


def update_sitemap(today, slugs):
    p = os.path.join(LANDING, 'sitemap.xml')
    xml = read(p)
    for slug in slugs:
        loc = '%s/%s' % (SITE, slug)
        block = ('  <url>\n    <loc>%s</loc>\n    <lastmod>%s</lastmod>\n    <changefreq>monthly</changefreq>\n'
                 '    <priority>0.7</priority>\n  </url>') % (loc, today)
        pat = re.compile(r'  <url>\s*<loc>%s</loc>.*?</url>' % re.escape(loc), re.S)
        xml = pat.sub(block, xml) if pat.search(xml) else xml.replace('</urlset>', block + '\n</urlset>')
    write(p, xml)


def update_llms():
    p = os.path.join(LANDING, 'llms.txt')
    txt = read(p)
    head = '## Engine guides and comparisons\n\n'
    section = head + ''.join('- [%s](%s/%s): %s\n' % (q['nav'], SITE, q['slug'], q['desc']) for q in PAGES)
    if head in txt:
        txt = re.sub(re.escape(head) + r'.*?(?=\n## |\Z)', section.rstrip('\n'), txt, flags=re.S)
        if not txt.endswith('\n'):
            txt += '\n'
    else:
        txt = txt.rstrip('\n') + '\n\n' + section
    write(p, txt)


def main(today=None):
    today = today or date.today().isoformat()
    changed = []
    for p in PAGES:
        path = os.path.join(LANDING, p['slug'] + '.html')
        new = page(p)
        old = read(path) if os.path.exists(path) else None
        if new != old:
            write(path, new)
            changed.append(p['slug'])
        print('%-28s %6d bytes%s' % (p['slug'] + '.html', len(new.encode('utf-8')), '  (changed)' if new != old else ''))
    if changed:
        update_sitemap(today, changed)
    update_llms()


if __name__ == '__main__':
    main()
