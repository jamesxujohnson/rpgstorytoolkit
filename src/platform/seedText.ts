// Starter-project text in every app language (see seedProject.ts). Pure data, no
// React/Tauri/Supabase imports, so it stays usable from the MCP server too.
//
// Markup, kept tiny so translators only touch text:
// - tutorial paragraphs: **bold**
// - chapter paragraphs: [shown text](KEY) links the text to a record, where KEY is
//   ARIA, THERON, EMBERFALL or CLOAK.
// - quotes.aria / quotes.theron are the two Dialogue condition lines; each must
//   appear word for word in the chapter.
// Record IDs (ARIA, EMBERFALL…) stay ASCII in every language: they are engine keys.

export type SeedBlock = { h1: string } | { h2: string } | { p: string };

export interface SeedText {
  projectName: string;
  folders: { tutorial: string; story: string; world: string };
  docs: { tutorial: string; chapter: string };
  tutorial: SeedBlock[];
  chapterHeading: string;
  chapter: string[];
  quotes: { aria: string; theron: string };
  tables: { characters: string; locations: string; items: string };
  fields: { name: string; role: string; type: string; description: string };
  records: {
    ARIA: [name: string, role: string, description: string];
    THERON: [string, string, string];
    VESK: [string, string, string];
    EMBERFALL: [name: string, type: string, description: string];
    GLOOMWOOD: [string, string, string];
    EMBER_BLADE: [string, string, string];
    TRAVELERS_CLOAK: [string, string, string];
  };
  condition: { name: string; stage: string; interaction: string };
}

const en: SeedText = {
  projectName: "My Game",
  folders: { tutorial: 'Tutorial', story: 'Story', world: 'World' },
  docs: { tutorial: 'Getting started', chapter: 'The Road to Emberfall' },
  tutorial: [
    { h1: 'Welcome to RPG Story Toolkit' },
    { p: 'This short guide walks through what you can do. Delete it whenever you are ready to focus on your own story.' },
    { h2: 'Documents' },
    { p: 'Write your story, lore, and notes as documents. Use the **Documents** panel on the left to add documents and organize them into folders. This guide lives in the Tutorial folder, and your story begins in the Story folder.' },
    { h2: 'Database' },
    { p: 'The **Database** panel holds your structured game data as tables. Each table (for example Characters) has records, and each record has fields you define. Take a look at the Characters table, plus the Locations and Items tables grouped inside the World folder.' },
    { h2: 'Linking text to records' },
    { p: 'Select any text in a document, or type a forward slash, to link it to a record in one of your tables. You can link items, objects, people, places, and more. **Linked text shows the record’s name and stays connected to it**, so if you rename the record your writing updates everywhere it is linked.' },
    { h2: 'Conditions' },
    { p: 'Conditions map your own fields (like **Stage** and **Interaction**) to a result, such as a line of text, a value, or a record’s column value. This helps with branching and sequencing in your game. Open the Conditions panel on the left to see the example Dialogue condition, or create your own.' },
    { h2: "Your engine's own format" },
    { p: "Everything here is saved as files your game can read. Open **File**, then **Engine files**, and pick your engine: Godot resources, Unity assets, RPG Maker MZ data, CSV for Unreal, or Ink and Yarn scripts for dialogue. In the desktop app the files update every time you save, so your game picks up changes while you write. In the web app, download them as a ZIP." },
    { h2: 'Assets' },
    { p: "Attach images, sprites, sounds and 3D models to a record, such as a character portrait or a map image. Sprite sheets and numbered frames play as animations, and 3D models (glTF, FBX, OBJ, VOX and more) turn in a viewer. Everything you add shows up in the Assets panel." },
    { h2: 'Timeline' },
    { p: 'Open Tools, then Timeline. It has two layouts you can toggle. **Sections** lays out beats left to right (rename each to match your acts, chapters, or quests). **Line** is a single track where documents become draggable bars and records are pinned as points or spans you can drag and resize.' },
    { h2: 'World Map' },
    { p: 'Open Tools, then World Map, to create a world, set a map image, and place pins for documents and records. The map is a canvas you can pan and zoom. Right click a pin to give it an **icon and colour**, to add a private **note** that shows when you click it, to **draw a region** around it (a colored area you can then drag or reshape), or to delete it.' },
    { p: '**Pins** lists every pin on the map with search and layer toggles; click one to fly to it. **Measure** lets you click out a route and read its length; set a scale once and it reads in miles, leagues or any unit you like, plus how many days the trip takes on foot, on horseback or by ship (Travel speeds… lets you set your own). If a place has a map of its own, its pin offers **Open map**, so you can go from a world map down to a city and back.' },
    { p: '**Text** writes names straight onto the map, like a sea, a mountain range or a road. Pick a size, colour, angle, italics or spaced capitals; the text grows and shrinks with the map, and you can drag it, or double-click it to edit. Keyboard shortcuts: F fits the map, M measures, P opens the pins list, T adds text and V opens player view.' },
    { h2: 'Records as pages' },
    { p: 'Right click any record and choose **Edit as a page** to open it like a document, with its properties and a rich description you can format and link, plus an assets carousel. Clicking a record on the map or timeline opens it the same way.' },
    { h2: 'Side by side' },
    { p: 'Alt+click anything in the sidebar, or a linked word in your text, to **open it beside** what you are writing: another document, a record, a table or a condition. Right click and Open beside does the same, and on the web app the Tools menu can put the Timeline or World Map beside you too. Close a pane with its ✕ to go back to one.' },
    { h2: 'Publishing a wiki' },
    { p: 'On the web app you can publish a clean, read only wiki of your project to share with players or your team. Maps in the wiki show their pins and any regions you have drawn. Select a spoiler or hidden lore and press **Redact** in the toolbar: you still see it, but the wiki only shows a black bar.' },
    { h2: "Connect your AI" },
    { p: "Press **Connect your AI** in the top bar to let Claude, ChatGPT, Cursor or another assistant read and edit this project, for example to fill a table of items or draft a quest. It follows the same rules as the app, and its changes show up here. It is free in the desktop app and part of Pro on the web." },
    { h2: 'Moving your project' },
    { p: 'Use **File**, then **Export project**, to save a single file you can import on the other version of the app (desktop or web), with all of your assets included.' },
    { p: "That is the tour. Have fun making your game." },
  ],
  chapterHeading: 'Chapter 1: The Road to Emberfall',
  chapter: [
    'The road climbed for hours before the trees gave way to open sky. Far below, the lights of [Emberfall](EMBERFALL) flickered against the dusk.',
    '[Aria](ARIA) pulled her [cloak](CLOAK) tighter and pressed on. [Theron](THERON), the old ranger, walked a few steps behind, one hand never far from his blade.',
    '"We should reach the gate before nightfall," Aria said.',
    '"Stay close. These woods are not as empty as they look," Theron replied.',
    'By the time they crossed the ridge, the first stars had appeared, and the real journey had only begun.',
  ],
  quotes: {
    aria: 'We should reach the gate before nightfall,',
    theron: 'Stay close. These woods are not as empty as they look,',
  },
  tables: { characters: 'Characters', locations: 'Locations', items: 'Items' },
  fields: { name: 'Name', role: 'Role', type: 'Type', description: 'Description' },
  records: {
    ARIA: ['Aria', 'Protagonist', 'A traveler bound for Emberfall, quick witted and quicker on her feet.'],
    THERON: ['Theron', 'Ranger', 'A weathered guide who knows the Gloomwood better than anyone alive.'],
    VESK: ['Vesk', 'Antagonist', 'A shadow on the road whose plans for Emberfall are not yet clear.'],
    EMBERFALL: ['Emberfall', 'City', 'A walled city of lamplight and trade, built where three roads meet.'],
    GLOOMWOOD: ['Gloomwood', 'Forest', 'A dense, old forest on the approach to Emberfall. Easy to enter, hard to leave.'],
    EMBER_BLADE: ['Ember Blade', 'Weapon', 'A short sword whose edge glows faintly warm, even in the cold.'],
    TRAVELERS_CLOAK: ["Traveler's Cloak", 'Apparel', 'A weathered wool cloak, warm against the mountain wind.'],
  },
  condition: { name: 'Dialogue', stage: 'Stage', interaction: 'Interaction' },
};

