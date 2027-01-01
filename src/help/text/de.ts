import type { HelpArticleText } from "../helpContent";

const de: Record<string, HelpArticleText> = {
  documents: {
    title: "Dokumente",
    summary: "Schreib deine Geschichte, Lore, Quests und Designnotizen und ordne sie in Ordnern.",
    keywords: "schreiben geschichte lore kapitel ordner überschrift fett liste schwärzen spoiler markdown",
    blocks: [
      { p: "In Dokumenten leben die Texte deines Spiels: Kapitel, Quest-Entwürfe, Hintergrundgeschichten, Designnotizen. Jedes wird als Markdown-Datei in `documents/` gespeichert, damit auch deine Engine oder dein Team es lesen kann." },
      { h: "Anlegen und ordnen" },
      { steps: [
        "Klick auf **+** am Kopf **Dokumente** in der Seitenleiste, um eins anzulegen.",
        "Zieh Dokumente in Ordner, oder Rechtsklick → **In Ordner verschieben…**. Ordner lassen sich verschachteln.",
        "Doppelklick auf einen Namen (oder **F2**) zum Umbenennen.",
      ] },
      { h: "Schreiben" },
      { list: [
        "Die Werkzeugleiste hat Fett, Kursiv, Überschriften, Aufzählungen, nummerierte Listen und eine Trennlinie. Tippe `- ` oder `1. `, um eine Liste zu beginnen.",
        "Tippe `/`, um ein Wort mit einem Eintrag zu verknüpfen (siehe **Text mit Einträgen verknüpfen**).",
        "**Schwärzen** hält eine Passage aus deinem öffentlichen Wiki heraus; **Spoiler** zeigt sie verschwommen, bis Leser klicken. Deine eigenen Dateien behalten den echten Text.",
      ] },
      { tip: "Drück **Strg/⌘+K** und tippe, um alles zu finden: Dokumente, Tabellen, Einträge und Bedingungen per Name, und beliebige Wörter in deinen Dokumenten, Eintragstexten und Dialogzeilen. Ein Treffer öffnet sich genau an dieser Stelle." },
    ],
  },
  linking: {
    title: "Text mit Einträgen verknüpfen",
    summary: "Mach aus einem Namen in deinem Text einen lebendigen Link zu einer Figur, einem Ort oder Gegenstand.",
    keywords: "link chip erwähnung schrägstrich eintragsauswahl verweis",
    blocks: [
      { p: "Links verbinden deinen Text mit deinen Daten. Steht in einem Dokument „Aria“, kann es auf den Eintrag ARIA zeigen: Benennst du sie um, ändert sich jede Erwähnung, und deine Engine-Dateien enthalten den Link." },
      { steps: [
        "Tippe `/` in einem Dokument, der Beschreibung eines Eintrags, einer Bedingungszeile oder einer Textzelle.",
        "Fang an, einen Namen zu tippen. Mit **Tab** wechselst du die Tabelle, mit **Enter** verknüpfst du.",
        "Kein Treffer? Wähle **„…“ erstellen**, um den Eintrag sofort anzulegen.",
      ] },
      { p: "Du kannst auch Text markieren und **Strg/⌘+L** drücken (oder den Link-Knopf), um bereits Geschriebenes zu verknüpfen." },
      { p: "Klick auf einen Link-Chip zeigt eine Vorschau des Eintrags: öffnen, daneben öffnen, ändern oder Link entfernen. **Alt+Klick** öffnet ihn in einem zweiten Bereich." },
      { tip: "In den Engine-Dateien wird ein Link als Text, Position und Eintrags-ID gespeichert, damit dein Spiel Namen hervorheben oder einen Kodex-Eintrag öffnen kann." },
    ],
  },
  tables: {
    title: "Tabellen und Einträge",
    summary: "Halte strukturierte Spieldaten (Figuren, Gegenstände, Gegner, Quests) als Tabellen mit Einträgen.",
    keywords: "datenbank tabelle eintrag zeile spalte feld id werte gegenstände gegner tabellenkalkulation paste import google sheets excel csv",
    blocks: [
      { p: "Die **Datenbank** enthält deine Spieldaten. Eine Tabelle (Figuren, Gegenstände, Gegner…) hat Spalten, die du festlegst, und jede Zeile ist ein Eintrag mit einer **ID** wie `ARIA` oder `IRON_SWORD`. Dein Spiel sucht Einträge über diese ID, sie ändert sich also nie beim Umbenennen." },
      { h: "Eine Tabelle anlegen" },
      { steps: [
        "Klick auf **+** am Kopf **Datenbank**, um eine Tabelle anzulegen.",
        "Mit **Spalte** fügst du Felder hinzu: kurzer Text, langer Text, Zahl oder wahr/falsch. Kurze Textzellen können mit `/` Einträge verknüpfen.",
        "Mit **+ Eintrag** fügst du Zeilen hinzu. Tippe einen Namen und drück **Enter** für den nächsten; die ID entsteht aus dem Namen, bis du eine eigene eintippst.",
      ] },
      { h: "Damit arbeiten" },
      { list: [
        "**In Tabelle suchen** filtert nach jedem Wort; das **⋯** einer Spalte sortiert sie. Beides ändert die gespeicherte Reihenfolge nicht.",
        "**Spalten** (oder **⋯** → In dieser Tabelle ausblenden) räumt nur deine eigene Ansicht auf. Wiki, Datensatzseite und Spieldateien ändern sich nie.",
        "Zeig auf eine Zeile und klick auf **Öffnen** (oder **Strg/⌘+Enter** in einer Zelle) für eine ganze Seite mit allen Eigenschaften und einer formatierten Beschreibung.",
        "Beweg dich wie in einer Tabellenkalkulation: **Enter** oder **↓** geht eine Zeile nach unten, **Umschalt+Enter** oder **↑** nach oben, **Tab** zur nächsten Zelle, **Esc** verlässt die Zelle.",
        "Du kommst von Google Sheets oder Excel? Kopiere die Zeilen und füge sie in die Tabelle ein. Stehen in der ersten Zeile Spaltennamen, werden fehlende Spalten angelegt, und eine Zeile, deren **ID** es schon gibt, aktualisiert diesen Eintrag. Danach steht einige Sekunden lang **Rückgängig** bereit.",
        "Die Spalte **Medien** enthält Bilder, Sprites, Audio und 3D-Modelle jedes Eintrags.",
        "Zieh Zeilen, um sie umzusortieren; diese Reihenfolge gilt auch in deinen Engine-Dateien.",
      ] },
      { tip: "Jede Tabelle wird beim Speichern nach `tables/<tabelle>.json` geschrieben (plus alle Engine-Formate, die du eingeschaltet hast)." },
    ],
  },
  conditions: {
    title: "Bedingungen und Dialoge",
    summary: "Ordne Spielzustände (Akt, Stufe, Sprecher…) Zeilen, Werten oder Änderungen an Einträgen zu.",
    keywords: "dialog bedingung skript raster sprecher verzweigung zeilen quest-zustand",
    blocks: [
      { p: "Eine Bedingung beantwortet „Was passiert, wenn…?“. Du wählst die Felder (zum Beispiel **Stage** und **Interaction**), und jeder Eintrag liefert ein Ergebnis für eine Kombination: eine Textzeile, einen Wert oder eine Änderung an der Spalte eines Eintrags. **Dialogue** ist einfach eine Bedingung mit Sprecher." },
      { h: "Eine schreiben" },
      { steps: [
        "Öffne **Bedingungen** in der Seitenleiste und wähle eine aus, oder klick auf **+** für eine neue.",
        "Leg mit **Felder** fest, wovon die Einträge abhängen (Zahlen, Text, wahr/falsch oder ein Eintrag).",
        "In der Ansicht **Skript** schreibst du Zeilen wie in einem Drehbuch: **Enter** fügt die nächste Zeile mit demselben Sprecher hinzu, **Neuer Block** geht zur nächsten Szene.",
        "Wechsle zu **Raster**, um jeden Eintrag als Zeile zu sehen, eine Spalte pro Feld.",
      ] },
      { p: "Das **⋯**-Menü jeder Zeile ändert ihren Typ (Text, Wert oder Spalte eines Eintrags setzen) oder gibt ihr einen eigenen Sprecher und eigene Felder." },
      { tip: "Bedingungen werden als `conditions/<name>.json` gespeichert, nach Feldwerten verschachtelt, und können auch als Ink- oder Yarn-Skripte geschrieben werden." },
    ],
  },
  import: {
    title: "Vorhandene Dateien übernehmen",
    summary: "Importiere Notizen, Word-Dateien und Tabellen als Dokumente und Tabellen.",
    keywords: "importieren markdown obsidian notion google docs word docx csv excel xlsx json text ordner ablegen hochladen umziehen vorhandene notizen",
    blocks: [
      { p: "Öffne **Datei → Dateien importieren…** oder lege Dateien irgendwo im Fenster ab. Bevor etwas hinzugefügt wird, siehst du, was aus jeder Datei wird." },
      { h: "Was wird woraus" },
      { list: [
        "**Markdown**- (`.md`), **Text**- (`.txt`) und **Word**-Dateien (`.docx`) werden zu Dokumenten. Überschriften, Listen, Fett- und Kursivdruck bleiben.",
        "**CSV**-, **TSV**-, **Excel**- (`.xlsx`) und **JSON**-Dateien werden zu Tabellen: ein Eintrag pro Zeile, eine Eigenschaft pro Spalte. Jedes Blatt einer Excel-Datei wird eine eigene Tabelle.",
        "Bilder in einem Dokument werden nicht übernommen; ihr Name bleibt im Text, damit du siehst, wo sie waren.",
      ] },
      { h: "Einen ganzen Ordner übernehmen" },
      { steps: [
        "Lege den Ordner im Fenster ab (im Browser geht auch **Ordner auswählen**). Unterordner bleiben erhalten. Ein Obsidian-Vault funktioniert so, wie er ist.",
        "Importiere deine Tabellen zuerst oder zusammen mit den Notizen: Ein `[[Name]]` in einer Notiz wird zum Link, wenn genau ein Eintrag so heißt oder diese ID hat.",
        "Klicke auf **Importieren**. Danach steht einige Sekunden lang **Rückgängig** bereit.",
      ] },
      { tip: "Du importierst in eine vorhandene Tabelle? Eine Zeile, deren **ID** es schon gibt, aktualisiert diesen Eintrag, der Rest kommt dazu. Leere Zellen löschen nie etwas." },
    ],
  },
  assets: {
    title: "Medien, Sprites und 3D-Modelle",
    summary: "Häng Bilder, Spritesheets, Animationen, Audio und 3D-Modelle an Einträge.",
    keywords: "medien asset bild sprite spritesheet animation frames aseprite 3d modell gltf glb fbx vox audio hochladen",
    blocks: [
      { p: "Jede Datei kann zu einem Eintrag gehören: Porträts, Spritesheets, Sounds, 3D-Modelle. Lass Dateien auf die Seite eines Eintrags, seine **Medien**-Zelle oder den Medien-Browser fallen (Umschalter **Einträge / Medien** oben in einer Tabelle)." },
      { list: [
        "**Animationen:** nummerierte Frames (`walk1.png`, `walk2.png`…) laufen als eine Animation. Spritesheets werden am Namen (`_strip8`), an Aseprite- oder TexturePacker-JSON oder an den Lücken zwischen Frames erkannt.",
        "**3D-Modelle:** glTF/GLB, FBX, OBJ, COLLADA, STL, PLY und MagicaVoxel `.vox` mit Orbit, Clips und Drahtgitter in der Vorschau.",
        "Klick auf eine Datei für den großen Betrachter: Zoom, Abspielen, Raster einstellen, als Symbol des Eintrags setzen.",
      ] },
      { h: "In der Desktop-App" },
      { p: "Die Dateien eines Eintrags liegen in `assets/<tabelle>/<ID>/` in deinem Projektordner. Du kannst Dateien direkt im Finder oder Explorer in diese Ordner legen; die App erkennt neue, verschobene, umbenannte und gelöschte Dateien, wenn du zu ihr zurückkehrst." },
    ],
  },
  timeline: {
    title: "Zeitleiste",
    summary: "Leg deine Geschichte in Reihenfolge an: Abschnitte mit Dokumenten oder eine Linie zum Ziehen.",
    keywords: "zeitleiste reihenfolge kapitel akte abschnitte gantt linie ablauf",
    blocks: [
      { p: "Öffne sie über **Werkzeuge → Zeitleiste öffnen**. Oben wechselst du zwischen zwei Layouts." },
      { list: [
        "**Abschnitte:** Karten in Reihenfolge (Akte, Kapitel, Tage). Mit dem **+** eines Abschnitts fügst du Dokumente, Einträge oder ein Titelbild hinzu, mit **⋯** benennst du ihn um, fügst einen ein oder entfernst ihn. Zieh Dokumente zwischen Abschnitten.",
        "**Linie:** eine freie Linie, auf der Dokumente Balken sind, die du ziehen und strecken kannst, und Einträge Punkte oder Spannen. Nutze **Dokument hinzufügen** / **Datensatz hinzufügen** und klick auf die Stelle der Linie.",
      ] },
      { tip: "In der Desktop-App öffnet sich die Zeitleiste in einem eigenen Fenster, das du auf einen zweiten Bildschirm legen kannst." },
    ],
  },
  worldmap: {
    title: "Weltkarte",
    summary: "Bring die Karte deiner Welt in die App und pinne Dokumente, Einträge und Beschriftungen darauf.",
    keywords: "karte pins regionen nebel des krieges spieleransicht messen maßstab reise beschriftungen",
    blocks: [
      { p: "Öffne sie über **Werkzeuge → Weltkarte öffnen**. Eine Karte gehört zu einem Eintrag (deine Welt, eine Stadt, ein Dungeon), daher kann eine Stadt, die auf der Weltkarte gepinnt ist, ihre eigene Karte öffnen." },
      { steps: [
        "Gib ihr ein Bild (ablegen, einfügen oder auswählen) oder starte mit leerem **Pergament**, einer **Seekarte** oder einem **Raster**. Dann benennen oder einen Datensatz wählen und **Karte erstellen**.",
        "Wähle ein Werkzeug: **Dokument-Pin (D)**, **Eintrags-Pin (R)**, **Text (T)** oder **Messen (M)**, und klick auf die Karte.",
        "Rechtsklick auf einen Pin für Symbol, Farbe, eine private Notiz oder um ihn vor Spielern zu verbergen.",
      ] },
      { list: [
        "**Miss** eine Route und dann **Maßstab aus dieser Linie setzen**, um Entfernungen und Reisezeiten zu bekommen.",
        "**Ansicht → Spieleransicht** verbirgt geheime Pins; mit **Nebel des Krieges** deckst du Gebiete auf, während die Spieler erkunden.",
        "**Pins (P)** listet alles auf der Karte auf; klick auf einen, um hinzufliegen.",
      ] },
    ],
  },
  wiki: {
    title: "Öffentliches Wiki",
    summary: "Veröffentliche ausgewählte Dokumente und Tabellen als Website, die deine Spieler lesen können.",
    keywords: "wiki veröffentlichen website teilen fandom schwärzen spoiler seo layout design",
    blocks: [
      { p: "Mach aus deiner Lore ein Fan-Wiki unter `app.rpgstorytoolkit.com/<dein-name>`, mit Suche, Eintragsseiten, Rückverweisen und deiner Karte. Es aktualisiert sich bei jedem Speichern." },
      { steps: [
        "**Datei → Als Wiki veröffentlichen…**.",
        "Hak die Dokumente und Tabellen an, die rein sollen, und wähle Adresse, Layout, Farben und ein Titelbild.",
        "Drück **Als Besucher ansehen**, um es zu prüfen, und dann **Veröffentlichen**.",
      ] },
      { list: [
        "Im Editor **geschwärzter** Text erreicht das Wiki nie; **Spoiler** erscheint verschwommen, bis man klickt.",
        "Der Weltkugel-Knopf an einer Spalte oder Eigenschaft zeigt, schwärzt oder verbirgt sie im Wiki (zum Beispiel die Lebenspunkte eines Bosses).",
        "Als geheim markierte Karten-Pins und Pin-Notizen erreichen das Wiki nie.",
      ] },
      { tip: "Zum Veröffentlichen brauchst du Pro. In der Desktop-App wird das Wiki aus deiner synchronisierten Webkopie veröffentlicht." },
    ],
  },
  sync: {
    title: "Desktop, Web und Synchronisierung",
    summary: "Wo dein Projekt liegt, wie Sicherungen funktionieren und wie Desktop und Web synchronisieren.",
    keywords: "sync synchronisieren desktop web sicherung wiederherstellen offline ordner pro zusammenführen konflikt",
    blocks: [
      { p: "Die **Desktop-App** speichert jedes Projekt in einem Ordner auf deinem Computer und schreibt dort bei jedem Speichern normale Spieldateien. Sie ist kostenlos und funktioniert offline. Die **Web-App** speichert Projekte in deinem Konto." },
      { p: "Mit Pro kannst du ein Desktop-Projekt mit dem Web verbinden: Die **Sync-Pille** in der oberen Leiste zeigt den Stand und öffnet „Wo dieses Projekt liegt“." },
      { list: [
        "**Jetzt synchronisieren** führt beide Seiten Stück für Stück zusammen. Wurde dasselbe an beiden Orten geändert, bleiben beide Versionen erhalten und du wählst unter **Prüfen** eine aus.",
        "**Auto** synchronisiert ein paar Sekunden nach jedem Speichern.",
        "Vor jedem Zusammenführen oder Herunterladen wird gesichert. **Datei → Sicherung wiederherstellen…** holt eine zurück.",
        "Ist dasselbe Projekt an zwei Orten offen, bearbeitet einer und der andere folgt.",
      ] },
    ],
  },
  ai: {
    title: "Deine KI verbinden",
    summary: "Lass Claude, ChatGPT, Cursor und andere KI-Apps dein Projekt lesen und bearbeiten.",
    keywords: "ki ai mcp claude chatgpt cursor assistent agent verbinden",
    blocks: [
      { p: "Dein KI-Assistent kann deine Dokumente und Tabellen lesen und genauso bearbeiten wie du: Einträge anlegen, Namen verknüpfen, Dialoge schreiben. Änderungen erscheinen sofort in der App." },
      { steps: [
        "Klick auf **Deine KI verbinden** am Ende der oberen Leiste.",
        "Wähle **Claude**, **ChatGPT** oder **Cursor, Claude Code und mehr** und folge den angezeigten Schritten.",
        "Frag deinen Assistenten etwas wie „Liste die Figuren in meinem Projekt auf“, um zu prüfen, ob es klappt.",
      ] },
      { list: [
        "**Desktop:** kostenlos. Claude Desktop installiert mit einem Klick eine Erweiterung, die mit deinen lokalen Projekten arbeitet.",
        "**Web:** Kostenlose Konten haben 50 KI-Anfragen pro Monat (jede Abfrage oder Änderung zählt als eine); mit Pro gibt es kein Limit. Füg die im Menü angezeigte Connector-Adresse in deiner KI-App hinzu und melde dich an.",
        "Bevor die KI etwas ändert, wird eine Sicherung des Projekts gespeichert.",
      ] },
    ],
  },
  shortcuts: {
    title: "Tastenkürzel",
    summary: "Die Tasten, die am meisten Zeit sparen.",
    keywords: "tastatur tastenkürzel tasten shortcuts",
    blocks: [
      { list: [
        "**Strg/⌘+K:** Namen und alles Geschriebene durchsuchen",
        "**Strg/⌘+Umschalt+F:** markierten Text im ganzen Projekt suchen",
        "**Strg/⌘+\\:** etwas neben der aktuellen Seite öffnen",
        "**Alt+Klick** auf ein Element der Seitenleiste oder einen Link: daneben öffnen",
        "**/**: beim Tippen einen Eintrag verknüpfen",
        "**Strg/⌘+L:** den markierten Text verknüpfen",
        "**Strg/⌘+B / I:** fett / kursiv",
        "**Strg/⌘+Umschalt+X:** die Auswahl schwärzen",
        "**F2:** das markierte Element der Seitenleiste umbenennen",
        "**Strg/⌘+S:** jetzt speichern",
        "**F1:** dieses Hilfecenter",
        "Weltkarte: **D** Dokument-Pin, **R** Eintrags-Pin, **T** Text, **M** Messen, **P** Pins, **V** Spieleransicht, **F** einpassen",
      ] },
    ],
  },

  "engine-overview": {
    title: "Wie dein Spiel dein Projekt liest",
    summary: "Wo die Dateien landen, welche Formate du wählst und die Regeln, die alles sicher halten.",
    keywords: "engine dateien export formate ordner json csv zip spieldateien einrichten",
    blocks: [
      { p: "Alles, was du schreibst, wird als normale Dateien gespeichert, die deine Engine lesen kann: Tabellen als Daten, Bedingungen als Dialogdaten, Dokumente als Markdown, Medien als normale Dateien. Du schreibst weiter in RPG Story Toolkit; dein Spiel liest das Ergebnis." },
      { h: "1. Formate wählen" },
      { p: "Öffne **Datei → Engine-Dateien…** und klick auf deine Engine. Die passenden Formate haken sich selbst an (JSON und Markdown gibt es immer). Jedes zusätzliche Format bekommt einen eigenen Ordner, etwa `godot/` oder `unity/`." },
      { h: "2. Die Dateien dorthin legen, wo dein Spiel sie sieht" },
      { list: [
        "**Desktop:** Dein Projekt ist ein Ordner, der bei jedem Speichern neu geschrieben wird. Leg ihn in dein Spielprojekt (zum Beispiel `res://story` in Godot oder `Assets/Story` in Unity), dann übernimmt die Engine Änderungen, während du arbeitest.",
        "**Web:** Nutze **ZIP herunterladen** im selben Dialog (oder **Datei → Exportieren → Engine-Dateien**) und entpack es in dein Spielprojekt.",
      ] },
      { h: "3. Einträge über die ID lesen" },
      { p: "Such Einträge über ihre **ID** (`ARIA`, `IRON_SWORD`), nie über den Namen. IDs bleiben gleich, wenn du eine Figur umbenennst." },
      { tip: "Bearbeite in der App, nicht in den erzeugten Dateien: Sie werden bei jedem Speichern neu geschrieben. Wurde eine Datei außerhalb der App geändert, wird sie vor dem Ersetzen nach `.evenstory/backups/engine-edits/` kopiert. Die RPG-Maker-Datenbank ist die Ausnahme: Sie synchronisiert in beide Richtungen." },
    ],
  },
  godot: {
    title: "Godot",
    summary: "Lade Tabellen und Bedingungen als typisierte Godot-Ressourcen (.tres).",
    keywords: "godot gdscript tres ressource res://",
    blocks: [
      { steps: [
        "**Datei → Engine-Dateien…** → klick auf **Godot**. Das schaltet das Godot-Format ein.",
        "Desktop: Leg dein Projekt in deinem Godot-Projektordner an (oder verschieb es dorthin), zum Beispiel `my_game/story/`. Web: Entpack den Download dort.",
        "Godot importiert `story/godot/rpgst_table.gd` und `rpgst_condition.gd`, die die Klassen `RpgstTable` und `RpgstCondition` bereitstellen.",
        "Lade eine Tabelle und lies einen Eintrag über die ID:",
      ] },
      { code: "godotTable" },
      { p: "Bedingungen (auch Dialogue) funktionieren genauso. `lookup` nimmt die Eintrags-ID des Sprechers und dann den Wert jedes Felds:" },
      { code: "godotCondition" },
      { p: "Lieber reine Daten? Die JSON-Dateien funktionieren in Godot auch:" },
      { code: "godotJson" },
      { tip: "Tabellen in Ordnern behalten ihren Ordner: Eine Tabelle Locations im Ordner World ist `godot/tables/world/locations.tres`. Godot lädt eine Ressource neu, wenn sich die Datei beim Speichern ändert." },
    ],
  },
  unity: {
    title: "Unity",
    summary: "Zieh Tabellen und Bedingungen als ScriptableObject-Assets in den Inspector.",
    keywords: "unity c# csharp scriptableobject asset inspector",
    blocks: [
      { steps: [
        "**Datei → Engine-Dateien…** → klick auf **Unity**. Das schaltet das Unity-Format ein.",
        "Desktop: Leg deinen Projektordner in den Ordner `Assets` deines Unity-Projekts, zum Beispiel `Assets/Story`. Web: Entpack den Download dort.",
        "Unity kompiliert `Story/unity/RpgstTable.cs` und `RpgstCondition.cs` (Namespace `RpgStoryToolkit`).",
        "Füg einem Skript ein öffentliches Feld `RpgstTable` oder `RpgstCondition` hinzu und zieh ein `.asset` aus `Story/unity/Tables` oder `Story/unity/Conditions` darauf.",
      ] },
      { code: "unity" },
      { list: [
        "`Get`, `GetInt`, `GetFloat` und `GetBool` lesen eine Spalte über ihren Namen.",
        "`Find(...)` auf einer Bedingung nimmt die Eintrags-ID des Sprechers, dann den Wert jedes Felds, und gibt alle passenden Einträge zurück (`kind`, `value` und bei Spalten-Ergebnissen `collection`, `record`, `field`).",
      ] },
      { tip: "Unity importiert die Assets neu, wenn du nach dem Speichern zurück in den Editor wechselst." },
    ],
  },
  unreal: {
    title: "Unreal Engine",
    summary: "Importiere Tabellen als DataTables aus CSV.",
    keywords: "unreal ue5 datatable csv struct blueprint c++",
    blocks: [
      { steps: [
        "**Datei → Engine-Dateien…** → klick auf **Unreal**. Das schaltet CSV ein.",
        "Leg in Unreal eine Struktur an (Blueprint-**Structure** oder ein C++-Struct auf Basis von `FTableRowBase`) mit einem Feld pro benötigter Spalte, benannt wie die Spalte (`Name`, `Role`…). Lass `ID` weg.",
        "Zieh `csv/tables/characters.csv` in den Content Browser und wähle **DataTable** und deine Struktur.",
        "Die erste Spalte, **ID**, wird zum Zeilennamen, du suchst Zeilen also über die ID.",
      ] },
      { code: "unrealBlueprint" },
      { code: "unrealCpp" },
      { p: "Wenn die App neue Daten speichert: Rechtsklick auf die DataTable → **Reimport**. Damit das von selbst passiert, schalte **Auto Reimport** in den Editor-Einstellungen ein und lass deinen Projektordner im Unreal-Projekt." },
      { tip: "Spalten, die deine Struktur nicht hat, werden mit einer Warnung übersprungen, du brauchst also nur die Felder, die dein Spiel nutzt. Die Spalten `_icon` und `_links` gibt es nur, wenn ein Eintrag ein Symbol oder einen verknüpften Namen hat." },
    ],
  },
  gamemaker: {
    title: "GameMaker",
    summary: "Lies die JSON-Dateien als eingebundene Dateien.",
    keywords: "gamemaker gml json included files datafiles",
    blocks: [
      { steps: [
        "JSON ist standardmäßig an, du musst nichts einschalten.",
        "Leg deinen Projektordner in den Ordner `datafiles` des GameMaker-Projekts (zum Beispiel `datafiles/story`), damit die Dateien als **Included Files** mitkommen. Web: Entpack den Download dort.",
        "Lade eine Datei mit `buffer_load` und `json_parse`:",
      ] },
      { code: "gamemaker" },
      { tip: "Spaltennamen werden zu Struct-Feldern, `_c.Name` funktioniert also. Für Namen mit Leerzeichen nimm `[$ \"…\"]`." },
    ],
  },
  rpgmaker: {
    title: "RPG Maker MZ / MV",
    summary: "Synchronisiere Tabellen direkt in deine RPG-Maker-Datenbank oder lade alles mit einem Plugin.",
    keywords: "rpg maker mz mv datenbank akteure gegenstände waffen rüstungen gegner plugin notiz-tags",
    blocks: [
      { h: "Option A: mit der RPG-Maker-Datenbank synchronisieren (Desktop)" },
      { steps: [
        "**Datei → Engine-Dateien…** → klick auf **RPG Maker**.",
        "Wähle unter **RPG-Maker-Datenbank**, welche Tabelle in welche Datei kommt (Figuren → Actors, Gegenstände → Items…).",
        "Klick bei **Synchronisiert mit** auf **Ändern…** und wähle deinen RPG-Maker-Projektordner.",
        "Speichern. Deine Einträge erscheinen in der RPG-Maker-Datenbank. Name, Beschreibung, Preis, Symbol und Werte landen in RPG Makers eigenen Feldern, andere Spalten werden zu Notiz-Tags.",
      ] },
      { code: "rpgmakerNote" },
      { list: [
        "Es funktioniert in beide Richtungen: Änderungen in der RPG-Maker-Datenbank kommen in deine Tabellen zurück.",
        "Einträge, die du selbst in RPG Maker angelegt hast, werden nie angefasst. **Übernehmen** importiert sie als Einträge.",
        "Der RPG-Maker-Editor hält seine eigene Kopie, also schließ das Projekt in RPG Maker und öffne es neu, nachdem du hier gespeichert hast.",
        "Halte dein Story-Projekt **außerhalb** des RPG-Maker-Projektordners: Die Bereitstellung kopiert diesen ganzen Ordner ins Spiel.",
      ] },
      { h: "Option B: das Plugin RPGST_Data" },
      { steps: [
        "Hak **RPG Maker** bei den Datenformaten an.",
        "Kopier `rpgmaker/RPGST_Data.js` in den Ordner `js/plugins` deines Spiels und schalte es im Plugin-Manager ein.",
        "Setz seinen Parameter **Data folder** auf den Ort des Ordners `rpgmaker`, relativ zu deinem Spielordner.",
        "Nutze `$rpgst` in Skripten, Skriptaufrufen und bedingten Verzweigungen:",
      ] },
      { code: "rpgmakerScript" },
    ],
  },
  ink: {
    title: "Ink",
    summary: "Schreib Bedingungen als ink-Skripte, ein Knot pro Szene.",
    keywords: "ink inky inkle erzählung skript knot",
    blocks: [
      { steps: [
        "**Datei → Engine-Dateien…** → hak **Ink** bei den Dialogskripten an.",
        "Jede Bedingung wird zu `ink/<bedingung>.ink`, mit einem Knot pro Szene, benannt nach ihren Feldwerten.",
        "Öffne sie in Inky oder füg sie deinem ink-Projekt hinzu (zum Beispiel mit der ink-Integration für Unity).",
      ] },
      { code: "inkFile" },
      { p: "Spring im Spielcode zum Knot einer Szene und lies die Zeilen; die Eintrags-ID des Sprechers steht in den Tags:" },
      { code: "inkRuntime" },
      { list: [
        "Wert-Ergebnisse sind Zeilen mit dem Tag `#kind:value`; Änderungen an Einträgen tragen `#kind:column` mit Tabelle, Eintrag und Feld.",
        "Links auf Einträge werden in ink zu reinem Text.",
      ] },
    ],
  },
  yarn: {
    title: "Yarn Spinner",
    summary: "Schreib Bedingungen als Yarn-Skripte, ein Node pro Szene.",
    keywords: "yarn spinner yarnspinner dialog node unity godot",
    blocks: [
      { steps: [
        "**Datei → Engine-Dateien…** → hak **Yarn** bei den Dialogskripten an.",
        "Jede Bedingung wird zu `yarn/<bedingung>.yarn`, mit einem Node pro Szene, betitelt nach ihren Feldwerten.",
        "Füg die Dateien deinem **Yarn Project** hinzu (der Ordner liegt in deinem Unity- oder Godot-Projekt).",
      ] },
      { code: "yarnFile" },
      { p: "Starte eine Szene über den Titel ihres Nodes. Wert- und Eintragsänderungs-Ergebnisse sind die Befehle `<<rpgst_value>>` und `<<rpgst_set>>`; füg Handler für die hinzu, die du nutzt:" },
      { code: "yarnUnity" },
      { tip: "Zeilen werden als `Speaker: text #speaker:RECORD_ID` geschrieben. Links auf Einträge werden in Yarn zu reinem Text." },
    ],
  },
  json: {
    title: "JSON (jede Engine)",
    summary: "Die reinen JSON- und Markdown-Dateien, die jedes Projekt schreibt, für eigene Engines und Tools.",
    keywords: "json markdown eigene engine format schema tabellen bedingungen dokumente defold bevy love2d phaser",
    blocks: [
      { p: "Jedes Projekt schreibt sie standardmäßig, also kann jede Engine und jedes Tool, das JSON liest, deine Daten nutzen (Defold, Bevy, LÖVE, Phaser, deine eigene Engine…)." },
      { list: [
        "`tables/<tabelle>.json`: ein Array von Einträgen, ein Objekt pro Eintrag, mit dem Spaltennamen als Schlüssel.",
        "`conditions/<bedingung>.json`: `fields` (in Reihenfolge, `subject` zuerst, wenn Einträge einen Sprecher haben) und `results`, nach dem Wert jedes Felds verschachtelt bis zu einer Liste von Ergebnissen.",
        "`documents/<dok>.md`: Markdown, mit Links auf Einträge als `[text](../tables/<tabelle>.json#ID)`.",
        "`assets/<tabelle>/<ID>/…`: die Dateien jedes Eintrags.",
      ] },
      { code: "jsonTable" },
      { code: "jsonCondition" },
      { p: "Ein Ergebnis hat ein `kind`: `text` (eine Zeile), `value` (ein typisierter Wert) oder `column` (setze `record.field` auf `value`). Text mit Links auf Einträge hat eine Liste `links` mit Position und Eintrags-ID jedes Links." },
    ],
  },
};

export default de;
