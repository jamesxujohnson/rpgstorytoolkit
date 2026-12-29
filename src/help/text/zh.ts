import type { HelpArticleText } from "../helpContent";

const zh: Record<string, HelpArticleText> = {
  documents: {
    title: "文档",
    summary: "写下你的剧情、设定、任务和设计笔记，并用文件夹整理。",
    keywords: "写作 剧情 设定 章节 文件夹 标题 加粗 列表 涂黑 剧透 markdown",
    blocks: [
      { p: "文档是游戏文字的家：章节、任务大纲、角色背景、设计笔记。每篇文档都会以 Markdown 文件保存在 `documents/` 中，你的引擎或团队也能直接读取。" },
      { h: "新建与整理" },
      { steps: [
        "点击侧栏 **文档** 标题上的 **+** 新建一篇。",
        "把文档拖进文件夹，或右键 → **移动到文件夹…**。文件夹可以多层嵌套。",
        "双击名称（或按 **F2**）重命名。",
      ] },
      { h: "写作" },
      { list: [
        "工具栏有加粗、斜体、标题、项目符号和编号列表以及分隔线。输入 `- ` 或 `1. ` 即可开始列表。",
        "输入 `/` 把词语链接到记录（见 **把文字链接到记录**）。",
        "**涂黑** 会让一段文字完全不出现在公开维基上；**剧透** 会模糊显示，读者点击后才能看到。你自己的文件保留原文。",
      ] },
      { tip: "按 **Ctrl/⌘+K** 输入即可查找任何内容：按名称查找文档、数据表、记录和条件，也能查找文档、记录文本和对话台词中的词句。打开结果会直接跳到那个位置。" },
    ],
  },
  linking: {
    title: "把文字链接到记录",
    summary: "把文中的名字变成指向角色、地点或物品的活链接。",
    keywords: "链接 标签 提及 斜杠 记录选择器 引用",
    blocks: [
      { p: "链接把你的文字和数据连在一起。当文档写到“艾莉亚”时，它可以指向 ARIA 记录，于是改名会更新每一处提及，引擎文件里也会带上这个链接。" },
      { steps: [
        "在文档、记录描述、条件台词或文本单元格中输入 `/`。",
        "开始输入名字。用 **Tab** 切换数据表，然后按 **Enter** 链接。",
        "没有匹配？选择 **创建“…”** 当场新建记录。",
      ] },
      { p: "也可以选中已经写好的文字，按 **Ctrl/⌘+L**（或点链接按钮）来链接。" },
      { p: "点击链接标签可以预览记录、打开它、在旁边打开、更换或取消链接。**Alt+点击** 会在第二个窗格中打开。" },
      { tip: "在引擎文件中，链接会保存为文字、所在位置和记录的 ID，方便游戏高亮名字或打开图鉴条目。" },
    ],
  },
  tables: {
    title: "数据表和记录",
    summary: "把结构化的游戏数据（角色、物品、敌人、任务）保存为记录表。",
    keywords: "数据库 数据表 记录 行 列 字段 id 属性 物品 敌人 表格 paste import google sheets excel csv",
    blocks: [
      { p: "**数据库** 存放你的游戏数据。一张表（角色、物品、敌人…）有你自定义的列，每一行是一条记录，带有像 `ARIA` 或 `IRON_SWORD` 这样的 **ID**。游戏按 ID 查找记录，所以改名不会影响它。" },
      { h: "建一张表" },
      { steps: [
        "点击 **数据库** 标题上的 **+** 新建数据表。",
        "用 **列** 添加字段：短文本、长文本、数字或真/假。短文本单元格可以用 `/` 链接记录。",
        "用 **+ 记录** 添加行。输入名称后按 **Enter** 继续下一条；在你自己填写 ID 之前，ID 会取自名称。",
      ] },
      { h: "日常使用" },
      { list: [
        "**在表中查找** 按任意词筛选；列上的 **⋯** 可以排序。两者都不会改变保存的顺序。",
        "**列**（或 **⋯** → 在此表中隐藏）只整理你自己的视图，绝不影响百科、记录页面或游戏文件。",
        "将鼠标移到一行上并点击 **打开**（或在单元格中按 **Ctrl/⌘+Enter**），打开包含所有属性和富文本描述的完整页面。",
        "像电子表格一样移动：**Enter** 或 **↓** 到下一行，**Shift+Enter** 或 **↑** 到上一行，**Tab** 到下一个单元格，**Esc** 离开单元格。",
        "数据在 Google 表格或 Excel 里？复制这些行，粘贴到表中即可。如果第一行是列名，缺少的列会自动创建；**ID** 已存在的行会更新对应的记录。粘贴后几秒内可以点击 **撤销**。",
        "**素材** 列存放每条记录的图片、精灵图、音频和 3D 模型。",
        "拖动行即可调整顺序；这就是引擎文件中的顺序。",
      ] },
      { tip: "保存时每张表都会写入 `tables/<表名>.json`（以及你开启的其他引擎格式）。" },
    ],
  },
  conditions: {
    title: "条件和对话",
    summary: "把游戏状态（幕、阶段、说话人…）对应到台词、数值或记录的变化。",
    keywords: "对话 条件 剧本 表格 说话人 分支 台词 任务状态",
    blocks: [
      { p: "条件回答“当……时会发生什么？”。你选择字段（例如 **Stage** 和 **Interaction**），每个条目为一种组合给出结果：一句台词、一个数值，或对某条记录某一列的修改。**Dialogue** 就是带说话人的条件。" },
      { h: "写一个条件" },
      { steps: [
        "在侧栏打开 **条件** 并选择一个，或点击 **+** 新建。",
        "用 **字段** 设置条目依赖什么（数字、文本、真/假或某条记录）。",
        "在 **剧本** 视图里像写剧本一样写台词：**Enter** 用同一说话人新增下一行，**新建块** 进入下一场景。",
        "切换到 **表格** 视图，每个条目一行，每个字段一列。",
      ] },
      { p: "每行的 **⋯** 菜单可以更改类型（文本、数值或设置记录的列），或给这一行单独的说话人和字段。" },
      { tip: "条件保存为 `conditions/<名称>.json`，按字段值嵌套，也可以导出为 Ink 或 Yarn 脚本。" },
    ],
  },
  assets: {
    title: "素材、精灵图和 3D 模型",
    summary: "给记录附上图片、精灵表、动画、音频和 3D 模型。",
    keywords: "素材 图片 精灵 精灵表 动画 帧 aseprite 3d 模型 gltf glb fbx vox 音频 上传",
    blocks: [
      { p: "任何文件都可以属于一条记录：立绘、精灵表、音效、3D 模型。把文件拖到记录页面、它的 **素材** 单元格，或素材浏览器（数据表顶部的 **记录 / 素材** 切换）上。" },
      { list: [
        "**动画：** 编号的帧（`walk1.png`、`walk2.png`…）会作为一个动画播放。精灵表会根据文件名（`_strip8`）、Aseprite 或 TexturePacker 的 JSON，或帧之间的空隙自动识别。",
        "**3D 模型：** glTF/GLB、FBX、OBJ、COLLADA、STL、PLY 和 MagicaVoxel `.vox` 都能预览，支持环绕查看、动画片段和线框。",
        "点击任意文件打开完整查看器：缩放、播放、设置网格、设为记录图标。",
      ] },
      { h: "在桌面版中" },
      { p: "记录的文件位于项目文件夹中的 `assets/<表名>/<ID>/`。你可以直接在访达或资源管理器里把文件放进这些文件夹；回到应用时，它会识别新增、移动、重命名和删除的文件。" },
    ],
  },
  timeline: {
    title: "时间线",
    summary: "按顺序排布你的故事：分段放置文档，或在一条可拖动的线上排列。",
    keywords: "时间线 顺序 章节 幕 分段 甘特 线性 序列",
    blocks: [
      { p: "从 **工具 → 打开时间线** 打开。顶部可以切换两种布局。" },
      { list: [
        "**分段：** 按顺序排列的卡片（幕、章、天）。用分段的 **+** 添加文档、记录或封面图片，用 **⋯** 重命名、插入或删除。可以在分段之间拖动文档。",
        "**线性：** 一条自由的线，文档是可以拖动和拉伸的条，记录是点或区间。用 **添加文档** / **添加记录**，然后点击线上要放的位置。",
      ] },
      { tip: "在桌面版中时间线会在独立窗口中打开，你可以把它放到第二块屏幕上。" },
    ],
  },
  worldmap: {
    title: "世界地图",
    summary: "把你的世界地图放进应用，在上面钉上文档、记录和文字标签。",
    keywords: "地图 图钉 区域 战争迷雾 玩家视图 测量 比例尺 旅行 标签",
    blocks: [
      { p: "从 **工具 → 打开世界地图** 打开。地图属于一条记录（你的世界、一座城市、一个地下城），所以钉在世界地图上的城市可以打开它自己的地图。" },
      { steps: [
        "给它一张图片（拖放、粘贴或选择），或从空白的**羊皮纸**、**海图**或**网格**开始。然后命名或选择一条记录，再点**创建地图**。",
        "选择工具：**文档图钉 (D)**、**记录图钉 (R)**、**文字 (T)** 或 **测量 (M)**，然后点击地图。",
        "右键图钉可以设置图标、颜色、私人备注，或对玩家隐藏。",
      ] },
      { list: [
        "**测量** 一条路线，然后 **用这条线设置比例尺**，就能得到距离和旅行时间。",
        "**视图 → 玩家视图** 会隐藏秘密图钉；**战争迷雾** 让你随着玩家探索逐步揭开区域。",
        "**图钉 (P)** 列出地图上的所有内容；点击即可飞到那里。",
      ] },
    ],
  },
  wiki: {
    title: "公开维基",
    summary: "把选定的文档和数据表发布成玩家可以阅读的网站。",
    keywords: "维基 发布 网站 分享 粉丝 涂黑 剧透 seo 布局 主题",
    blocks: [
      { p: "把你的设定变成粉丝维基，地址是 `app.rpgstorytoolkit.com/<你的名称>`，带搜索、记录页面、反向链接和地图。每次保存都会更新。" },
      { steps: [
        "**文件 → 发布为维基…**。",
        "勾选要包含的文档和数据表，选择地址、布局、配色和封面。",
        "按 **以访客身份预览** 检查一下，然后点 **发布**。",
      ] },
      { list: [
        "在编辑器中 **涂黑** 的文字完全不会出现在维基上；**剧透** 会模糊显示，点击后可见。",
        "列或属性上的地球按钮可以在维基上显示、涂黑或隐藏它（例如首领的血量）。",
        "标为秘密的地图图钉和图钉备注永远不会出现在维基上。",
      ] },
      { tip: "发布需要 Pro。在桌面版中，维基从你同步到网页的副本发布。" },
    ],
  },
  sync: {
    title: "桌面版、网页版和同步",
    summary: "项目存在哪里、备份如何工作，以及桌面版与网页版的同步。",
    keywords: "同步 桌面 网页 备份 恢复 离线 文件夹 pro 合并 冲突",
    blocks: [
      { p: "**桌面版** 把每个项目保存在你电脑上的一个文件夹里，每次保存都会在那里写入普通的游戏文件。它免费，并且可以离线使用。**网页版** 把项目保存在你的账户中。" },
      { p: "有了 Pro，你可以把桌面项目和网页连接起来：顶栏的 **同步标签** 显示状态，并打开“这个项目在哪里”。" },
      { list: [
        "**立即同步** 会逐项合并两边。如果同一内容在两处都被修改，两个版本都会保留，你可以在 **查看** 中选择一个。",
        "**自动** 会在每次保存几秒后同步。",
        "每次合并或拉取前都会先做备份。**文件 → 恢复备份…** 可以找回。",
        "同一个项目在两处打开时，一处编辑，另一处会跟着更新。",
      ] },
    ],
  },
  ai: {
    title: "连接你的 AI",
    summary: "让 Claude、ChatGPT、Cursor 等 AI 应用读取和编辑你的项目。",
    keywords: "ai mcp claude chatgpt cursor 助手 智能体 连接",
    blocks: [
      { p: "你的 AI 助手可以读取文档和数据表，并像你一样进行编辑：添加记录、链接名字、写对话。修改会立即出现在应用里。" },
      { steps: [
        "点击顶栏右侧的 **连接你的 AI**。",
        "选择 **Claude**、**ChatGPT** 或 **Cursor、Claude Code 等**，按显示的步骤操作。",
        "问助手类似“列出我项目中的角色”的问题来确认连接成功。",
      ] },
      { list: [
        "**桌面版：** 免费。Claude Desktop 可以一键安装扩展，直接处理你的本地项目。",
        "**网页版：** Pro。把菜单中显示的连接器地址添加到你的 AI 应用并登录。",
        "AI 修改前会先保存一份项目备份。",
      ] },
    ],
  },
  shortcuts: {
    title: "键盘快捷键",
    summary: "最省时间的几个按键。",
    keywords: "键盘 快捷键 按键 热键",
    blocks: [
      { list: [
        "**Ctrl/⌘+K：** 搜索名称和你写下的所有内容",
        "**Ctrl/⌘+Shift+F：** 在整个项目中搜索所选文字",
        "**Ctrl/⌘+\\：** 在当前页面旁边打开内容",
        "**Alt+点击** 侧栏项目或链接：在旁边打开",
        "**/**：输入时链接记录",
        "**Ctrl/⌘+L：** 链接选中的文字",
        "**Ctrl/⌘+B / I：** 加粗 / 斜体",
        "**Ctrl/⌘+Shift+X：** 涂黑选中内容",
        "**F2：** 重命名选中的侧栏项目",
        "**Ctrl/⌘+S：** 立即保存",
        "**F1：** 打开帮助中心",
        "世界地图：**D** 文档图钉，**R** 记录图钉，**T** 文字，**M** 测量，**P** 图钉列表，**V** 玩家视图，**F** 适应窗口",
      ] },
    ],
  },

  "engine-overview": {
    title: "游戏如何读取你的项目",
    summary: "文件写在哪里、该选哪些格式，以及保证安全的规则。",
    keywords: "引擎 文件 导出 格式 文件夹 json csv zip 游戏文件 设置",
    blocks: [
      { p: "你写的一切都会保存为引擎能读取的普通文件：数据表是数据，条件是对话数据，文档是 Markdown，素材是普通文件。你继续在 RPG Story Toolkit 中写作，游戏读取结果。" },
      { h: "1. 选择格式" },
      { p: "打开 **文件 → 引擎文件…**，点击你的引擎，合适的格式会自动勾选（JSON 和 Markdown 始终可用）。每种额外格式都有自己的文件夹，例如 `godot/` 或 `unity/`。" },
      { h: "2. 把文件放到游戏能看到的位置" },
      { list: [
        "**桌面版：** 项目就是一个文件夹，每次保存都会重写。把它放在游戏项目里（例如 Godot 的 `res://story` 或 Unity 的 `Assets/Story`），引擎会在你工作时自动读取更改。",
        "**网页版：** 在同一对话框中点 **下载 ZIP**（或 **文件 → 导出 → 引擎文件**），然后解压到游戏项目中。",
      ] },
      { h: "3. 按 ID 读取记录" },
      { p: "用记录的 **ID**（`ARIA`、`IRON_SWORD`）查找，而不是名字。给角色改名时 ID 不会变。" },
      { tip: "请在应用中编辑，而不是编辑生成的文件：它们每次保存都会重写。如果文件在应用外被改动，替换前会先复制到 `.evenstory/backups/engine-edits/`。RPG Maker 数据库是例外：它是双向同步的。" },
    ],
  },
  godot: {
    title: "Godot",
    summary: "把数据表和条件作为带类型的 Godot 资源（.tres）加载。",
    keywords: "godot gdscript tres 资源 res://",
    blocks: [
      { steps: [
        "**文件 → 引擎文件…** → 点击 **Godot**，开启 Godot 格式。",
        "桌面版：在 Godot 项目文件夹中创建（或移动）你的项目，例如 `my_game/story/`。网页版：把下载的文件解压到那里。",
        "Godot 会导入 `story/godot/rpgst_table.gd` 和 `rpgst_condition.gd`，它们提供 `RpgstTable` 和 `RpgstCondition` 类。",
        "加载数据表并按 ID 读取记录：",
      ] },
      { code: "godotTable" },
      { p: "条件（包括 Dialogue）用法相同。`lookup` 先传说话人的记录 ID，再依次传每个字段的值：" },
      { code: "godotCondition" },
      { p: "更喜欢纯数据？JSON 文件在 Godot 中同样可用：" },
      { code: "godotJson" },
      { tip: "文件夹中的数据表保留文件夹结构：World 文件夹里的 Locations 表是 `godot/tables/world/locations.tres`。保存后文件变化时 Godot 会重新加载资源。" },
    ],
  },
  unity: {
    title: "Unity",
    summary: "把数据表和条件作为 ScriptableObject 资源拖进 Inspector。",
    keywords: "unity c# csharp scriptableobject asset inspector",
    blocks: [
      { steps: [
        "**文件 → 引擎文件…** → 点击 **Unity**，开启 Unity 格式。",
        "桌面版：把项目文件夹放进 Unity 项目的 `Assets` 文件夹，例如 `Assets/Story`。网页版：把下载的文件解压到那里。",
        "Unity 会编译 `Story/unity/RpgstTable.cs` 和 `RpgstCondition.cs`（命名空间 `RpgStoryToolkit`）。",
        "在脚本中添加公共的 `RpgstTable` 或 `RpgstCondition` 字段，把 `Story/unity/Tables` 或 `Story/unity/Conditions` 中的 `.asset` 拖上去。",
      ] },
      { code: "unity" },
      { list: [
        "`Get`、`GetInt`、`GetFloat` 和 `GetBool` 按列名读取。",
        "条件上的 `Find(...)` 先传说话人的记录 ID，再传每个字段的值，返回所有匹配条目（`kind`、`value`，列结果还有 `collection`、`record`、`field`）。",
      ] },
      { tip: "保存后切回编辑器时，Unity 会重新导入这些资源。" },
    ],
  },
  unreal: {
    title: "Unreal Engine",
    summary: "从 CSV 把数据表导入为 DataTable。",
    keywords: "unreal ue5 datatable csv 结构体 蓝图 c++",
    blocks: [
      { steps: [
        "**文件 → 引擎文件…** → 点击 **Unreal**，开启 CSV。",
        "在 Unreal 中创建一个结构体（蓝图 **Structure**，或基于 `FTableRowBase` 的 C++ 结构体），为需要的每一列添加同名字段（`Name`、`Role`…）。不要包含 `ID`。",
        "把 `csv/tables/characters.csv` 拖进内容浏览器，选择 **DataTable** 和你的结构体。",
        "第一列 **ID** 会成为行名，所以按 ID 查找行。",
      ] },
      { code: "unrealBlueprint" },
      { code: "unrealCpp" },
      { p: "应用保存新数据后，右键 DataTable → **Reimport**。想让它自动进行，就在编辑器偏好设置中开启 **Auto Reimport**，并把项目文件夹放在 Unreal 项目中。" },
      { tip: "结构体中没有的列会被跳过并给出警告，所以只需添加游戏用到的字段。`_icon` 和 `_links` 列只在记录有图标或链接名字时出现。" },
    ],
  },
  gamemaker: {
    title: "GameMaker",
    summary: "把 JSON 文件作为包含文件读取。",
    keywords: "gamemaker gml json 包含文件 datafiles",
    blocks: [
      { steps: [
        "JSON 默认开启，无需额外设置。",
        "把项目文件夹放进 GameMaker 项目的 `datafiles` 文件夹（例如 `datafiles/story`），这些文件就会作为 **包含文件** 一起打包。网页版：把下载的文件解压到那里。",
        "用 `buffer_load` 和 `json_parse` 加载文件：",
      ] },
      { code: "gamemaker" },
      { tip: "列名会变成结构体字段，所以 `_c.Name` 可以直接用。名字里有空格时用 `[$ \"…\"]`。" },
    ],
  },
  rpgmaker: {
    title: "RPG Maker MZ / MV",
    summary: "把数据表直接同步到 RPG Maker 数据库，或用插件加载全部内容。",
    keywords: "rpg maker mz mv 数据库 角色 物品 武器 防具 敌人 插件 备注标签",
    blocks: [
      { h: "方式 A：与 RPG Maker 数据库同步（桌面版）" },
      { steps: [
        "**文件 → 引擎文件…** → 点击 **RPG Maker**。",
        "在 **RPG Maker 数据库** 下，选择每张表对应哪个文件（角色 → Actors，物品 → Items…）。",
        "在 **正在同步：** 处点击 **更改…**，选择你的 RPG Maker 项目文件夹。",
        "保存。记录会出现在 RPG Maker 数据库中。名称、描述、价格、图标和能力值写入 RPG Maker 自己的字段，其他列变成备注标签。",
      ] },
      { code: "rpgmakerNote" },
      { list: [
        "它是双向的：在 RPG Maker 数据库中做的修改会回到你的数据表。",
        "你自己在 RPG Maker 中建的条目不会被动到。**导入它们** 可以把它们作为记录导入。",
        "RPG Maker 编辑器有自己的副本，所以在这里保存后，请在 RPG Maker 中关闭并重新打开项目。",
        "把剧情项目放在 RPG Maker 项目文件夹 **之外**：部署时会把整个文件夹复制进游戏。",
      ] },
      { h: "方式 B：RPGST_Data 插件" },
      { steps: [
        "在数据格式中勾选 **RPG Maker**。",
        "把 `rpgmaker/RPGST_Data.js` 复制到游戏的 `js/plugins` 文件夹，并在插件管理器中启用。",
        "把它的 **Data folder** 参数设为 `rpgmaker` 文件夹相对于游戏文件夹的位置。",
        "在脚本、脚本调用和条件分支中使用 `$rpgst`：",
      ] },
      { code: "rpgmakerScript" },
    ],
  },
  ink: {
    title: "Ink",
    summary: "把条件导出为 ink 脚本，每个场景一个 knot。",
    keywords: "ink inky inkle 叙事 脚本 knot",
    blocks: [
      { steps: [
        "**文件 → 引擎文件…** → 在对话脚本中勾选 **Ink**。",
        "每个条件会变成 `ink/<条件名>.ink`，每个场景一个 knot，以字段值命名。",
        "在 Inky 中打开，或加入你的 ink 项目（例如使用 ink 的 Unity 集成）。",
      ] },
      { code: "inkFile" },
      { p: "在游戏代码中跳到某个场景的 knot 并读取台词；说话人的记录 ID 在标签里：" },
      { code: "inkRuntime" },
      { list: [
        "数值结果是带 `#kind:value` 标签的行；记录修改带 `#kind:column` 标签，并附上表、记录和字段。",
        "在 ink 中，记录链接会变成纯文本。",
      ] },
    ],
  },
  yarn: {
    title: "Yarn Spinner",
    summary: "把条件导出为 Yarn 脚本，每个场景一个节点。",
    keywords: "yarn spinner yarnspinner 对话 节点 unity godot",
    blocks: [
      { steps: [
        "**文件 → 引擎文件…** → 在对话脚本中勾选 **Yarn**。",
        "每个条件会变成 `yarn/<条件名>.yarn`，每个场景一个节点，标题来自字段值。",
        "把文件加入你的 **Yarn Project**（文件夹要放在 Unity 或 Godot 项目中）。",
      ] },
      { code: "yarnFile" },
      { p: "按节点标题开始一个场景。数值和记录修改结果是 `<<rpgst_value>>` 和 `<<rpgst_set>>` 命令；为你用到的命令添加处理函数：" },
      { code: "yarnUnity" },
      { tip: "台词写成 `Speaker: text #speaker:RECORD_ID`。在 Yarn 中，记录链接会变成纯文本。" },
    ],
  },
  json: {
    title: "JSON（任意引擎）",
    summary: "每个项目都会写出的纯 JSON 和 Markdown 文件，适用于自研引擎和工具。",
    keywords: "json markdown 自研引擎 格式 结构 数据表 条件 文档 defold bevy love2d phaser",
    blocks: [
      { p: "每个项目默认都会写出这些文件，所以任何能读 JSON 的引擎或工具都能使用你的数据（Defold、Bevy、LÖVE、Phaser、你自己的引擎…）。" },
      { list: [
        "`tables/<表名>.json`：记录数组，每条记录一个对象，以列名为键。",
        "`conditions/<条件名>.json`：`fields`（按顺序，条目有说话人时 `subject` 在最前）和 `results`，按每个字段的值逐层嵌套，直到结果列表。",
        "`documents/<文档>.md`：Markdown，记录链接写成 `[文字](../tables/<表名>.json#ID)`。",
        "`assets/<表名>/<ID>/…`：每条记录的文件。",
      ] },
      { code: "jsonTable" },
      { code: "jsonCondition" },
      { p: "每个结果都有 `kind`：`text`（一句台词）、`value`（带类型的值）或 `column`（把 `record.field` 设为 `value`）。带记录链接的文本会有一个 `links` 列表，包含每个链接的位置和记录 ID。" },
    ],
  },
};

export default zh;