const zh: SeedText = {
  projectName: "我的游戏",
  folders: { tutorial: '教程', story: '故事', world: '世界' },
  docs: { tutorial: '入门指南', chapter: '前往烬落城之路' },
  tutorial: [
    { h1: '欢迎使用 RPG Story Toolkit' },
    { p: '这份简短的指南会带你了解能做的事情。准备好专注于自己的故事时，随时可以删除它。' },
    { h2: '文档' },
    { p: '把你的故事、设定和笔记写成文档。使用左侧的 **文档** 面板添加文档，并把它们整理到文件夹中。这份指南位于“教程”文件夹，你的故事从“故事”文件夹开始。' },
    { h2: '数据库' },
    { p: '**数据库** 面板以表格的形式保存结构化的游戏数据。每张表（例如“角色”）包含多条记录，每条记录都有你自己定义的字段。看看“角色”表，以及放在“世界”文件夹里的“地点”和“物品”表。' },
    { h2: '把文字链接到记录' },
    { p: '在文档中选中任意文字，或输入一个斜杠（/），就能把它链接到某张表里的记录。你可以链接物品、道具、人物、地点等等。**链接的文字会显示记录的名称，并始终与它保持关联**，所以当你重命名记录时，所有链接到它的地方都会随之更新。' },
    { h2: '条件' },
    { p: '条件把你自己的字段（例如 **阶段** 和 **互动**）对应到一个结果，比如一行文字、一个数值，或某条记录某一列的值。这有助于安排游戏中的分支和顺序。打开左侧的“条件”面板，可以看到示例“对话”条件，也可以创建你自己的条件。' },
    { h2: "你的引擎自己的格式" },
    { p: "这里的一切都会保存为你的游戏能直接读取的文件。打开 **文件** 中的 **引擎文件**，选择你的引擎：Godot 资源、Unity 资产、RPG Maker MZ 数据、给 Unreal 用的 CSV，或者给对话用的 Ink 和 Yarn 脚本。在桌面版中，每次保存都会更新这些文件，你一边写，游戏就能一边读到改动。在网页版中，可以把它们下载为 ZIP。" },
    { h2: '素材' },
    { p: "为记录附加图片、精灵图、音效和 3D 模型，比如角色立绘或地图图片。精灵图集和按编号排列的帧会作为动画播放，3D 模型（glTF、FBX、OBJ、VOX 等）可以在查看器中旋转查看。你添加的所有内容都会出现在“素材”面板中。" },
    { h2: '时间线' },
    { p: '打开“工具”，再选择“时间线”。它有两种可以切换的布局。**分段** 从左到右排列情节节点（可以按你的幕、章节或任务重命名每一段）。**线性** 是一条单独的轨道，文档会变成可拖动的条块，记录则以点或区间的形式固定在上面，可以拖动和调整长度。' },
    { h2: '世界地图' },
    { p: '打开“工具”，再选择“世界地图”，即可创建世界、设置地图图片，并为文档和记录放置图钉。地图是一块可以平移和缩放的画布。右键点击图钉，可以为它设置 **图标和颜色**、添加点击时显示的私人 **备注**、在周围 **绘制区域**（之后可以拖动或调整形状的彩色区域），或者删除它。' },
    { p: '**图钉** 列出地图上的所有图钉，支持搜索和图层开关；点击其中一个即可飞到它的位置。**测量** 让你点出一条路线并读出它的长度；设置一次比例尺后，就能以英里、里格或任何你喜欢的单位显示，还能看到步行、骑马或乘船需要几天（“行进速度…”可以设置你自己的速度）。如果某个地方有自己的地图，它的图钉会提供 **打开地图**，让你从世界地图深入到城市，再返回。' },
    { p: '**文字** 可以把名称直接写在地图上，比如海洋、山脉或道路。选择大小、颜色、角度、斜体或加宽的大写字母；文字会随地图一起缩放，你可以拖动它，或双击进行编辑。快捷键：F 适应窗口，M 测量，P 打开图钉列表，T 添加文字，V 打开玩家视图。' },
    { h2: '把记录作为页面' },
    { p: '右键点击任意记录并选择 **作为页面编辑**，就能像文档一样打开它，查看它的属性和可以排版、添加链接的富文本描述，以及素材轮播。在地图或时间线上点击记录，也会以同样的方式打开。' },
    { h2: '并排查看' },
    { p: '按住 Alt 点击侧边栏中的任意项目，或文中的链接文字，即可 **在旁边打开** 它：另一个文档、一条记录、一张表格或一个条件。右键选择“在旁边打开”也一样；在网页版中，“工具”菜单还可以把时间线或世界地图放在旁边。点击窗格上的 ✕ 即可回到单个窗格。' },
    { h2: '发布 Wiki' },
    { p: '在网页版中，你可以把项目发布为一个简洁的只读 Wiki，与玩家或团队分享。Wiki 中的地图会显示图钉和你绘制的区域。选中剧透或隐藏设定并点击工具栏中的 **涂黑**：你仍然能看到，但 Wiki 只会显示一条黑条。' },
    { h2: "连接你的 AI" },
    { p: "点击顶部栏的 **连接你的 AI**，让 Claude、ChatGPT、Cursor 或其他助手读取和编辑这个项目，比如填写一张物品表或起草一个任务。它遵循和本应用相同的规则，改动会显示在这里。桌面版免费，网页版属于 Pro 功能。" },
    { h2: '迁移你的项目' },
    { p: '使用 **文件** 中的 **导出项目**，保存为一个文件，可以在另一个版本的应用（桌面版或网页版）中导入，所有素材都包含在内。' },
    { p: "介绍就到这里。祝你做游戏愉快。" },
  ],
  chapterHeading: '第一章　前往烬落城之路',
  chapter: [
    '山路蜿蜒而上，走了好几个小时，树林才终于让位于开阔的天空。远远的山下，[烬落城](EMBERFALL)的灯火在暮色中闪烁。',
    '[艾莉娅](ARIA)裹紧了[斗篷](CLOAK)，继续前行。老游侠[瑟伦](THERON)跟在几步之后，一只手始终没有离开剑柄。',
    '“天黑之前，我们应该能赶到城门。”艾莉娅说。',
    '“跟紧我。这片树林可不像看上去那么空荡。”瑟伦回答。',
    '当他们翻过山脊时，第一批星星已经亮起，而真正的旅程才刚刚开始。',
  ],
  quotes: { aria: '天黑之前，我们应该能赶到城门。', theron: '跟紧我。这片树林可不像看上去那么空荡。' },
  tables: { characters: '角色', locations: '地点', items: '物品' },
  fields: { name: '名称', role: '定位', type: '类型', description: '描述' },
  records: {
    ARIA: ['艾莉娅', '主角', '一位前往烬落城的旅人，头脑机敏，身手更快。'],
    THERON: ['瑟伦', '游侠', '一位饱经风霜的向导，比任何人都更了解幽暗林。'],
    VESK: ['维斯克', '反派', '道路上的一道阴影，他对烬落城的图谋尚不明朗。'],
    EMBERFALL: ['烬落城', '城市', '一座灯火通明、商贸繁荣的城池，建在三条道路的交汇处。'],
    GLOOMWOOD: ['幽暗林', '森林', '通往烬落城途中的一片古老密林。进去容易，出来难。'],
    EMBER_BLADE: ['余烬之刃', '武器', '一把短剑，即使在严寒中，剑刃也散发着微微的暖意。'],
    TRAVELERS_CLOAK: ['旅人斗篷', '服饰', '一件饱经风霜的羊毛斗篷，能抵御山间的寒风。'],
  },
  condition: { name: '对话', stage: '阶段', interaction: '互动' },
};

