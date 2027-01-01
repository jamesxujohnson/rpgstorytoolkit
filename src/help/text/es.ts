import type { HelpArticleText } from "../helpContent";

const es: Record<string, HelpArticleText> = {
  documents: {
    title: "Documentos",
    summary: "Escribe tu historia, lore, misiones y notas de diseño, y organízalos en carpetas.",
    keywords: "escribir historia lore capítulo carpeta título negrita lista ocultar spoiler markdown",
    blocks: [
      { p: "Los documentos son donde viven las palabras de tu juego: capítulos, esquemas de misiones, trasfondos de personajes, notas de diseño. Cada uno se guarda como archivo Markdown en `documents/`, así tu motor o tu equipo también pueden leerlo." },
      { h: "Crear y organizar" },
      { steps: [
        "Haz clic en **+** en la cabecera **Documentos** de la barra lateral para añadir uno.",
        "Arrastra documentos a carpetas, o clic derecho → **Mover a carpeta…**. Las carpetas pueden anidarse.",
        "Haz doble clic en un nombre (o pulsa **F2**) para renombrarlo.",
      ] },
      { h: "Escribir" },
      { list: [
        "La barra de herramientas tiene negrita, cursiva, títulos, listas con viñetas y numeradas, y un separador. Escribe `- ` o `1. ` para empezar una lista.",
        "Escribe `/` para enlazar una palabra a un registro (consulta **Enlazar texto a registros**).",
        "**Ocultar** quita un pasaje de tu wiki pública; **Spoiler** lo difumina hasta que el lector hace clic. Tus propios archivos conservan el texto real.",
      ] },
      { tip: "Pulsa **Ctrl/⌘+K** y escribe para encontrar lo que sea: documentos, tablas, registros y condiciones por su nombre, y cualquier palabra dentro de tus documentos, el texto de los registros y las líneas de diálogo. Al abrir un resultado vas a ese punto exacto." },
    ],
  },
  linking: {
    title: "Enlazar texto a registros",
    summary: "Convierte un nombre de tu texto en un enlace vivo a un personaje, lugar u objeto.",
    keywords: "enlace chip mención barra selector de registros referencia",
    blocks: [
      { p: "Los enlaces unen tu escritura con tus datos. Cuando un documento dice «Aria», puede apuntar al registro ARIA: al renombrarla se actualizan todas las menciones, y tus archivos del motor llevan el enlace." },
      { steps: [
        "Escribe `/` en un documento, la descripción de un registro, una línea de condición o una celda de texto.",
        "Empieza a escribir un nombre. Usa **Tab** para cambiar de tabla y **Enter** para enlazar.",
        "¿No hay coincidencia? Elige **Crear «…»** para crear el registro al momento.",
      ] },
      { p: "También puedes seleccionar texto y pulsar **Ctrl/⌘+L** (o el botón de enlace) para enlazar lo que ya está escrito." },
      { p: "Haz clic en un chip de enlace para ver el registro, abrirlo, abrirlo al lado, cambiarlo o desenlazarlo. **Alt+clic** lo abre en un segundo panel." },
      { tip: "En los archivos del motor, un enlace se guarda como el texto, su posición y el ID del registro, para que tu juego pueda resaltar nombres o abrir una entrada del códice." },
    ],
  },
  tables: {
    title: "Tablas y registros",
    summary: "Guarda datos estructurados del juego (personajes, objetos, enemigos, misiones) como tablas de registros.",
    keywords: "base de datos tabla registro fila columna campo id estadísticas objetos enemigos hoja de cálculo paste import google sheets excel csv",
    blocks: [
      { p: "La **Base de datos** guarda los datos de tu juego. Una tabla (Personajes, Objetos, Enemigos…) tiene las columnas que definas, y cada fila es un registro con un **ID** como `ARIA` o `IRON_SWORD`. Tu juego busca los registros por ese ID, así que nunca cambia al renombrar algo." },
      { h: "Crear una tabla" },
      { steps: [
        "Haz clic en **+** en la cabecera **Base de datos** para añadir una tabla.",
        "Usa **Columna** para añadir campos: texto corto, texto largo, número o verdadero/falso. Las celdas de texto corto pueden enlazar registros con `/`.",
        "Usa **+ Registro** para añadir filas. Escribe un nombre y pulsa **Intro** para el siguiente; el ID sale del nombre hasta que escribas el tuyo.",
      ] },
      { h: "Trabajar con ella" },
      { list: [
        "**Buscar en la tabla** filtra por cualquier palabra; el **⋯** de una columna la ordena. Ninguno cambia el orden guardado.",
        "**Columnas** (o **⋯** → Ocultar en esta tabla) ordena solo tu vista. Nunca cambia la wiki, la página del registro ni los archivos del juego.",
        "Pasa el ratón por una fila y pulsa **Abrir** (o **Ctrl/⌘+Intro** en una celda) para una página completa con todas las propiedades y una descripción enriquecida.",
        "Muévete como en una hoja de cálculo: **Intro** o **↓** baja una fila, **Mayús+Intro** o **↑** sube, **Tab** pasa a la celda siguiente y **Esc** sale de la celda.",
        "¿Vienes de Google Sheets o Excel? Copia las filas y pégalas en la tabla. Si la primera fila tiene los nombres de las columnas, se crean las que falten, y una fila cuyo **ID** ya existe actualiza ese registro. **Deshacer** aparece unos segundos después.",
        "La columna **Recursos** guarda las imágenes, sprites, audio y modelos 3D de cada registro.",
        "Arrastra filas para reordenarlas; ese es el orden en tus archivos del motor.",
      ] },
      { tip: "Cada tabla se escribe en `tables/<tabla>.json` al guardar (más los formatos de motor que hayas activado)." },
    ],
  },
  conditions: {
    title: "Condiciones y diálogo",
    summary: "Relaciona el estado del juego (acto, fase, hablante…) con líneas, valores o cambios en registros.",
    keywords: "diálogo condición guion cuadrícula hablante ramificación líneas estado de misión",
    blocks: [
      { p: "Una condición responde a «¿qué pasa cuando…?». Eliges los campos (por ejemplo **Stage** e **Interaction**) y cada entrada da un resultado para una combinación: una línea de texto, un valor o un cambio en la columna de un registro. **Dialogue** es simplemente una condición con hablante." },
      { h: "Escribir una" },
      { steps: [
        "Abre **Condiciones** en la barra lateral y elige una, o haz clic en **+** para crear otra.",
        "Usa **Campos** para indicar de qué dependen las entradas (números, texto, verdadero/falso o un registro).",
        "En la vista **Guion**, escribe líneas como en un guion: **Enter** añade la siguiente línea con el mismo hablante, **Nuevo bloque** pasa a la siguiente escena.",
        "Cambia a **Cuadrícula** para ver cada entrada como una fila, con una columna por campo.",
      ] },
      { p: "El menú **⋯** de cada línea cambia su tipo (Texto, Valor o Fijar la columna de un registro) o le da su propio hablante y campos." },
      { tip: "Las condiciones se guardan como `conditions/<nombre>.json`, anidadas por valor de campo, y también pueden escribirse como guiones Ink o Yarn." },
    ],
  },
  import: {
    title: "Trae los archivos que ya tienes",
    summary: "Importa notas, archivos de Word y hojas de cálculo como documentos y tablas.",
    keywords: "importar markdown obsidian notion google docs word docx csv excel xlsx json texto carpeta soltar subir mover notas existentes",
    blocks: [
      { p: "Abre **Archivo → Importar archivos…** o suelta archivos en cualquier parte de la ventana. Antes de añadir nada, ves en qué se convierte cada archivo." },
      { h: "Qué se convierte en qué" },
      { list: [
        "Los archivos **Markdown** (`.md`), de **texto** (`.txt`) y de **Word** (`.docx`) pasan a ser documentos. Se conservan títulos, listas, negritas y cursivas.",
        "Los archivos **CSV**, **TSV**, **Excel** (`.xlsx`) y **JSON** pasan a ser tablas: un registro por fila y una propiedad por columna. Cada hoja de un archivo de Excel es una tabla.",
        "Las imágenes de un documento no se importan; su nombre se queda en el texto para que veas dónde estaban.",
      ] },
      { h: "Trae una carpeta entera" },
      { steps: [
        "Suelta la carpeta en la ventana (en el navegador también puedes pulsar **Elegir una carpeta**). Se conservan sus subcarpetas. Una bóveda de Obsidian funciona tal cual.",
        "Importa tus hojas de cálculo antes o junto con tus notas: un `[[Nombre]]` en una nota se convierte en enlace cuando un único registro tiene ese nombre o ID.",
        "Pulsa **Importar**. **Deshacer** aparece unos segundos después.",
      ] },
      { tip: "¿Importas a una tabla que ya tienes? Una fila cuyo **ID** ya existe actualiza ese registro y las demás se añaden. Las celdas vacías nunca borran nada." },
    ],
  },
  assets: {
    title: "Recursos, sprites y modelos 3D",
    summary: "Adjunta imágenes, hojas de sprites, animaciones, audio y modelos 3D a los registros.",
    keywords: "recurso imagen sprite hoja animación fotogramas aseprite 3d modelo gltf glb fbx vox audio subir",
    blocks: [
      { p: "Cualquier archivo puede pertenecer a un registro: retratos, hojas de sprites, sonidos, modelos 3D. Suelta archivos en la página de un registro, en su celda **Recursos** o en el explorador de recursos (interruptor **Registros / Recursos** arriba de una tabla)." },
      { list: [
        "**Animaciones:** los fotogramas numerados (`walk1.png`, `walk2.png`…) se reproducen como una sola animación. Las hojas de sprites se detectan por el nombre (`_strip8`), por el JSON de Aseprite o TexturePacker, o por los huecos entre fotogramas.",
        "**Modelos 3D:** glTF/GLB, FBX, OBJ, COLLADA, STL, PLY y MagicaVoxel `.vox` se previsualizan con órbita, clips y modo alambre.",
        "Haz clic en cualquier archivo para el visor completo: zoom, reproducir, definir la cuadrícula, usarlo como icono del registro.",
      ] },
      { h: "En el escritorio" },
      { p: "Los archivos de un registro están en `assets/<tabla>/<ID>/` dentro de la carpeta del proyecto. Puedes soltar archivos directamente en esas carpetas desde Finder o el Explorador; la app detecta archivos nuevos, movidos, renombrados y borrados cuando vuelves a ella." },
    ],
  },
  timeline: {
    title: "Línea de tiempo",
    summary: "Ordena tu historia: secciones de documentos, o una línea que puedes arrastrar.",
    keywords: "línea de tiempo orden capítulos actos secciones gantt línea secuencia",
    blocks: [
      { p: "Ábrela desde **Herramientas → Abrir la línea de tiempo**. Tiene dos diseños que se cambian arriba." },
      { list: [
        "**Secciones:** tarjetas en orden (actos, capítulos, días). Usa el **+** de una sección para añadir documentos, registros o una portada, y **⋯** para renombrarla, insertar o quitarla. Arrastra documentos entre secciones.",
        "**Línea:** una línea libre donde los documentos son barras que puedes arrastrar y estirar, y los registros son puntos o tramos. Usa **Añadir documento** / **Añadir registro** y haz clic en la línea donde va.",
      ] },
      { tip: "En el escritorio la línea de tiempo se abre en su propia ventana, así puedes tenerla en una segunda pantalla." },
    ],
  },
  worldmap: {
    title: "Mapa del mundo",
    summary: "Pon el mapa de tu mundo en la app y fija documentos, registros y etiquetas en él.",
    keywords: "mapa pines regiones niebla de guerra vista de jugadores medir escala viaje etiquetas",
    blocks: [
      { p: "Ábrelo desde **Herramientas → Abrir el mapa del mundo**. Un mapa pertenece a un registro (tu mundo, una ciudad, una mazmorra), así que una ciudad fijada en el mapa del mundo puede abrir su propio mapa." },
      { steps: [
        "Dale una imagen (suéltala, pégala o elígela) o empieza con un **pergamino**, una **carta náutica** o una **cuadrícula** en blanco. Luego ponle nombre o elige un registro y pulsa **Crear mapa**.",
        "Elige una herramienta: **Pin de documento (D)**, **Pin de registro (R)**, **Texto (T)** o **Medir (M)**, y haz clic en el mapa.",
        "Clic derecho en un pin para su icono, color, una nota privada u ocultarlo a los jugadores.",
      ] },
      { list: [
        "**Mide** una ruta y luego **Fijar escala con esta línea** para obtener distancias y tiempos de viaje.",
        "**Ver → Vista de jugadores** oculta los pines secretos; **Niebla de guerra** te deja revelar zonas a medida que los jugadores exploran.",
        "**Pines (P)** lista todo lo que hay en el mapa; haz clic en uno para volar hasta él.",
      ] },
    ],
  },
  wiki: {
    title: "Wiki pública",
    summary: "Publica los documentos y tablas que elijas como un sitio web que tus jugadores pueden leer.",
    keywords: "wiki publicar sitio web compartir fandom ocultar spoiler seo diseño tema",
    blocks: [
      { p: "Convierte tu lore en una wiki de fans en `app.rpgstorytoolkit.com/<tu-nombre>`, con búsqueda, páginas de registros, referencias y tu mapa. Se actualiza cada vez que guardas." },
      { steps: [
        "**Archivo → Publicar como wiki…**.",
        "Marca los documentos y tablas que quieras incluir, elige una dirección, un diseño, colores y una portada.",
        "Pulsa **Vista previa como visitante** para revisarla y luego **Publicar**.",
      ] },
      { list: [
        "El texto que **ocultes** en el editor no llega nunca a la wiki; el **Spoiler** se muestra difuminado hasta hacer clic.",
        "El botón del globo en una columna o propiedad la muestra, oculta con barras o esconde en la wiki (por ejemplo, la vida de un jefe).",
        "Los pines del mapa marcados como secretos y las notas de los pines nunca llegan a la wiki.",
      ] },
      { tip: "Publicar requiere Pro. En el escritorio, la wiki se publica desde tu copia sincronizada en la web." },
    ],
  },
  sync: {
    title: "Escritorio, web y sincronización",
    summary: "Dónde vive tu proyecto, cómo funcionan las copias de seguridad y cómo sincronizar escritorio y web.",
    keywords: "sincronizar escritorio web copia de seguridad restaurar sin conexión carpeta pro fusionar conflicto",
    blocks: [
      { p: "La **app de escritorio** guarda cada proyecto en una carpeta de tu ordenador y escribe allí archivos de juego normales en cada guardado. Es gratis y funciona sin conexión. La **app web** guarda los proyectos en tu cuenta." },
      { p: "Con Pro puedes vincular un proyecto de escritorio a la web: la **píldora de sincronización** de la barra superior muestra su estado y abre «Dónde vive este proyecto»." },
      { list: [
        "**Sincronizar ahora** fusiona ambos lados elemento por elemento. Si lo mismo cambió en los dos sitios, se guardan ambas versiones y eliges una en **Revisar**.",
        "**Auto** sincroniza unos segundos después de cada guardado.",
        "Antes de cada fusión o descarga se hace una copia de seguridad. **Archivo → Restaurar una copia de seguridad…** la recupera.",
        "Si abres el mismo proyecto en dos sitios, uno edita y el otro lo sigue.",
      ] },
    ],
  },
  ai: {
    title: "Conecta tu IA",
    summary: "Deja que Claude, ChatGPT, Cursor y otras apps de IA lean y editen tu proyecto.",
    keywords: "ia mcp claude chatgpt cursor asistente agente conectar",
    blocks: [
      { p: "Tu asistente de IA puede leer tus documentos y tablas y editar igual que tú: añadir registros, enlazar nombres, escribir diálogos. Los cambios aparecen en la app al instante." },
      { steps: [
        "Haz clic en **Conecta tu IA** al final de la barra superior.",
        "Elige **Claude**, **ChatGPT** o **Cursor, Claude Code y más** y sigue los pasos que aparecen.",
        "Pregunta a tu asistente algo como «Enumera los personajes de mi proyecto» para comprobar que funciona.",
      ] },
      { list: [
        "**Escritorio:** gratis. Claude Desktop instala una extensión con un clic que trabaja con tus proyectos locales.",
        "**Web:** las cuentas gratuitas tienen 50 solicitudes de IA al mes (cada consulta o edición cuenta como una); con Pro no hay límite. Añade la dirección del conector que aparece en el menú a tu app de IA e inicia sesión.",
        "Antes de que la IA edite, se guarda una copia de seguridad del proyecto.",
      ] },
    ],
  },
  shortcuts: {
    title: "Atajos de teclado",
    summary: "Las teclas que más tiempo ahorran.",
    keywords: "teclado atajos teclas",
    blocks: [
      { list: [
        "**Ctrl/⌘+K:** buscar nombres y todo lo que has escrito",
        "**Ctrl/⌘+Shift+F:** buscar el texto seleccionado en todo el proyecto",
        "**Ctrl/⌘+\\:** abrir algo al lado de la página actual",
        "**Alt+clic** en un elemento de la barra lateral o un enlace: abrirlo al lado",
        "**/**: enlazar un registro mientras escribes",
        "**Ctrl/⌘+L:** enlazar el texto seleccionado",
        "**Ctrl/⌘+B / I:** negrita / cursiva",
        "**Ctrl/⌘+Shift+X:** ocultar la selección",
        "**F2:** renombrar el elemento seleccionado de la barra lateral",
        "**Ctrl/⌘+S:** guardar ahora",
        "**F1:** este centro de ayuda",
        "Mapa del mundo: **D** pin de documento, **R** pin de registro, **T** texto, **M** medir, **P** pines, **V** vista de jugadores, **F** ajustar",
      ] },
    ],
  },

  "engine-overview": {
    title: "Cómo lee tu juego tu proyecto",
    summary: "Dónde se escriben los archivos, qué formatos elegir y las reglas que lo mantienen seguro.",
    keywords: "motor archivos exportar formatos carpeta json csv zip archivos del juego configurar",
    blocks: [
      { p: "Todo lo que escribes se guarda como archivos normales que tu motor puede leer: las tablas como datos, las condiciones como datos de diálogo, los documentos como Markdown y los recursos como archivos normales. Tú sigues escribiendo en RPG Story Toolkit; tu juego lee el resultado." },
      { h: "1. Elige tus formatos" },
      { p: "Abre **Archivo → Archivos para el motor…** y haz clic en tu motor. Los formatos adecuados se marcan solos (JSON y Markdown siempre están disponibles). Cada formato extra tiene su propia carpeta, como `godot/` o `unity/`." },
      { h: "2. Pon los archivos donde tu juego los vea" },
      { list: [
        "**Escritorio:** tu proyecto es una carpeta que se reescribe en cada guardado. Tenla dentro de tu proyecto de juego (por ejemplo `res://story` en Godot o `Assets/Story` en Unity) y el motor recogerá los cambios mientras trabajas.",
        "**Web:** usa **Descargar ZIP** en el mismo diálogo (o **Archivo → Exportar → Archivos para el motor**) y descomprímelo en tu proyecto de juego.",
      ] },
      { h: "3. Lee los registros por ID" },
      { p: "Busca los registros por su **ID** (`ARIA`, `IRON_SWORD`), nunca por el nombre. Los ID no cambian al renombrar un personaje." },
      { tip: "Edita en la app, no en los archivos generados: se vuelven a escribir en cada guardado. Si un archivo se cambió fuera de la app, se copia a `.evenstory/backups/engine-edits/` antes de reemplazarlo. La base de datos de RPG Maker es la excepción: se sincroniza en los dos sentidos." },
    ],
  },
  godot: {
    title: "Godot",
    summary: "Carga tablas y condiciones como recursos tipados de Godot (.tres).",
    keywords: "godot gdscript tres recurso res://",
    blocks: [
      { steps: [
        "**Archivo → Archivos para el motor…** → haz clic en **Godot**. Esto activa el formato Godot.",
        "Escritorio: crea tu proyecto (o muévelo) dentro de la carpeta de tu proyecto de Godot, por ejemplo `my_game/story/`. Web: descomprime la descarga allí.",
        "Godot importa `story/godot/rpgst_table.gd` y `rpgst_condition.gd`, que añaden las clases `RpgstTable` y `RpgstCondition`.",
        "Carga una tabla y lee un registro por su ID:",
      ] },
      { code: "godotTable" },
      { p: "Las condiciones (incluido Dialogue) funcionan igual. `lookup` recibe el ID del registro del hablante y luego el valor de cada campo:" },
      { code: "godotCondition" },
      { p: "¿Prefieres datos simples? Los archivos JSON también funcionan en Godot:" },
      { code: "godotJson" },
      { tip: "Las tablas en carpetas conservan su carpeta: una tabla Locations dentro de la carpeta World es `godot/tables/world/locations.tres`. Godot recarga un recurso cuando el archivo cambia al guardar." },
    ],
  },
  unity: {
    title: "Unity",
    summary: "Arrastra tablas y condiciones al Inspector como assets ScriptableObject.",
    keywords: "unity c# csharp scriptableobject asset inspector",
    blocks: [
      { steps: [
        "**Archivo → Archivos para el motor…** → haz clic en **Unity**. Esto activa el formato Unity.",
        "Escritorio: pon la carpeta de tu proyecto dentro de la carpeta `Assets` de tu proyecto de Unity, por ejemplo `Assets/Story`. Web: descomprime la descarga allí.",
        "Unity compila `Story/unity/RpgstTable.cs` y `RpgstCondition.cs` (espacio de nombres `RpgStoryToolkit`).",
        "Añade un campo público `RpgstTable` o `RpgstCondition` a un script y arrastra encima un `.asset` de `Story/unity/Tables` o `Story/unity/Conditions`.",
      ] },
      { code: "unity" },
      { list: [
        "`Get`, `GetInt`, `GetFloat` y `GetBool` leen una columna por su nombre.",
        "`Find(...)` en una condición recibe el ID del registro del hablante y luego el valor de cada campo, y devuelve todas las entradas que coinciden (`kind`, `value` y, en los resultados de columna, `collection`, `record`, `field`).",
      ] },
      { tip: "Unity vuelve a importar los assets cuando regresas al editor después de guardar." },
    ],
  },
  unreal: {
    title: "Unreal Engine",
    summary: "Importa tablas como DataTables desde CSV.",
    keywords: "unreal ue5 datatable csv struct blueprint c++",
    blocks: [
      { steps: [
        "**Archivo → Archivos para el motor…** → haz clic en **Unreal**. Esto activa CSV.",
        "En Unreal, crea una estructura (**Structure** de Blueprint, o un struct de C++ basado en `FTableRowBase`) con un campo por cada columna que necesites, llamado como la columna (`Name`, `Role`…). Deja fuera `ID`.",
        "Arrastra `csv/tables/characters.csv` al Content Browser y elige **DataTable** y tu estructura.",
        "La primera columna, **ID**, se convierte en el nombre de fila, así que buscas las filas por ID.",
      ] },
      { code: "unrealBlueprint" },
      { code: "unrealCpp" },
      { p: "Cuando la app guarde datos nuevos, clic derecho en la DataTable → **Reimport**. Para que ocurra solo, activa **Auto Reimport** en las preferencias del editor y deja la carpeta de tu proyecto dentro del proyecto de Unreal." },
      { tip: "Las columnas que tu estructura no tiene se omiten con un aviso, así que solo necesitas los campos que usa tu juego. Las columnas `_icon` y `_links` solo aparecen cuando un registro tiene icono o un nombre enlazado." },
    ],
  },
  gamemaker: {
    title: "GameMaker",
    summary: "Lee los archivos JSON como archivos incluidos.",
    keywords: "gamemaker gml json archivos incluidos datafiles",
    blocks: [
      { steps: [
        "JSON está activado por defecto, así que no hay nada que activar.",
        "Pon la carpeta de tu proyecto en la carpeta `datafiles` del proyecto de GameMaker (por ejemplo `datafiles/story`) para que los archivos se incluyan como **Included Files**. Web: descomprime la descarga allí.",
        "Carga un archivo con `buffer_load` y `json_parse`:",
      ] },
      { code: "gamemaker" },
      { tip: "Los nombres de columna pasan a ser campos del struct, así que `_c.Name` funciona. Usa `[$ \"…\"]` para nombres con espacios." },
    ],
  },
  rpgmaker: {
    title: "RPG Maker MZ / MV",
    summary: "Sincroniza tablas directamente con la base de datos de RPG Maker, o carga todo con un plugin.",
    keywords: "rpg maker mz mv base de datos actores objetos armas armaduras enemigos plugin etiquetas de nota",
    blocks: [
      { h: "Opción A: sincronizar con la base de datos de RPG Maker (escritorio)" },
      { steps: [
        "**Archivo → Archivos para el motor…** → haz clic en **RPG Maker**.",
        "En **Base de datos de RPG Maker**, elige qué tabla va a qué archivo (Personajes → Actors, Objetos → Items…).",
        "En **Sincronizando con**, haz clic en **Cambiar…** y elige la carpeta de tu proyecto de RPG Maker.",
        "Guarda. Tus registros aparecen en la base de datos de RPG Maker. El nombre, la descripción, el precio, el icono y las estadísticas van a los campos propios de RPG Maker; las demás columnas se convierten en etiquetas de nota.",
      ] },
      { code: "rpgmakerNote" },
      { list: [
        "Funciona en los dos sentidos: lo que edites en la base de datos de RPG Maker vuelve a tus tablas.",
        "Las entradas que creaste tú en RPG Maker nunca se tocan. **Traerlas** las importa como registros.",
        "El editor de RPG Maker guarda su propia copia, así que cierra y vuelve a abrir el proyecto en RPG Maker después de guardar aquí.",
        "Mantén tu proyecto de historia **fuera** de la carpeta del proyecto de RPG Maker: el despliegue copia toda esa carpeta dentro del juego.",
      ] },
      { h: "Opción B: el plugin RPGST_Data" },
      { steps: [
        "Marca **RPG Maker** en los formatos de datos.",
        "Copia `rpgmaker/RPGST_Data.js` en la carpeta `js/plugins` de tu juego y actívalo en el Administrador de plugins.",
        "Ajusta su parámetro **Data folder** a dónde está la carpeta `rpgmaker`, relativa a la carpeta de tu juego.",
        "Usa `$rpgst` en scripts, llamadas a script y ramas condicionales:",
      ] },
      { code: "rpgmakerScript" },
    ],
  },
  ink: {
    title: "Ink",
    summary: "Escribe las condiciones como guiones de ink, un knot por escena.",
    keywords: "ink inky inkle narrativa guion knot",
    blocks: [
      { steps: [
        "**Archivo → Archivos para el motor…** → marca **Ink** en los guiones de diálogo.",
        "Cada condición se convierte en `ink/<condición>.ink`, con un knot por escena, nombrado según sus valores de campo.",
        "Ábrelo en Inky o añádelo a tu proyecto de ink (por ejemplo con la integración de ink para Unity).",
      ] },
      { code: "inkFile" },
      { p: "Desde el código del juego, salta al knot de una escena y lee las líneas; el ID del registro del hablante está en las etiquetas:" },
      { code: "inkRuntime" },
      { list: [
        "Los resultados de valor son líneas con la etiqueta `#kind:value`; los cambios de registro llevan `#kind:column` con la tabla, el registro y el campo.",
        "En ink, los enlaces a registros se convierten en texto simple.",
      ] },
    ],
  },
  yarn: {
    title: "Yarn Spinner",
    summary: "Escribe las condiciones como guiones de Yarn, un nodo por escena.",
    keywords: "yarn spinner yarnspinner diálogo nodo unity godot",
    blocks: [
      { steps: [
        "**Archivo → Archivos para el motor…** → marca **Yarn** en los guiones de diálogo.",
        "Cada condición se convierte en `yarn/<condición>.yarn`, con un nodo por escena, titulado según sus valores de campo.",
        "Añade los archivos a tu **Yarn Project** (con la carpeta dentro de tu proyecto de Unity o Godot).",
      ] },
      { code: "yarnFile" },
      { p: "Empieza una escena por el título de su nodo. Los resultados de valor y de cambio de registro son los comandos `<<rpgst_value>>` y `<<rpgst_set>>`; añade manejadores para los que uses:" },
      { code: "yarnUnity" },
      { tip: "Las líneas se escriben como `Speaker: text #speaker:RECORD_ID`. En Yarn, los enlaces a registros se convierten en texto simple." },
    ],
  },
  json: {
    title: "JSON (cualquier motor)",
    summary: "Los archivos JSON y Markdown que escribe cada proyecto, para motores y herramientas propios.",
    keywords: "json markdown motor propio formato esquema tablas condiciones documentos defold bevy love2d phaser",
    blocks: [
      { p: "Todos los proyectos los escriben por defecto, así que cualquier motor o herramienta que lea JSON puede usar tus datos (Defold, Bevy, LÖVE, Phaser, tu propio motor…)." },
      { list: [
        "`tables/<tabla>.json`: un array de registros, un objeto por registro, con el nombre de columna como clave.",
        "`conditions/<condición>.json`: `fields` (en orden, `subject` primero cuando las entradas tienen hablante) y `results`, anidado por el valor de cada campo hasta una lista de resultados.",
        "`documents/<doc>.md`: Markdown, con los enlaces a registros como `[texto](../tables/<tabla>.json#ID)`.",
        "`assets/<tabla>/<ID>/…`: los archivos de cada registro.",
      ] },
      { code: "jsonTable" },
      { code: "jsonCondition" },
      { p: "Un resultado tiene un `kind`: `text` (una línea), `value` (un valor con tipo) o `column` (poner `record.field` a `value`). El texto con enlaces a registros lleva una lista `links` con la posición y el ID de registro de cada enlace." },
    ],
  },
};

export default es;