const ja: SeedText = {
  projectName: "マイゲーム",
  folders: { tutorial: 'チュートリアル', story: 'ストーリー', world: 'ワールド' },
  docs: { tutorial: 'はじめに', chapter: 'エンバーフォールへの道' },
  tutorial: [
    { h1: 'RPG Story Toolkit へようこそ' },
    { p: 'この短いガイドでは、できることをひととおり紹介します。自分の物語に集中する準備ができたら、いつでも削除してください。' },
    { h2: 'ドキュメント' },
    { p: '物語、設定、メモをドキュメントとして書きましょう。左側の **ドキュメント** パネルでドキュメントを追加し、フォルダーに整理できます。このガイドは「チュートリアル」フォルダーにあり、物語は「ストーリー」フォルダーから始まります。' },
    { h2: 'データベース' },
    { p: '**データベース** パネルには、構造化されたゲームデータがテーブルとして入っています。各テーブル（たとえば「キャラクター」）にはレコードがあり、各レコードには自分で定義したフィールドがあります。「キャラクター」テーブルと、「ワールド」フォルダーにまとめた「場所」「アイテム」テーブルを見てみましょう。' },
    { h2: 'テキストをレコードにリンクする' },
    { p: 'ドキュメント内のテキストを選択するか、スラッシュ（/）を入力すると、テーブル内のレコードにリンクできます。アイテム、道具、人物、場所など、何でもリンクできます。**リンクしたテキストはレコードの名前を表示し、常にそのレコードとつながっています**。レコードの名前を変えると、リンクしているすべての箇所が更新されます。' },
    { h2: '条件' },
    { p: '条件は、自分で決めたフィールド（**段階** や **やり取り** など）を、テキスト1行、値、レコードの列の値といった結果に対応づけます。ゲームの分岐や進行の管理に役立ちます。左側の「条件」パネルを開くと、サンプルの「会話」条件を見たり、自分の条件を作ったりできます。' },
    { h2: "エンジンそのままの形式で" },
    { p: "ここで書いたものはすべて、ゲームがそのまま読めるファイルとして保存されます。**ファイル** から **エンジン用ファイル** を開き、エンジンを選んでください。Godot のリソース、Unity のアセット、RPG Maker MZ のデータ、Unreal 向けの CSV、会話用の Ink や Yarn のスクリプトに対応しています。デスクトップ版では保存するたびにファイルが更新されるので、書きながらゲームに変更が反映されます。Web 版では ZIP でダウンロードできます。" },
    { h2: 'アセット' },
    { p: "キャラクターの立ち絵やマップ画像など、画像・スプライト・サウンド・3D モデルをレコードに添付できます。スプライトシートや連番フレームはアニメーションとして再生され、3D モデル（glTF、FBX、OBJ、VOX など）はビューアーで回して確認できます。追加したものはすべてアセットパネルに表示されます。" },
    { h2: 'タイムライン' },
    { p: '「ツール」から「タイムライン」を開きます。切り替えられるレイアウトが2つあります。**セクション** は展開を左から右へ並べます（各セクションは幕、章、クエストに合わせて名前を変えられます）。**ライン** は1本のトラックで、ドキュメントはドラッグできるバーになり、レコードはドラッグやサイズ変更ができる点または範囲として配置されます。' },
    { h2: 'ワールドマップ' },
    { p: '「ツール」から「ワールドマップ」を開くと、ワールドを作り、マップ画像を設定し、ドキュメントやレコードのピンを置けます。マップはパンやズームができるキャンバスです。ピンを右クリックすると、**アイコンと色** を設定したり、クリックしたときに表示される非公開の **メモ** を追加したり、周囲に **領域を描いたり**（あとからドラッグや形の変更ができる色付きのエリア）、削除したりできます。' },
    { p: '**ピン** はマップ上のすべてのピンを一覧にし、検索やレイヤーの切り替えができます。クリックするとそのピンへ移動します。**計測** ではクリックでルートを引き、その長さを確認できます。縮尺を一度設定すれば、マイル、リーグなど好きな単位で表示され、徒歩、馬、船で何日かかるかもわかります（「移動速度…」で独自の速度を設定できます）。その場所に専用のマップがある場合、ピンに **マップを開く** が表示され、ワールドマップから都市へ移動し、また戻ることができます。' },
    { p: '**テキスト** を使うと、海、山脈、道などの名前をマップに直接書き込めます。サイズ、色、角度、斜体、字間を広げた大文字を選べます。テキストはマップと一緒に拡大縮小し、ドラッグで移動、ダブルクリックで編集できます。ショートカット：F でマップ全体を表示、M で計測、P でピン一覧、T でテキスト追加、V でプレイヤービュー。' },
    { h2: 'レコードをページとして開く' },
    { p: 'レコードを右クリックして **ページとして編集** を選ぶと、ドキュメントのように開けます。プロパティ、書式やリンクを付けられる説明文、アセットのカルーセルが表示されます。マップやタイムライン上でレコードをクリックしても同じように開きます。' },
    { h2: '横に並べる' },
    { p: 'サイドバーの項目や本文のリンクを Alt キーを押しながらクリックすると、書いている内容の **横に開けます**：別のドキュメント、レコード、テーブル、条件など。右クリックの「横に開く」も同じです。Web 版では「ツール」メニューからタイムラインやワールドマップを横に開くこともできます。ペインの ✕ で 1 つに戻ります。' },
    { h2: 'Wiki を公開する' },
    { p: 'Web 版では、プロジェクトを見やすい読み取り専用の Wiki として公開し、プレイヤーやチームと共有できます。Wiki のマップには、ピンと描いた領域が表示されます。ネタバレや秘密の設定を選択してツールバーの **伏せる** を押すと、あなたには見えたまま、Wiki には黒いバーだけが表示されます。' },
    { h2: "AI と接続" },
    { p: "上部バーの **AI と接続** を押すと、Claude、ChatGPT、Cursor などのアシスタントがこのプロジェクトを読んで編集できるようになります。たとえばアイテムのテーブルを埋めたり、クエストの下書きを書いたり。アプリと同じルールに沿って動き、変更はここに反映されます。デスクトップ版は無料、Web 版は Pro の機能です。" },
    { h2: 'プロジェクトを移動する' },
    { p: '**ファイル** から **プロジェクトをエクスポート** を選ぶと、すべてのアセットを含んだ1つのファイルとして保存でき、もう一方のアプリ（デスクトップ版または Web 版）で読み込めます。' },
    { p: "紹介は以上です。ゲームづくりを楽しんでください。" },
  ],
  chapterHeading: '第1章　エンバーフォールへの道',
  chapter: [
    '道は何時間も登り続け、やがて木々が途切れて空が開けた。はるか眼下で、[エンバーフォール](EMBERFALL)の灯りが夕闇の中に揺らめいていた。',
    '[アリア](ARIA)は[マント](CLOAK)をきつく引き寄せ、先へ進んだ。老練なレンジャーの[セロン](THERON)は数歩後ろを歩き、片手を決して剣から離さなかった。',
    '「日が暮れる前に門に着けるはずよ」とアリアは言った。',
    '「離れるな。この森は見た目ほど無人じゃない」とセロンは答えた。',
    '尾根を越える頃には、最初の星々が瞬き始めていた。本当の旅は、まだ始まったばかりだった。',
  ],
  quotes: { aria: '日が暮れる前に門に着けるはずよ', theron: '離れるな。この森は見た目ほど無人じゃない' },
  tables: { characters: 'キャラクター', locations: '場所', items: 'アイテム' },
  fields: { name: '名前', role: '役割', type: '種類', description: '説明' },
  records: {
    ARIA: ['アリア', '主人公', 'エンバーフォールを目指す旅人。頭の回転が速く、足はもっと速い。'],
    THERON: ['セロン', 'レンジャー', 'グルームウッドを誰よりもよく知る、歴戦の案内人。'],
    VESK: ['ヴェスク', '敵役', '街道に潜む影。エンバーフォールに対する企みはまだ見えない。'],
    EMBERFALL: ['エンバーフォール', '都市', '三本の街道が交わる場所に築かれた、灯りと交易の城塞都市。'],
    GLOOMWOOD: ['グルームウッド', '森', 'エンバーフォールへの道中に広がる、古く深い森。入るのはたやすく、出るのは難しい。'],
    EMBER_BLADE: ['残り火の剣', '武器', '寒さの中でも刃がほのかに温かく光る短剣。'],
    TRAVELERS_CLOAK: ['旅人のマント', '装備', '使い込まれた羊毛のマント。山の風から身を守ってくれる。'],
  },
  condition: { name: '会話', stage: '段階', interaction: 'やり取り' },
};

const es: SeedText = {
  projectName: "Mi juego",
  folders: { tutorial: 'Tutorial', story: 'Historia', world: 'Mundo' },
  docs: { tutorial: 'Primeros pasos', chapter: 'El camino a Emberfall' },
  tutorial: [
    { h1: 'Te damos la bienvenida a RPG Story Toolkit' },
    { p: 'Esta breve guía repasa todo lo que puedes hacer. Bórrala cuando quieras centrarte en tu propia historia.' },
    { h2: 'Documentos' },
    { p: 'Escribe tu historia, tu lore y tus notas como documentos. Usa el panel **Documentos** de la izquierda para añadir documentos y organizarlos en carpetas. Esta guía está en la carpeta Tutorial, y tu historia empieza en la carpeta Historia.' },
    { h2: 'Base de datos' },
    { p: 'El panel **Base de datos** guarda los datos estructurados de tu juego en tablas. Cada tabla (por ejemplo, Personajes) tiene registros, y cada registro tiene los campos que tú definas. Echa un vistazo a la tabla Personajes y a las tablas Lugares y Objetos, agrupadas en la carpeta Mundo.' },
    { h2: 'Enlazar texto con registros' },
    { p: 'Selecciona cualquier texto de un documento, o escribe una barra (/), para enlazarlo con un registro de una de tus tablas. Puedes enlazar objetos, personas, lugares y mucho más. **El texto enlazado muestra el nombre del registro y sigue conectado a él**, así que si cambias el nombre del registro, tu texto se actualiza en todos los sitios donde está enlazado.' },
    { h2: 'Condiciones' },
    { p: 'Las condiciones asocian tus propios campos (como **Etapa** e **Interacción**) a un resultado, por ejemplo una línea de texto, un valor o el valor de una columna de un registro. Te ayudan con las ramificaciones y el orden de los sucesos en tu juego. Abre el panel Condiciones de la izquierda para ver la condición de ejemplo Diálogo, o crea la tuya.' },
    { h2: "En el formato de tu motor" },
    { p: "Todo lo que hay aquí se guarda como archivos que tu juego puede leer. Abre **Archivo** y luego **Archivos para el motor**, y elige tu motor: recursos de Godot, assets de Unity, datos de RPG Maker MZ, CSV para Unreal, o scripts de Ink y Yarn para los diálogos. En la app de escritorio los archivos se actualizan cada vez que guardas, así que tu juego recoge los cambios mientras escribes. En la app web, descárgalos en un ZIP." },
    { h2: 'Recursos' },
    { p: "Adjunta imágenes, sprites, sonidos y modelos 3D a un registro, como el retrato de un personaje o la imagen de un mapa. Las hojas de sprites y los fotogramas numerados se reproducen como animaciones, y los modelos 3D (glTF, FBX, OBJ, VOX y más) giran en un visor. Todo lo que añadas aparece en el panel Recursos." },
    { h2: 'Línea de tiempo' },
    { p: 'Abre Herramientas y luego Línea de tiempo. Tiene dos diseños que puedes alternar. **Secciones** ordena los momentos de izquierda a derecha (cambia el nombre de cada una para que coincida con tus actos, capítulos o misiones). **Línea** es una sola pista donde los documentos se convierten en barras que puedes arrastrar y los registros se fijan como puntos o tramos que puedes arrastrar y redimensionar.' },
    { h2: 'Mapa del mundo' },
    { p: 'Abre Herramientas y luego Mapa del mundo para crear un mundo, elegir la imagen del mapa y colocar pines de documentos y registros. El mapa es un lienzo que puedes desplazar y ampliar. Haz clic derecho en un pin para darle un **icono y color**, añadir una **nota** privada que aparece al hacer clic, **dibujar una región** a su alrededor (una zona de color que luego puedes arrastrar o remodelar) o eliminarlo.' },
    { p: '**Pines** muestra todos los pines del mapa, con búsqueda y capas que puedes activar o desactivar; haz clic en uno para ir hasta él. **Medir** te permite trazar una ruta con clics y ver su longitud; define una escala una vez y verás la distancia en millas, leguas o la unidad que prefieras, además de cuántos días se tarda a pie, a caballo o en barco (en Velocidades de viaje… puedes poner las tuyas). Si un lugar tiene su propio mapa, su pin ofrece **Abrir mapa**, para bajar del mapa del mundo a una ciudad y volver.' },
    { p: '**Texto** escribe nombres directamente sobre el mapa, como un mar, una cordillera o un camino. Elige tamaño, color, ángulo, cursiva o mayúsculas espaciadas; el texto crece y se encoge con el mapa, y puedes arrastrarlo o hacer doble clic para editarlo. Atajos de teclado: F encaja el mapa, M mide, P abre la lista de pines, T añade texto y V abre la vista de jugadores.' },
    { h2: 'Registros como páginas' },
    { p: 'Haz clic derecho en cualquier registro y elige **Editar como página** para abrirlo como un documento, con sus propiedades y una descripción enriquecida a la que puedes dar formato y añadir enlaces, además de un carrusel de recursos. Al hacer clic en un registro en el mapa o la línea de tiempo se abre de la misma forma.' },
    { h2: 'Lado a lado' },
    { p: 'Haz Alt+clic en cualquier elemento de la barra lateral, o en una palabra enlazada del texto, para **abrirlo al lado** de lo que escribes: otro documento, un registro, una tabla o una condición. Clic derecho y Abrir al lado hace lo mismo, y en la aplicación web el menú Herramientas también puede poner la Línea de tiempo o el Mapa del mundo a tu lado. Cierra un panel con su ✕ para volver a uno solo.' },
    { h2: 'Publicar una wiki' },
    { p: 'En la aplicación web puedes publicar una wiki limpia y de solo lectura de tu proyecto para compartirla con tus jugadores o tu equipo. Los mapas de la wiki muestran sus pines y las regiones que hayas dibujado. Selecciona un spoiler o lore secreto y pulsa **Ocultar** en la barra de herramientas: tú lo sigues viendo, pero la wiki solo muestra una barra negra.' },
    { h2: "Conecta tu IA" },
    { p: "Pulsa **Conecta tu IA** en la barra superior para que Claude, ChatGPT, Cursor u otro asistente lea y edite este proyecto, por ejemplo para rellenar una tabla de objetos o esbozar una misión. Sigue las mismas reglas que la app y sus cambios aparecen aquí. Es gratis en la app de escritorio y forma parte de Pro en la web." },
    { h2: 'Mover tu proyecto' },
    { p: 'Usa **Archivo** y luego **Exportar el proyecto** para guardar un único archivo que puedes importar en la otra versión de la aplicación (escritorio o web), con todos tus recursos incluidos.' },
    { p: "Eso es todo. Disfruta creando tu juego." },
  ],
  chapterHeading: 'Capítulo 1: El camino a Emberfall',
  chapter: [
    'El camino subió durante horas antes de que los árboles dieran paso al cielo abierto. Muy abajo, las luces de [Emberfall](EMBERFALL) titilaban en el crepúsculo.',
    '[Aria](ARIA) se ciñó la [capa](CLOAK) y siguió adelante. [Theron](THERON), el viejo montaraz, caminaba unos pasos por detrás, con una mano siempre cerca de la espada.',
    '—Deberíamos llegar a la puerta antes de que caiga la noche —dijo Aria.',
    '—No te alejes. Este bosque no está tan vacío como parece —respondió Theron.',
    'Cuando cruzaron la cresta, ya habían salido las primeras estrellas, y el verdadero viaje no había hecho más que empezar.',
  ],
  quotes: { aria: 'Deberíamos llegar a la puerta antes de que caiga la noche', theron: 'No te alejes. Este bosque no está tan vacío como parece' },
  tables: { characters: 'Personajes', locations: 'Lugares', items: 'Objetos' },
  fields: { name: 'Nombre', role: 'Rol', type: 'Tipo', description: 'Descripción' },
  records: {
    ARIA: ['Aria', 'Protagonista', 'Una viajera que se dirige a Emberfall, rápida de mente y aún más rápida de pies.'],
    THERON: ['Theron', 'Montaraz', 'Un guía curtido que conoce Gloomwood mejor que nadie.'],
    VESK: ['Vesk', 'Antagonista', 'Una sombra en el camino cuyos planes para Emberfall aún no están claros.'],
    EMBERFALL: ['Emberfall', 'Ciudad', 'Una ciudad amurallada de faroles y comercio, construida donde se cruzan tres caminos.'],
    GLOOMWOOD: ['Gloomwood', 'Bosque', 'Un bosque viejo y espeso en el camino a Emberfall. Fácil de entrar, difícil de salir.'],
    EMBER_BLADE: ['Hoja de Ascuas', 'Arma', 'Una espada corta cuyo filo desprende un leve calor, incluso en el frío.'],
    TRAVELERS_CLOAK: ['Capa de viajero', 'Ropa', 'Una capa de lana gastada que abriga contra el viento de la montaña.'],
  },
  condition: { name: 'Diálogo', stage: 'Etapa', interaction: 'Interacción' },
};

const pt: SeedText = {
  projectName: "Meu jogo",
  folders: { tutorial: 'Tutorial', story: 'História', world: 'Mundo' },
  docs: { tutorial: 'Primeiros passos', chapter: 'O caminho para Emberfall' },
  tutorial: [
    { h1: 'Boas-vindas ao RPG Story Toolkit' },
    { p: 'Este guia curto mostra o que você pode fazer. Apague-o quando quiser se concentrar na sua própria história.' },
    { h2: 'Documentos' },
    { p: 'Escreva sua história, seu lore e suas anotações como documentos. Use o painel **Documentos** à esquerda para adicionar documentos e organizá-los em pastas. Este guia fica na pasta Tutorial, e sua história começa na pasta História.' },
    { h2: 'Banco de dados' },
    { p: 'O painel **Banco de dados** guarda os dados estruturados do seu jogo em tabelas. Cada tabela (por exemplo, Personagens) tem registros, e cada registro tem os campos que você definir. Dê uma olhada na tabela Personagens e nas tabelas Locais e Itens, agrupadas na pasta Mundo.' },
    { h2: 'Vincular texto a registros' },
    { p: 'Selecione qualquer texto em um documento, ou digite uma barra (/), para vinculá-lo a um registro de uma das suas tabelas. Você pode vincular itens, objetos, pessoas, lugares e muito mais. **O texto vinculado mostra o nome do registro e continua ligado a ele**, então, se você renomear o registro, o texto é atualizado em todos os lugares onde está vinculado.' },
    { h2: 'Condições' },
    { p: 'As condições ligam os seus próprios campos (como **Etapa** e **Interação**) a um resultado, como uma linha de texto, um valor ou o valor de uma coluna de um registro. Isso ajuda com ramificações e com a ordem dos acontecimentos no seu jogo. Abra o painel Condições à esquerda para ver a condição de exemplo Diálogo, ou crie a sua.' },
    { h2: "No formato do seu motor" },
    { p: "Tudo aqui é salvo como arquivos que o seu jogo consegue ler. Abra **Arquivo** e depois **Arquivos para o motor**, e escolha o seu motor: recursos do Godot, assets do Unity, dados do RPG Maker MZ, CSV para o Unreal, ou scripts Ink e Yarn para os diálogos. No app desktop os arquivos são atualizados toda vez que você salva, então o jogo pega as mudanças enquanto você escreve. No app web, baixe-os em um ZIP." },
    { h2: 'Recursos' },
    { p: "Anexe imagens, sprites, sons e modelos 3D a um registro, como o retrato de um personagem ou a imagem de um mapa. Folhas de sprites e quadros numerados tocam como animações, e modelos 3D (glTF, FBX, OBJ, VOX e outros) giram em um visualizador. Tudo o que você adicionar aparece no painel Recursos." },
    { h2: 'Linha do tempo' },
    { p: 'Abra Ferramentas e depois Linha do tempo. Ela tem dois layouts que você pode alternar. **Seções** organiza os momentos da esquerda para a direita (renomeie cada uma para combinar com seus atos, capítulos ou missões). **Linha** é uma única faixa em que os documentos viram barras arrastáveis e os registros são fixados como pontos ou intervalos que você pode arrastar e redimensionar.' },
    { h2: 'Mapa do mundo' },
    { p: 'Abra Ferramentas e depois Mapa do mundo para criar um mundo, definir a imagem do mapa e colocar pinos de documentos e registros. O mapa é uma tela que você pode mover e ampliar. Clique com o botão direito em um pino para dar a ele um **ícone e cor**, adicionar uma **nota** privada que aparece quando você clica nele, **desenhar uma região** ao redor dele (uma área colorida que depois você pode arrastar ou remodelar) ou excluí-lo.' },
    { p: '**Pinos** lista todos os pinos do mapa, com busca e camadas que você pode ligar e desligar; clique em um para ir até ele. **Medir** permite traçar uma rota com cliques e ver o comprimento; defina uma escala uma vez e a distância aparece em milhas, léguas ou na unidade que você quiser, além de quantos dias a viagem leva a pé, a cavalo ou de barco (em Velocidades de viagem… você define as suas). Se um lugar tem um mapa próprio, o pino dele oferece **Abrir mapa**, para descer do mapa do mundo até uma cidade e voltar.' },
    { p: '**Texto** escreve nomes direto no mapa, como um mar, uma cordilheira ou uma estrada. Escolha tamanho, cor, ângulo, itálico ou maiúsculas espaçadas; o texto cresce e diminui com o mapa, e você pode arrastá-lo ou clicar duas vezes para editar. Atalhos de teclado: F enquadra o mapa, M mede, P abre a lista de pinos, T adiciona texto e V abre a visão dos jogadores.' },
    { h2: 'Registros como páginas' },
    { p: 'Clique com o botão direito em qualquer registro e escolha **Editar como página** para abri-lo como um documento, com as propriedades e uma descrição rica que você pode formatar e vincular, além de um carrossel de recursos. Clicar em um registro no mapa ou na linha do tempo abre do mesmo jeito.' },
    { h2: 'Lado a lado' },
    { p: 'Use Alt+clique em qualquer item da barra lateral, ou numa palavra vinculada do texto, para **abri-lo ao lado** do que você escreve: outro documento, um registro, uma tabela ou uma condição. Clique com o botão direito e Abrir ao lado faz o mesmo, e no app web o menu Ferramentas também pode colocar a Linha do tempo ou o Mapa do mundo ao seu lado. Feche um painel no ✕ para voltar a um só.' },
    { h2: 'Publicar uma wiki' },
    { p: 'No app web você pode publicar uma wiki limpa e somente leitura do seu projeto para compartilhar com os jogadores ou com a sua equipe. Os mapas da wiki mostram os pinos e as regiões que você desenhou. Selecione um spoiler ou lore secreto e clique em **Ocultar** na barra de ferramentas: você continua vendo, mas a wiki mostra só uma barra preta.' },
    { h2: "Conecte sua IA" },
    { p: "Clique em **Conecte sua IA** na barra superior para que o Claude, o ChatGPT, o Cursor ou outro assistente leia e edite este projeto, por exemplo para preencher uma tabela de itens ou rascunhar uma missão. Ele segue as mesmas regras do app, e as mudanças aparecem aqui. É grátis no app desktop e faz parte do Pro na web." },
    { h2: 'Levar seu projeto' },
    { p: 'Use **Arquivo** e depois **Exportar o projeto** para salvar um único arquivo que você pode importar na outra versão do app (desktop ou web), com todos os seus recursos incluídos.' },
    { p: "Esse é o tour. Divirta-se criando seu jogo." },
  ],
  chapterHeading: 'Capítulo 1: O caminho para Emberfall',
  chapter: [
    'A estrada subiu por horas até as árvores darem lugar ao céu aberto. Lá embaixo, as luzes de [Emberfall](EMBERFALL) cintilavam no crepúsculo.',
    '[Aria](ARIA) apertou a [capa](CLOAK) contra o corpo e seguiu em frente. [Theron](THERON), o velho patrulheiro, caminhava alguns passos atrás, com uma mão sempre perto da espada.',
    '— Devemos chegar ao portão antes do anoitecer — disse Aria.',
    '— Fique perto. Esta floresta não é tão vazia quanto parece — respondeu Theron.',
    'Quando atravessaram a crista, as primeiras estrelas já tinham surgido, e a verdadeira jornada mal havia começado.',
  ],
  quotes: { aria: 'Devemos chegar ao portão antes do anoitecer', theron: 'Fique perto. Esta floresta não é tão vazia quanto parece' },
  tables: { characters: 'Personagens', locations: 'Locais', items: 'Itens' },
  fields: { name: 'Nome', role: 'Papel', type: 'Tipo', description: 'Descrição' },
  records: {
    ARIA: ['Aria', 'Protagonista', 'Uma viajante a caminho de Emberfall, de raciocínio rápido e pés mais rápidos ainda.'],
    THERON: ['Theron', 'Patrulheiro', 'Um guia calejado que conhece Gloomwood melhor do que ninguém.'],
    VESK: ['Vesk', 'Antagonista', 'Uma sombra na estrada cujos planos para Emberfall ainda não estão claros.'],
    EMBERFALL: ['Emberfall', 'Cidade', 'Uma cidade murada de lampiões e comércio, construída onde três estradas se encontram.'],
    GLOOMWOOD: ['Gloomwood', 'Floresta', 'Uma floresta antiga e densa no caminho para Emberfall. Fácil de entrar, difícil de sair.'],
    EMBER_BLADE: ['Lâmina de Brasa', 'Arma', 'Uma espada curta cujo fio irradia um leve calor, mesmo no frio.'],
    TRAVELERS_CLOAK: ['Capa de viajante', 'Vestuário', 'Uma capa de lã gasta, quente contra o vento da montanha.'],
  },
  condition: { name: 'Diálogo', stage: 'Etapa', interaction: 'Interação' },
};

const de: SeedText = {
  projectName: "Mein Spiel",
  folders: { tutorial: 'Tutorial', story: 'Geschichte', world: 'Welt' },
  docs: { tutorial: 'Erste Schritte', chapter: 'Der Weg nach Emberfall' },
  tutorial: [
    { h1: 'Willkommen bei RPG Story Toolkit' },
    { p: 'Diese kurze Anleitung zeigt dir, was du alles tun kannst. Lösche sie, sobald du dich auf deine eigene Geschichte konzentrieren willst.' },
    { h2: 'Dokumente' },
    { p: 'Schreibe deine Geschichte, deine Lore und deine Notizen als Dokumente. Im Bereich **Dokumente** links fügst du Dokumente hinzu und ordnest sie in Ordnern. Diese Anleitung liegt im Ordner Tutorial, und deine Geschichte beginnt im Ordner Geschichte.' },
    { h2: 'Datenbank' },
    { p: 'Der Bereich **Datenbank** enthält deine strukturierten Spieldaten als Tabellen. Jede Tabelle (zum Beispiel Figuren) hat Datensätze, und jeder Datensatz hat Felder, die du selbst festlegst. Sieh dir die Tabelle Figuren an, dazu die Tabellen Orte und Gegenstände im Ordner Welt.' },
    { h2: 'Text mit Datensätzen verknüpfen' },
    { p: 'Markiere einen beliebigen Text in einem Dokument oder tippe einen Schrägstrich (/), um ihn mit einem Datensatz aus einer deiner Tabellen zu verknüpfen. Du kannst Gegenstände, Objekte, Personen, Orte und mehr verknüpfen. **Verknüpfter Text zeigt den Namen des Datensatzes und bleibt mit ihm verbunden**: Wenn du den Datensatz umbenennst, ändert sich dein Text überall, wo er verknüpft ist.' },
    { h2: 'Bedingungen' },
    { p: 'Bedingungen ordnen deinen eigenen Feldern (etwa **Phase** und **Interaktion**) ein Ergebnis zu, zum Beispiel eine Textzeile, einen Wert oder den Spaltenwert eines Datensatzes. Das hilft bei Verzweigungen und Abläufen in deinem Spiel. Öffne links den Bereich Bedingungen, um die Beispielbedingung Dialog zu sehen, oder lege eine eigene an.' },
    { h2: "Im eigenen Format deiner Engine" },
    { p: "Alles hier wird als Dateien gespeichert, die dein Spiel lesen kann. Öffne **Datei** und dann **Engine-Dateien** und wähle deine Engine: Godot-Ressourcen, Unity-Assets, RPG-Maker-MZ-Daten, CSV für Unreal oder Ink- und Yarn-Skripte für Dialoge. In der Desktop-App werden die Dateien bei jedem Speichern aktualisiert, sodass dein Spiel Änderungen schon beim Schreiben übernimmt. In der Web-App lädst du sie als ZIP herunter." },
    { h2: 'Medien' },
    { p: "Hänge Bilder, Sprites, Sounds und 3D-Modelle an einen Datensatz, etwa ein Porträt oder ein Kartenbild. Spritesheets und nummerierte Einzelbilder laufen als Animation, und 3D-Modelle (glTF, FBX, OBJ, VOX und mehr) drehen sich in einer Vorschau. Alles, was du hinzufügst, erscheint im Bereich Medien." },
    { h2: 'Zeitleiste' },
    { p: 'Öffne Werkzeuge und dann Zeitleiste. Es gibt zwei Layouts, zwischen denen du wechseln kannst. **Abschnitte** reiht die Handlungsschritte von links nach rechts auf (benenne jeden nach deinen Akten, Kapiteln oder Quests). **Linie** ist eine einzelne Spur, auf der Dokumente zu verschiebbaren Balken werden und Datensätze als Punkte oder Spannen angeheftet sind, die du verschieben und in der Länge ändern kannst.' },
    { h2: 'Weltkarte' },
    { p: 'Öffne Werkzeuge und dann Weltkarte, um eine Welt anzulegen, ein Kartenbild festzulegen und Pins für Dokumente und Datensätze zu setzen. Die Karte ist eine Fläche, die du verschieben und zoomen kannst. Klicke mit der rechten Maustaste auf einen Pin, um ihm ein **Symbol und eine Farbe** zu geben, eine private **Notiz** hinzuzufügen, die beim Anklicken erscheint, eine **Region** um ihn **zu zeichnen** (eine farbige Fläche, die du danach verschieben oder umformen kannst) oder ihn zu löschen.' },
    { p: '**Pins** listet alle Pins der Karte mit Suche und Ebenenschaltern auf; ein Klick fliegt zum Pin. Mit **Messen** klickst du eine Route ab und liest ihre Länge ab; leg einmal einen Maßstab fest, dann siehst du Meilen, Wegstunden oder jede Einheit, die du möchtest, und dazu, wie viele Tage die Reise zu Fuß, zu Pferd oder per Schiff dauert (unter Reisegeschwindigkeiten… legst du eigene fest). Hat ein Ort eine eigene Karte, bietet sein Pin **Karte öffnen**, so gelangst du von der Weltkarte in eine Stadt und wieder zurück.' },
    { p: 'Mit **Text** schreibst du Namen direkt auf die Karte, etwa für ein Meer, ein Gebirge oder eine Straße. Wähle Größe, Farbe, Winkel, Kursivschrift oder gesperrte Großbuchstaben; der Text wächst und schrumpft mit der Karte, und du kannst ihn verschieben oder per Doppelklick bearbeiten. Tastenkürzel: F passt die Karte ein, M misst, P öffnet die Pinliste, T fügt Text hinzu und V öffnet die Spieleransicht.' },
    { h2: 'Datensätze als Seiten' },
    { p: 'Klicke mit der rechten Maustaste auf einen Datensatz und wähle **Als Seite bearbeiten**, um ihn wie ein Dokument zu öffnen, mit seinen Eigenschaften, einer formatierten Beschreibung, die du verknüpfen kannst, und einem Medien-Karussell. Ein Klick auf einen Datensatz auf der Karte oder in der Zeitleiste öffnet ihn genauso.' },
    { h2: 'Nebeneinander' },
    { p: 'Alt+Klick auf etwas in der Seitenleiste oder auf ein verlinktes Wort im Text **öffnet es daneben**: ein anderes Dokument, einen Eintrag, eine Tabelle oder eine Bedingung. Rechtsklick und Daneben öffnen macht dasselbe, und in der Web-App kann das Menü Werkzeuge auch die Zeitleiste oder die Weltkarte daneben öffnen. Mit dem ✕ eines Bereichs bist du wieder bei einem.' },
    { h2: 'Ein Wiki veröffentlichen' },
    { p: 'In der Web-App kannst du ein übersichtliches, schreibgeschütztes Wiki deines Projekts veröffentlichen und mit deinen Spielern oder deinem Team teilen. Karten im Wiki zeigen ihre Pins und alle Regionen, die du gezeichnet hast. Markiere einen Spoiler oder geheime Lore und klicke in der Werkzeugleiste auf **Schwärzen**: Du siehst den Text weiterhin, das Wiki zeigt nur einen schwarzen Balken.' },
    { h2: "Deine KI verbinden" },
    { p: "Klicke oben auf **Deine KI verbinden**, damit Claude, ChatGPT, Cursor oder ein anderer Assistent dieses Projekt lesen und bearbeiten kann, zum Beispiel um eine Tabelle mit Gegenständen zu füllen oder eine Quest zu entwerfen. Er hält sich an dieselben Regeln wie die App, und seine Änderungen erscheinen hier. In der Desktop-App ist das kostenlos, im Web Teil von Pro." },
    { h2: 'Dein Projekt mitnehmen' },
    { p: 'Wähle **Datei** und dann **Projekt exportieren**, um eine einzelne Datei mit all deinen Medien zu speichern, die du in der anderen Version der App (Desktop oder Web) importieren kannst.' },
    { p: "Das war die Tour. Viel Spaß mit deinem Spiel." },
  ],
  chapterHeading: 'Kapitel 1: Der Weg nach Emberfall',
  chapter: [
    'Stundenlang stieg der Weg an, bis die Bäume endlich dem offenen Himmel wichen. Tief unten flackerten die Lichter von [Emberfall](EMBERFALL) in der Dämmerung.',
    '[Aria](ARIA) zog ihren [Mantel](CLOAK) enger und ging weiter. [Theron](THERON), der alte Waldläufer, folgte ein paar Schritte hinter ihr, eine Hand nie weit von seiner Klinge.',
    '„Vor Einbruch der Nacht sollten wir das Tor erreichen“, sagte Aria.',
    '„Bleib dicht bei mir. Dieser Wald ist nicht so leer, wie er aussieht“, erwiderte Theron.',
    'Als sie den Kamm überquerten, waren die ersten Sterne erschienen, und die eigentliche Reise hatte gerade erst begonnen.',
  ],
  quotes: { aria: 'Vor Einbruch der Nacht sollten wir das Tor erreichen', theron: 'Bleib dicht bei mir. Dieser Wald ist nicht so leer, wie er aussieht' },
  tables: { characters: 'Figuren', locations: 'Orte', items: 'Gegenstände' },
  fields: { name: 'Name', role: 'Rolle', type: 'Typ', description: 'Beschreibung' },
  records: {
    ARIA: ['Aria', 'Hauptfigur', 'Eine Reisende auf dem Weg nach Emberfall, schlagfertig und noch schneller auf den Beinen.'],
    THERON: ['Theron', 'Waldläufer', 'Ein wettergegerbter Führer, der den Gloomwood besser kennt als irgendwer sonst.'],
    VESK: ['Vesk', 'Gegenspieler', 'Ein Schatten auf der Straße, dessen Pläne für Emberfall noch im Dunkeln liegen.'],
    EMBERFALL: ['Emberfall', 'Stadt', 'Eine ummauerte Stadt voller Laternen und Handel, erbaut dort, wo sich drei Straßen treffen.'],
    GLOOMWOOD: ['Gloomwood', 'Wald', 'Ein dichter, alter Wald vor den Toren von Emberfall. Leicht hinein, schwer wieder heraus.'],
    EMBER_BLADE: ['Glutklinge', 'Waffe', 'Ein Kurzschwert, dessen Schneide selbst in der Kälte schwach warm glüht.'],
    TRAVELERS_CLOAK: ['Reisemantel', 'Kleidung', 'Ein abgetragener Wollmantel, der warm gegen den Bergwind hält.'],
  },
  condition: { name: 'Dialog', stage: 'Phase', interaction: 'Interaktion' },
};

const hi: SeedText = {
  projectName: "मेरा गेम",
  folders: { tutorial: 'ट्यूटोरियल', story: 'कहानी', world: 'दुनिया' },
  docs: { tutorial: 'शुरुआत करें', chapter: 'एम्बरफ़ॉल की राह' },
  tutorial: [
    { h1: 'RPG Story Toolkit में आपका स्वागत है' },
    { p: 'यह छोटी-सी गाइड बताती है कि आप क्या-क्या कर सकते हैं। जब आप अपनी कहानी पर ध्यान देने के लिए तैयार हों, इसे कभी भी मिटा दें।' },
    { h2: 'दस्तावेज़' },
    { p: 'अपनी कहानी, लोर और नोट्स को दस्तावेज़ों के रूप में लिखें। बाईं ओर के **दस्तावेज़** पैनल से दस्तावेज़ जोड़ें और उन्हें फ़ोल्डरों में व्यवस्थित करें। यह गाइड ट्यूटोरियल फ़ोल्डर में है, और आपकी कहानी कहानी फ़ोल्डर से शुरू होती है।' },
    { h2: 'डेटाबेस' },
    { p: '**डेटाबेस** पैनल आपके गेम का संरचित डेटा टेबलों में रखता है। हर टेबल (जैसे पात्र) में रिकॉर्ड होते हैं, और हर रिकॉर्ड में वे फ़ील्ड होते हैं जो आप तय करते हैं। पात्र टेबल देखें, और दुनिया फ़ोल्डर में रखी स्थान और वस्तुएँ टेबल भी।' },
    { h2: 'टेक्स्ट को रिकॉर्ड से लिंक करना' },
    { p: 'किसी दस्तावेज़ में कोई भी टेक्स्ट चुनें, या स्लैश (/) टाइप करें, और उसे अपनी किसी टेबल के रिकॉर्ड से लिंक करें। आप वस्तुएँ, चीज़ें, लोग, जगहें और बहुत कुछ लिंक कर सकते हैं। **लिंक किया गया टेक्स्ट रिकॉर्ड का नाम दिखाता है और उससे जुड़ा रहता है**, इसलिए रिकॉर्ड का नाम बदलने पर हर वह जगह अपडेट हो जाती है जहाँ वह लिंक है।' },
    { h2: 'शर्तें' },
    { p: 'शर्तें आपके अपने फ़ील्ड (जैसे **चरण** और **बातचीत**) को किसी नतीजे से जोड़ती हैं, जैसे टेक्स्ट की एक पंक्ति, कोई मान, या किसी रिकॉर्ड के कॉलम का मान। इससे आपके गेम में ब्रांचिंग और घटनाओं का क्रम सँभालना आसान होता है। उदाहरण वाली संवाद शर्त देखने के लिए बाईं ओर शर्तें पैनल खोलें, या अपनी शर्त बनाएँ।' },
    { h2: "आपके इंजन का अपना फ़ॉर्मैट" },
    { p: "यहाँ की हर चीज़ ऐसी फ़ाइलों के रूप में सहेजी जाती है जिन्हें आपका गेम पढ़ सके। **फ़ाइल**, फिर **इंजन फ़ाइलें** खोलें और अपना इंजन चुनें: Godot रिसोर्स, Unity एसेट, RPG Maker MZ डेटा, Unreal के लिए CSV, या डायलॉग के लिए Ink और Yarn स्क्रिप्ट। डेस्कटॉप ऐप में हर बार सहेजने पर फ़ाइलें अपडेट होती हैं, इसलिए लिखते-लिखते ही आपका गेम बदलाव उठा लेता है। वेब ऐप में इन्हें ZIP के रूप में डाउनलोड करें।" },
    { h2: 'एसेट्स' },
    { p: "किसी रिकॉर्ड के साथ इमेज, स्प्राइट, आवाज़ें और 3D मॉडल जोड़ें, जैसे किसी किरदार का चित्र या नक्शे की इमेज। स्प्राइट शीट और नंबर वाले फ़्रेम एनिमेशन की तरह चलते हैं, और 3D मॉडल (glTF, FBX, OBJ, VOX और दूसरे) एक व्यूअर में घुमाकर देखे जा सकते हैं। आप जो भी जोड़ते हैं, वह एसेट्स पैनल में दिखता है।" },
    { h2: 'टाइमलाइन' },
    { p: 'उपकरण खोलें, फिर टाइमलाइन। इसमें दो लेआउट हैं जिनके बीच आप बदल सकते हैं। **सेक्शन** घटनाओं को बाएँ से दाएँ रखता है (हर सेक्शन का नाम अपने अंक, अध्याय या क्वेस्ट के हिसाब से बदलें)। **लाइन** एक ही ट्रैक है, जहाँ दस्तावेज़ खींचने लायक पट्टियाँ बन जाते हैं और रिकॉर्ड बिंदु या अवधि के रूप में लगते हैं, जिन्हें आप खींच सकते हैं और छोटा-बड़ा कर सकते हैं।' },
    { h2: 'विश्व मानचित्र' },
    { p: 'उपकरण खोलें, फिर विश्व मानचित्र, ताकि एक दुनिया बनाएँ, नक्शे की तस्वीर लगाएँ, और दस्तावेज़ों व रिकॉर्ड के पिन लगाएँ। नक्शा एक कैनवास है जिसे आप खिसका और ज़ूम कर सकते हैं। किसी पिन पर राइट-क्लिक करके उसे **आइकन और रंग** दें, क्लिक करने पर दिखने वाला निजी **नोट** जोड़ें, उसके चारों ओर **क्षेत्र बनाएँ** (एक रंगीन हिस्सा जिसे बाद में खींचा या नया आकार दिया जा सकता है), या उसे मिटाएँ।' },
    { p: '**पिन** नक्शे के सभी पिन खोज और लेयर टॉगल के साथ दिखाता है; किसी पर क्लिक करें तो नक्शा वहीं पहुँच जाता है। **नापें** से आप क्लिक करके रास्ता बनाते हैं और उसकी लंबाई देखते हैं; एक बार पैमाना तय करें, तो दूरी मील, लीग या आपकी पसंद की किसी भी इकाई में दिखती है, साथ ही यह भी कि पैदल, घोड़े पर या जहाज़ से कितने दिन लगेंगे (यात्रा की गति… में आप अपनी गति तय कर सकते हैं)। अगर किसी जगह का अपना नक्शा है, तो उसका पिन **नक्शा खोलें** दिखाता है, ताकि आप विश्व मानचित्र से किसी शहर तक जाएँ और वापस आएँ।' },
    { p: '**टेक्स्ट** नक्शे पर सीधे नाम लिखता है, जैसे कोई समुद्र, पर्वतमाला या सड़क। आकार, रंग, कोण, इटैलिक या फैले हुए बड़े अक्षर चुनें; टेक्स्ट नक्शे के साथ बड़ा-छोटा होता है, और आप उसे खींच सकते हैं या बदलने के लिए डबल-क्लिक कर सकते हैं। कीबोर्ड शॉर्टकट: F नक्शा फ़िट करता है, M नापता है, P पिन सूची खोलता है, T टेक्स्ट जोड़ता है और V खिलाड़ी व्यू खोलता है।' },
    { h2: 'रिकॉर्ड को पेज की तरह' },
    { p: 'किसी भी रिकॉर्ड पर राइट-क्लिक करके **पेज के रूप में संपादित करें** चुनें, ताकि वह दस्तावेज़ की तरह खुले, उसकी प्रॉपर्टीज़, फ़ॉर्मेट और लिंक किए जा सकने वाले विवरण, और एसेट्स कैरोसेल के साथ। नक्शे या टाइमलाइन पर किसी रिकॉर्ड पर क्लिक करने से भी वह इसी तरह खुलता है।' },
    { h2: 'साथ-साथ' },
    { p: 'साइडबार में किसी भी चीज़ पर, या अपने टेक्स्ट के किसी लिंक किए गए शब्द पर Alt+क्लिक करें, और उसे लिखते हुए **बगल में खोलें**: कोई और दस्तावेज़, रिकॉर्ड, टेबल या कंडीशन। राइट क्लिक करके बगल में खोलें भी यही करता है, और वेब ऐप पर टूल्स मेनू टाइमलाइन या विश्व मानचित्र को भी बगल में खोल सकता है। किसी पैन के ✕ से वापस एक पैन पर आ जाएँ।' },
    { h2: 'विकी प्रकाशित करना' },
    { p: 'वेब ऐप पर आप अपने प्रोजेक्ट की एक साफ़, केवल पढ़ने योग्य विकी प्रकाशित करके खिलाड़ियों या अपनी टीम के साथ साझा कर सकते हैं। विकी के नक्शे अपने पिन और आपके बनाए क्षेत्र दिखाते हैं। कोई स्पॉइलर या छिपी कहानी चुनें और टूलबार में **छिपाएँ** दबाएँ: आप उसे देखते रहेंगे, पर विकी सिर्फ़ एक काली पट्टी दिखाएगी।' },
    { h2: "अपना AI जोड़ें" },
    { p: "ऊपर की पट्टी में **अपना AI जोड़ें** दबाएँ ताकि Claude, ChatGPT, Cursor या कोई दूसरा असिस्टेंट इस प्रोजेक्ट को पढ़ और बदल सके, जैसे चीज़ों की टेबल भरना या किसी क्वेस्ट का मसौदा लिखना। यह ऐप के ही नियम मानता है, और इसके बदलाव यहाँ दिखते हैं। डेस्कटॉप ऐप में यह मुफ़्त है और वेब पर Pro का हिस्सा है।" },
    { h2: 'अपना प्रोजेक्ट ले जाना' },
    { p: '**फ़ाइल**, फिर **प्रोजेक्ट एक्सपोर्ट करें** से एक ही फ़ाइल सहेजें, जिसमें आपके सारे एसेट्स शामिल हों, और उसे ऐप के दूसरे संस्करण (डेस्कटॉप या वेब) में इंपोर्ट करें।' },
    { p: "बस, यही था परिचय। अपना गेम बनाने का आनंद लें।" },
  ],
  chapterHeading: 'अध्याय 1: एम्बरफ़ॉल की राह',
  chapter: [
    'रास्ता घंटों तक ऊपर चढ़ता रहा, तब जाकर पेड़ों की जगह खुला आसमान दिखा। बहुत नीचे, [एम्बरफ़ॉल](EMBERFALL) की रोशनियाँ साँझ के धुँधलके में टिमटिमा रही थीं।',
    '[आरिया](ARIA) ने [लबादा](CLOAK) कसकर लपेटा और आगे बढ़ती रही। बूढ़ा रेंजर [थेरॉन](THERON) कुछ कदम पीछे चल रहा था, उसका एक हाथ तलवार से कभी दूर नहीं होता था।',
    '"रात होने से पहले हमें फाटक तक पहुँच जाना चाहिए," आरिया ने कहा।',
    '"पास रहो। ये जंगल जितने खाली दिखते हैं, उतने हैं नहीं," थेरॉन ने जवाब दिया।',
    'जब तक उन्होंने पहाड़ी की धार पार की, पहले तारे निकल आए थे, और असली सफ़र तो अभी शुरू ही हुआ था।',
  ],
  quotes: { aria: 'रात होने से पहले हमें फाटक तक पहुँच जाना चाहिए', theron: 'पास रहो। ये जंगल जितने खाली दिखते हैं, उतने हैं नहीं' },
  tables: { characters: 'पात्र', locations: 'स्थान', items: 'वस्तुएँ' },
  fields: { name: 'नाम', role: 'भूमिका', type: 'प्रकार', description: 'विवरण' },
  records: {
    ARIA: ['आरिया', 'नायिका', 'एम्बरफ़ॉल की ओर जाती एक यात्री, तेज़ दिमाग़ वाली और उससे भी तेज़ क़दमों वाली।'],
    THERON: ['थेरॉन', 'रेंजर', 'एक अनुभवी पथप्रदर्शक, जो ग्लूमवुड को किसी भी जीवित व्यक्ति से बेहतर जानता है।'],
    VESK: ['वेस्क', 'खलनायक', 'राह पर एक परछाईं, जिसकी एम्बरफ़ॉल को लेकर योजनाएँ अभी साफ़ नहीं हैं।'],
    EMBERFALL: ['एम्बरफ़ॉल', 'शहर', 'दीयों और व्यापार का एक परकोटे वाला शहर, जो तीन सड़कों के मिलने की जगह बसा है।'],
    GLOOMWOOD: ['ग्लूमवुड', 'जंगल', 'एम्बरफ़ॉल के रास्ते में एक घना, पुराना जंगल। अंदर जाना आसान, बाहर निकलना मुश्किल।'],
    EMBER_BLADE: ['अंगार तलवार', 'हथियार', 'एक छोटी तलवार, जिसकी धार ठंड में भी हल्की-सी गर्माहट से चमकती है।'],
    TRAVELERS_CLOAK: ['यात्री का लबादा', 'पोशाक', 'ऊन का एक पुराना लबादा, जो पहाड़ी हवा में गरमाहट देता है।'],
  },
  condition: { name: 'संवाद', stage: 'चरण', interaction: 'बातचीत' },
};

const ar: SeedText = {
  projectName: "لعبتي",
  folders: { tutorial: 'دليل البدء', story: 'القصة', world: 'العالم' },
  docs: { tutorial: 'ابدأ من هنا', chapter: 'الطريق إلى إمبرفول' },
  tutorial: [
    { h1: 'مرحبًا بك في RPG Story Toolkit' },
    { p: 'يعرض هذا الدليل القصير ما يمكنك فعله. احذفه متى أصبحت مستعدًا للتركيز على قصتك.' },
    { h2: 'المستندات' },
    { p: 'اكتب قصتك وعالمها وملاحظاتك في مستندات. استخدم لوحة **المستندات** على الجانب لإضافة المستندات وتنظيمها في مجلدات. هذا الدليل موجود في مجلد «دليل البدء»، وقصتك تبدأ في مجلد «القصة».' },
    { h2: 'قاعدة البيانات' },
    { p: 'تحفظ لوحة **قاعدة البيانات** بيانات لعبتك المنظمة في جداول. لكل جدول (مثل «الشخصيات») سجلات، ولكل سجل حقول تحددها بنفسك. ألقِ نظرة على جدول «الشخصيات»، وعلى جدولَي «الأماكن» و«الأغراض» داخل مجلد «العالم».' },
    { h2: 'ربط النص بالسجلات' },
    { p: 'حدد أي نص في مستند، أو اكتب شرطة مائلة (/)، لتربطه بسجل في أحد جداولك. يمكنك ربط الأغراض والأشياء والأشخاص والأماكن وغير ذلك. **النص المرتبط يعرض اسم السجل ويبقى متصلًا به**، فإذا غيّرت اسم السجل يتحدّث نصك في كل مكان يرتبط فيه.' },
    { h2: 'الشروط' },
    { p: 'تربط الشروط حقولك الخاصة (مثل **المرحلة** و**التفاعل**) بنتيجة، كسطر نصي أو قيمة أو قيمة عمود في سجل. يساعدك ذلك على التفرّع وترتيب الأحداث في لعبتك. افتح لوحة «الشروط» على الجانب لترى شرط «الحوار» النموذجي، أو أنشئ شرطك الخاص.' },
    { h2: "بصيغة محركك نفسها" },
    { p: "يُحفظ كل ما هنا في ملفات تستطيع لعبتك قراءتها. افتح **ملف** ثم **ملفات المحرك** واختر محركك: موارد Godot، أو أصول Unity، أو بيانات RPG Maker MZ، أو CSV لـ Unreal، أو نصوص Ink وYarn للحوارات. في تطبيق سطح المكتب تُحدَّث الملفات في كل مرة تحفظ فيها، فتلتقط لعبتك التغييرات وأنت تكتب. وفي تطبيق الويب نزّلها في ملف ZIP." },
    { h2: 'الأصول' },
    { p: "أرفق بالسجل صورًا ورسومًا متحركة (Sprites) وأصواتًا ونماذج ثلاثية الأبعاد، مثل صورة شخصية أو صورة خريطة. تُعرض أوراق الرسوم والإطارات المرقّمة كرسوم متحركة، ويمكنك تدوير النماذج ثلاثية الأبعاد (glTF وFBX وOBJ وVOX وغيرها) في عارض. كل ما تضيفه يظهر في لوحة الأصول." },
    { h2: 'الخط الزمني' },
    { p: 'افتح «أدوات» ثم «الخط الزمني». له تخطيطان يمكنك التبديل بينهما. **أقسام** يرتّب الأحداث في صف (أعد تسمية كل قسم ليطابق فصولك أو مشاهدك أو مهامك). **خط** مسار واحد تصبح فيه المستندات أشرطة يمكن سحبها، وتُثبَّت السجلات كنقاط أو فترات يمكنك سحبها وتغيير طولها.' },
    { h2: 'خريطة العالم' },
    { p: 'افتح «أدوات» ثم «خريطة العالم» لإنشاء عالم وتعيين صورة الخريطة ووضع دبابيس للمستندات والسجلات. الخريطة لوحة يمكنك تحريكها وتكبيرها. انقر بزر الفأرة الأيمن على دبوس لتمنحه **أيقونة ولونًا**، أو لتضيف **ملاحظة** خاصة تظهر عند النقر عليه، أو **لترسم منطقة** حوله (مساحة ملوّنة يمكنك سحبها أو تغيير شكلها لاحقًا)، أو لتحذفه.' },
    { p: 'تعرض **الدبابيس** كل دبابيس الخريطة مع بحث ومفاتيح للطبقات؛ انقر على أحدها لتنتقل إليه. تتيح لك أداة **قياس** رسم مسار بالنقر ومعرفة طوله؛ عيّن مقياسًا مرة واحدة فتظهر المسافة بالأميال أو الفراسخ أو أي وحدة تريدها، ومعها عدد أيام الرحلة سيرًا أو على ظهر الخيل أو بالسفينة (ومن «سرعات السفر…» تضبط سرعاتك). وإذا كان لمكانٍ خريطته الخاصة، يعرض دبوسه **افتح الخريطة**، فتنتقل من خريطة العالم إلى مدينة ثم تعود.' },
    { p: 'تكتب أداة **نص** الأسماء مباشرة على الخريطة، مثل بحر أو سلسلة جبال أو طريق. اختر الحجم واللون والزاوية والخط المائل أو الأحرف الكبيرة المتباعدة؛ يكبر النص ويصغر مع الخريطة، ويمكنك سحبه أو النقر عليه مرتين لتعديله. اختصارات لوحة المفاتيح: F لملاءمة الخريطة، وM للقياس، وP لقائمة الدبابيس، وT لإضافة نص، وV لعرض اللاعبين.' },
    { h2: 'السجلات كصفحات' },
    { p: 'انقر بزر الفأرة الأيمن على أي سجل واختر **تحرير كصفحة** لتفتحه مثل مستند، مع خصائصه ووصف منسّق يمكنك تنسيقه وربطه، وعارض للأصول. والنقر على سجل في الخريطة أو الخط الزمني يفتحه بالطريقة نفسها.' },
    { h2: 'جنبًا إلى جنب' },
    { p: 'اضغط Alt مع النقر على أي عنصر في الشريط الجانبي، أو على كلمة مرتبطة في نصك، **لفتحه بجانب** ما تكتبه: مستند آخر أو سجل أو جدول أو شرط. النقر بزر الفأرة الأيمن ثم «فتح بجانب» يفعل الشيء نفسه، وفي تطبيق الويب يمكن لقائمة «أدوات» أيضًا فتح الخط الزمني أو خريطة العالم بجانبك. أغلق أي لوحة بعلامة ✕ للعودة إلى لوحة واحدة.' },
    { h2: 'نشر ويكي' },
    { p: 'في تطبيق الويب يمكنك نشر ويكي أنيق للقراءة فقط عن مشروعك لتشاركه مع اللاعبين أو فريقك. تعرض الخرائط في الويكي دبابيسها وأي مناطق رسمتها. حدد حرقًا أو قصة خفية واضغط **حجب** في شريط الأدوات: تبقى ظاهرة لك، لكن الويكي يعرض شريطًا أسود فقط.' },
    { h2: "اربط ذكاءك الاصطناعي" },
    { p: "اضغط **اربط ذكاءك الاصطناعي** في الشريط العلوي ليتمكن Claude أو ChatGPT أو Cursor أو أي مساعد آخر من قراءة هذا المشروع وتعديله، مثلًا لملء جدول للعناصر أو كتابة مسودة لمهمة. يتبع القواعد نفسها التي يتبعها التطبيق، وتظهر تغييراته هنا. مجاني في تطبيق سطح المكتب وجزء من Pro على الويب." },
    { h2: 'نقل مشروعك' },
    { p: 'استخدم **ملف** ثم **تصدير المشروع** لحفظ ملف واحد يضم كل أصولك، يمكنك استيراده في النسخة الأخرى من التطبيق (سطح المكتب أو الويب).' },
    { p: "انتهت الجولة. استمتع بصنع لعبتك." },
  ],
  chapterHeading: 'الفصل الأول: الطريق إلى إمبرفول',
  chapter: [
    'ظل الطريق يصعد لساعات قبل أن تنحسر الأشجار عن سماء مفتوحة. وفي الأسفل البعيد، كانت أضواء [إمبرفول](EMBERFALL) تتلألأ في الغسق.',
    'شدّت [آريا](ARIA) [عباءتها](CLOAK) حولها وواصلت السير. وكان [ثيرون](THERON)، الجوّال العجوز، يمشي خلفها ببضع خطوات، ويده لا تبتعد أبدًا عن سيفه.',
    '«ينبغي أن نبلغ البوابة قبل حلول الليل»، قالت آريا.',
    '«ابقي قريبة. هذه الغابة ليست خالية كما تبدو»، أجاب ثيرون.',
    'وحين عبرا الحافة، كانت النجوم الأولى قد ظهرت، ولم تكن الرحلة الحقيقية قد بدأت إلا للتو.',
  ],
  quotes: { aria: 'ينبغي أن نبلغ البوابة قبل حلول الليل', theron: 'ابقي قريبة. هذه الغابة ليست خالية كما تبدو' },
  tables: { characters: 'الشخصيات', locations: 'الأماكن', items: 'الأغراض' },
  fields: { name: 'الاسم', role: 'الدور', type: 'النوع', description: 'الوصف' },
  records: {
    ARIA: ['آريا', 'البطلة', 'مسافرة في طريقها إلى إمبرفول، حاضرة الذهن وأسرع منه خطوًا.'],
    THERON: ['ثيرون', 'جوّال', 'دليل خبير يعرف غابة الظلال أفضل من أي إنسان حي.'],
    VESK: ['فيسك', 'الخصم', 'ظلّ على الطريق لم تتضح بعد خططه تجاه إمبرفول.'],
    EMBERFALL: ['إمبرفول', 'مدينة', 'مدينة مسوّرة من القناديل والتجارة، بُنيت حيث تلتقي ثلاث طرق.'],
    GLOOMWOOD: ['غابة الظلال', 'غابة', 'غابة قديمة كثيفة على الطريق إلى إمبرفول. دخولها سهل والخروج منها صعب.'],
    EMBER_BLADE: ['نصل الجمر', 'سلاح', 'سيف قصير يتوهّج حدّه بدفء خافت، حتى في البرد.'],
    TRAVELERS_CLOAK: ['عباءة المسافر', 'ملبس', 'عباءة صوفية بالية تقي من رياح الجبال.'],
  },
  condition: { name: 'الحوار', stage: 'المرحلة', interaction: 'التفاعل' },
};

const SEED_TEXTS: Record<string, SeedText> = { en, zh, es, de, pt, hi, ar, ja };

/** Starter text for a language code; unknown codes get English. */
export function seedTextFor(lang: string | undefined): SeedText {
  return SEED_TEXTS[lang ?? ''] ?? en;
}

/** True when a title is one of the example project's own documents (any language). */
export function isSeedDocTitle(title: string): boolean {
  return Object.values(SEED_TEXTS).some((t) => t.docs.tutorial === title || t.docs.chapter === title);
}

/** Whether a language writes right to left (only Arabic among the app's languages). */
export const isRtlLang = (lang: string | undefined) => lang === 'ar';

/**
 * The app's current UI language, read the same way as `detectInitialLang` in
 * i18n.tsx (saved choice, else the browser's), without importing React.
 */
export function currentSeedLang(): string {
  try {
    if (typeof window === 'undefined') return 'en';
    const saved = window.localStorage.getItem('evenstory_lang');
    if (saved && SEED_TEXTS[saved]) return saved;
    const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return SEED_TEXTS[nav] ? nav : 'en';
  } catch {
    return 'en';
  }
}
