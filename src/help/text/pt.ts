import type { HelpArticleText } from "../helpContent";

const pt: Record<string, HelpArticleText> = {
  documents: {
    title: "Documentos",
    summary: "Escreva sua história, lore, missões e notas de design, e organize tudo em pastas.",
    keywords: "escrever história lore capítulo pasta título negrito lista ocultar spoiler markdown",
    blocks: [
      { p: "Os documentos são onde vivem as palavras do seu jogo: capítulos, roteiros de missões, histórias de personagens, notas de design. Cada um é salvo como um arquivo Markdown em `documents/`, então seu motor ou sua equipe também podem lê-lo." },
      { h: "Criar e organizar" },
      { steps: [
        "Clique em **+** no cabeçalho **Documentos** da barra lateral para adicionar um.",
        "Arraste documentos para pastas, ou clique com o botão direito → **Mover para pasta…**. Pastas podem ficar uma dentro da outra.",
        "Clique duas vezes em um nome (ou pressione **F2**) para renomeá-lo.",
      ] },
      { h: "Escrever" },
      { list: [
        "A barra de ferramentas tem negrito, itálico, títulos, listas com marcadores e numeradas, e um divisor. Digite `- ` ou `1. ` para começar uma lista.",
        "Digite `/` para vincular uma palavra a um registro (veja **Vincular texto a registros**).",
        "**Ocultar** tira um trecho da sua wiki pública; **Spoiler** o deixa borrado até o leitor clicar. Seus próprios arquivos mantêm o texto real.",
      ] },
      { tip: "Pressione **Ctrl/⌘+K** e digite para encontrar qualquer coisa: documentos, tabelas, registros e condições pelo nome, e quaisquer palavras nos seus documentos, textos de registros e falas de diálogo. Abrir um resultado leva você ao ponto exato." },
    ],
  },
  linking: {
    title: "Vincular texto a registros",
    summary: "Transforme um nome no seu texto em um link vivo para um personagem, lugar ou item.",
    keywords: "link vínculo chip menção barra seletor de registros referência",
    blocks: [
      { p: "Os links ligam sua escrita aos seus dados. Quando um documento diz “Aria”, ele pode apontar para o registro ARIA: renomeá-la atualiza todas as menções, e seus arquivos do motor carregam o link." },
      { steps: [
        "Digite `/` em um documento, na descrição de um registro, em uma linha de condição ou em uma célula de texto.",
        "Comece a digitar um nome. Use **Tab** para trocar de tabela e **Enter** para vincular.",
        "Nenhum resultado? Escolha **Criar “…”** para criar o registro na hora.",
      ] },
      { p: "Você também pode selecionar um texto e pressionar **Ctrl/⌘+L** (ou o botão de link) para vincular o que já está escrito." },
      { p: "Clique em um chip de link para ver o registro, abri-lo, abri-lo ao lado, trocá-lo ou desvinculá-lo. **Alt+clique** o abre em um segundo painel." },
      { tip: "Nos arquivos do motor, um link é salvo como o texto, sua posição e o ID do registro, para que seu jogo possa destacar nomes ou abrir uma entrada do códice." },
    ],
  },
  tables: {
    title: "Tabelas e registros",
    summary: "Guarde dados estruturados do jogo (personagens, itens, inimigos, missões) como tabelas de registros.",
    keywords: "banco de dados tabela registro linha coluna campo id atributos itens inimigos planilha paste import google sheets excel csv",
    blocks: [
      { p: "O **Banco de dados** guarda os dados do seu jogo. Uma tabela (Personagens, Itens, Inimigos…) tem as colunas que você define, e cada linha é um registro com um **ID** como `ARIA` ou `IRON_SWORD`. Seu jogo busca os registros por esse ID, então ele nunca muda quando você renomeia algo." },
      { h: "Montar uma tabela" },
      { steps: [
        "Clique em **+** no cabeçalho **Banco de dados** para adicionar uma tabela.",
        "Use **Coluna** para adicionar campos: texto curto, texto longo, número ou verdadeiro/falso. Células de texto curto podem vincular registros com `/`.",
        "Use **+ Registro** para adicionar linhas. Digite um nome e pressione **Enter** para o próximo; o ID vem do nome até você digitar o seu.",
      ] },
      { h: "No dia a dia" },
      { list: [
        "**Buscar na tabela** filtra por qualquer palavra; o **⋯** de uma coluna a ordena. Nenhum dos dois muda a ordem salva.",
        "**Colunas** (ou **⋯** → Ocultar nesta tabela) organiza só a sua visualização. Nunca muda a wiki, a página do registro nem os arquivos do jogo.",
        "Passe o mouse sobre uma linha e clique em **Abrir** (ou **Ctrl/⌘+Enter** em uma célula) para uma página completa com todas as propriedades e uma descrição formatada.",
        "Navegue como em uma planilha: **Enter** ou **↓** desce uma linha, **Shift+Enter** ou **↑** sobe, **Tab** vai para a próxima célula e **Esc** sai da célula.",
        "Vem do Google Sheets ou do Excel? Copie as linhas e cole na tabela. Se a primeira linha tiver os nomes das colunas, as que faltam são criadas, e uma linha cujo **ID** já existe atualiza aquele registro. **Desfazer** aparece por alguns segundos depois.",
        "A coluna **Recursos** guarda as imagens, sprites, áudios e modelos 3D de cada registro.",
        "Arraste linhas para reordená-las; essa é a ordem nos seus arquivos do motor.",
      ] },
      { tip: "Cada tabela é gravada em `tables/<tabela>.json` ao salvar (mais os formatos de motor que você ativou)." },
    ],
  },
  conditions: {
    title: "Condições e diálogos",
    summary: "Relacione o estado do jogo (ato, fase, quem fala…) a falas, valores ou mudanças em registros.",
    keywords: "diálogo condição roteiro grade quem fala ramificação falas estado de missão",
    blocks: [
      { p: "Uma condição responde “o que acontece quando…?”. Você escolhe os campos (por exemplo **Stage** e **Interaction**), e cada entrada dá um resultado para uma combinação: uma fala, um valor ou uma mudança na coluna de um registro. **Dialogue** é simplesmente uma condição com quem fala." },
      { h: "Escrever uma" },
      { steps: [
        "Abra **Condições** na barra lateral e escolha uma, ou clique em **+** para criar outra.",
        "Use **Campos** para definir do que as entradas dependem (números, texto, verdadeiro/falso ou um registro).",
        "Na visão **Roteiro**, escreva falas como num roteiro: **Enter** adiciona a próxima fala com a mesma pessoa, **Novo bloco** passa para a próxima cena.",
        "Mude para **Grade** para ver cada entrada como uma linha, com uma coluna por campo.",
      ] },
      { p: "O menu **⋯** de cada fala muda o tipo dela (Texto, Valor ou Definir a coluna de um registro) ou dá a ela quem fala e campos próprios." },
      { tip: "As condições são salvas como `conditions/<nome>.json`, aninhadas por valor de campo, e também podem ser gravadas como roteiros Ink ou Yarn." },
    ],
  },
  import: {
    title: "Traga os arquivos que você já tem",
    summary: "Importe notas, arquivos do Word e planilhas como documentos e tabelas.",
    keywords: "importar markdown obsidian notion google docs word docx csv excel xlsx json texto pasta soltar enviar mover notas existentes",
    blocks: [
      { p: "Abra **Arquivo → Importar arquivos…** ou solte arquivos em qualquer lugar da janela. Antes de adicionar, você vê o que cada arquivo vai virar." },
      { h: "O que vira o quê" },
      { list: [
        "Arquivos **Markdown** (`.md`), de **texto** (`.txt`) e do **Word** (`.docx`) viram documentos. Títulos, listas, negrito e itálico são mantidos.",
        "Arquivos **CSV**, **TSV**, **Excel** (`.xlsx`) e **JSON** viram tabelas: um registro por linha, uma propriedade por coluna. Cada aba de um arquivo do Excel é uma tabela.",
        "As imagens de um documento não são importadas; o nome delas fica no texto para você ver onde estavam.",
      ] },
      { h: "Traga uma pasta inteira" },
      { steps: [
        "Solte a pasta na janela (no navegador você também pode clicar em **Escolher uma pasta**). As subpastas são mantidas. Um cofre do Obsidian funciona como está.",
        "Importe suas planilhas antes, ou junto com as notas: um `[[Nome]]` em uma nota vira link quando um único registro tem esse nome ou ID.",
        "Clique em **Importar**. **Desfazer** aparece por alguns segundos depois.",
      ] },
      { tip: "Vai importar para uma tabela que já existe? Uma linha cujo **ID** já está lá atualiza aquele registro, e as outras são adicionadas. Células vazias nunca apagam nada." },
    ],
  },
  assets: {
    title: "Recursos, sprites e modelos 3D",
    summary: "Anexe imagens, sprite sheets, animações, áudio e modelos 3D aos registros.",
    keywords: "recurso imagem sprite sheet animação quadros aseprite 3d modelo gltf glb fbx vox áudio enviar",
    blocks: [
      { p: "Qualquer arquivo pode pertencer a um registro: retratos, sprite sheets, sons, modelos 3D. Solte arquivos na página de um registro, na célula **Recursos** dele ou no navegador de recursos (botão **Registros / Recursos** no topo de uma tabela)." },
      { list: [
        "**Animações:** quadros numerados (`walk1.png`, `walk2.png`…) tocam como uma animação. Sprite sheets são detectadas pelo nome (`_strip8`), pelo JSON do Aseprite ou TexturePacker, ou pelos espaços entre os quadros.",
        "**Modelos 3D:** glTF/GLB, FBX, OBJ, COLLADA, STL, PLY e MagicaVoxel `.vox` com órbita, clipes e aramado na pré-visualização.",
        "Clique em qualquer arquivo para o visualizador completo: zoom, reproduzir, definir a grade, usar como ícone do registro.",
      ] },
      { h: "No desktop" },
      { p: "Os arquivos de um registro ficam em `assets/<tabela>/<ID>/` dentro da pasta do projeto. Você pode soltar arquivos direto nessas pastas pelo Finder ou Explorer; o app percebe arquivos novos, movidos, renomeados e apagados quando você volta a ele." },
    ],
  },
  timeline: {
    title: "Linha do tempo",
    summary: "Coloque sua história em ordem: seções de documentos, ou uma linha que você pode arrastar.",
    keywords: "linha do tempo ordem capítulos atos seções gantt linha sequência",
    blocks: [
      { p: "Abra em **Ferramentas → Abrir a linha do tempo**. Ela tem dois layouts, trocados no topo." },
      { list: [
        "**Seções:** cartões em ordem (atos, capítulos, dias). Use o **+** de uma seção para adicionar documentos, registros ou uma capa, e o **⋯** para renomeá-la, inserir ou remover. Arraste documentos entre seções.",
        "**Linha:** uma linha livre em que os documentos são barras que você arrasta e estica, e os registros são pontos ou intervalos. Use **Adicionar documento** / **Adicionar registro** e clique na linha onde ele fica.",
      ] },
      { tip: "No desktop a linha do tempo abre em uma janela própria, então você pode deixá-la em uma segunda tela." },
    ],
  },
  worldmap: {
    title: "Mapa do mundo",
    summary: "Coloque o mapa do seu mundo no app e fixe documentos, registros e rótulos nele.",
    keywords: "mapa pinos regiões névoa de guerra visão dos jogadores medir escala viagem rótulos",
    blocks: [
      { p: "Abra em **Ferramentas → Abrir o mapa do mundo**. Um mapa pertence a um registro (seu mundo, uma cidade, uma masmorra), então uma cidade fixada no mapa do mundo pode abrir o próprio mapa." },
      { steps: [
        "Dê uma imagem a ele (solte, cole ou escolha) ou comece com um **pergaminho**, uma **carta náutica** ou uma **grade** em branco. Depois dê um nome ou escolha um registro e clique em **Criar mapa**.",
        "Escolha uma ferramenta: **Pino de documento (D)**, **Pino de registro (R)**, **Texto (T)** ou **Medir (M)**, e clique no mapa.",
        "Clique com o botão direito em um pino para mudar o ícone, a cor, adicionar uma nota privada ou escondê-lo dos jogadores.",
      ] },
      { list: [
        "**Meça** uma rota e depois use **Definir escala por esta linha** para ter distâncias e tempos de viagem.",
        "**Exibir → Visão dos jogadores** esconde os pinos secretos; **Névoa de guerra** permite revelar áreas conforme os jogadores exploram.",
        "**Pinos (P)** lista tudo no mapa; clique em um para voar até ele.",
      ] },
    ],
  },
  wiki: {
    title: "Wiki pública",
    summary: "Publique documentos e tabelas escolhidos como um site que seus jogadores podem ler.",
    keywords: "wiki publicar site compartilhar fandom ocultar spoiler seo layout tema",
    blocks: [
      { p: "Transforme seu lore em uma wiki de fãs em `app.rpgstorytoolkit.com/<seu-nome>`, com busca, páginas de registros, referências e seu mapa. Ela se atualiza toda vez que você salva." },
      { steps: [
        "**Arquivo → Publicar como wiki…**.",
        "Marque os documentos e tabelas que vão entrar e escolha um endereço, um layout, cores e uma capa.",
        "Pressione **Visualizar como visitante** para conferir e depois **Publicar**.",
      ] },
      { list: [
        "Texto que você **oculta** no editor nunca chega à wiki; **Spoiler** aparece borrado até alguém clicar.",
        "O botão de globo em uma coluna ou propriedade a mostra, oculta com barras ou esconde na wiki (por exemplo a vida de um chefe).",
        "Pinos do mapa marcados como secretos e notas de pinos nunca chegam à wiki.",
      ] },
      { tip: "Publicar exige Pro. No desktop, a wiki é publicada a partir da sua cópia sincronizada na web." },
    ],
  },
  sync: {
    title: "Desktop, web e sincronização",
    summary: "Onde seu projeto fica, como funcionam os backups e como sincronizar o desktop com a web.",
    keywords: "sincronizar desktop web backup restaurar offline pasta pro mesclar conflito",
    blocks: [
      { p: "O **app para desktop** guarda cada projeto em uma pasta no seu computador e grava ali arquivos de jogo comuns a cada salvamento. É grátis e funciona offline. O **app web** guarda os projetos na sua conta." },
      { p: "Com o Pro você pode ligar um projeto do desktop à web: a **pílula de sincronização** na barra superior mostra o estado e abre “Onde este projeto fica”." },
      { list: [
        "**Sincronizar agora** mescla os dois lados item por item. Se a mesma coisa mudou nos dois lugares, as duas versões ficam e você escolhe uma em **Revisar**.",
        "**Auto** sincroniza alguns segundos depois de cada salvamento.",
        "Um backup é feito antes de cada mesclagem ou download. **Arquivo → Restaurar um backup…** traz um de volta.",
        "Com o mesmo projeto aberto em dois lugares, um edita e o outro acompanha.",
      ] },
    ],
  },
  ai: {
    title: "Conecte sua IA",
    summary: "Deixe Claude, ChatGPT, Cursor e outros apps de IA lerem e editarem seu projeto.",
    keywords: "ia mcp claude chatgpt cursor assistente agente conectar",
    blocks: [
      { p: "Seu assistente de IA pode ler seus documentos e tabelas e editar do mesmo jeito que você: adicionar registros, vincular nomes, escrever diálogos. As mudanças aparecem no app na hora." },
      { steps: [
        "Clique em **Conecte sua IA** no fim da barra superior.",
        "Escolha **Claude**, **ChatGPT** ou **Cursor, Claude Code e mais** e siga os passos mostrados.",
        "Pergunte ao assistente algo como “Liste os personagens do meu projeto” para conferir se funciona.",
      ] },
      { list: [
        "**Desktop:** grátis. O Claude Desktop instala com um clique uma extensão que trabalha nos seus projetos locais.",
        "**Web:** contas gratuitas têm 50 solicitações de IA por mês (cada consulta ou edição conta como uma); no Pro não há limite. Adicione o endereço do conector mostrado no menu ao seu app de IA e faça login.",
        "Antes de a IA editar, um backup do projeto é salvo.",
      ] },
    ],
  },
  shortcuts: {
    title: "Atalhos de teclado",
    summary: "As teclas que mais economizam tempo.",
    keywords: "teclado atalhos teclas",
    blocks: [
      { list: [
        "**Ctrl/⌘+K:** buscar nomes e tudo o que você escreveu",
        "**Ctrl/⌘+Shift+F:** buscar o texto selecionado no projeto inteiro",
        "**Ctrl/⌘+\\:** abrir algo ao lado da página atual",
        "**Alt+clique** em um item da barra lateral ou em um link: abrir ao lado",
        "**/**: vincular um registro enquanto digita",
        "**Ctrl/⌘+L:** vincular o texto selecionado",
        "**Ctrl/⌘+B / I:** negrito / itálico",
        "**Ctrl/⌘+Shift+X:** ocultar a seleção",
        "**F2:** renomear o item selecionado da barra lateral",
        "**Ctrl/⌘+S:** salvar agora",
        "**F1:** esta central de ajuda",
        "Mapa do mundo: **D** pino de documento, **R** pino de registro, **T** texto, **M** medir, **P** pinos, **V** visão dos jogadores, **F** ajustar",
      ] },
    ],
  },

  "engine-overview": {
    title: "Como seu jogo lê seu projeto",
    summary: "Onde os arquivos são gravados, quais formatos escolher e as regras que mantêm tudo seguro.",
    keywords: "motor engine arquivos exportar formatos pasta json csv zip arquivos do jogo configurar",
    blocks: [
      { p: "Tudo o que você escreve é salvo como arquivos comuns que seu motor consegue ler: tabelas como dados, condições como dados de diálogo, documentos como Markdown, recursos como arquivos normais. Você continua escrevendo no RPG Story Toolkit; seu jogo lê o resultado." },
      { h: "1. Escolha seus formatos" },
      { p: "Abra **Arquivo → Arquivos para o motor…** e clique no seu motor. Os formatos certos se marcam sozinhos (JSON e Markdown estão sempre disponíveis). Cada formato extra ganha a própria pasta, como `godot/` ou `unity/`." },
      { h: "2. Coloque os arquivos onde seu jogo os veja" },
      { list: [
        "**Desktop:** seu projeto é uma pasta, regravada a cada salvamento. Deixe-a dentro do projeto do jogo (por exemplo `res://story` no Godot ou `Assets/Story` no Unity) e o motor pega as mudanças enquanto você trabalha.",
        "**Web:** use **Baixar ZIP** no mesmo diálogo (ou **Arquivo → Exportar → Arquivos para o motor**) e descompacte no projeto do jogo.",
      ] },
      { h: "3. Leia os registros pelo ID" },
      { p: "Busque os registros pelo **ID** (`ARIA`, `IRON_SWORD`), nunca pelo nome. Os IDs continuam iguais quando você renomeia um personagem." },
      { tip: "Edite no app, não nos arquivos gerados: eles são regravados a cada salvamento. Se um arquivo foi alterado fora do app, ele é copiado para `.evenstory/backups/engine-edits/` antes de ser substituído. O banco de dados do RPG Maker é a exceção: ele sincroniza nos dois sentidos." },
    ],
  },
  godot: {
    title: "Godot",
    summary: "Carregue tabelas e condições como recursos tipados do Godot (.tres).",
    keywords: "godot gdscript tres recurso res://",
    blocks: [
      { steps: [
        "**Arquivo → Arquivos para o motor…** → clique em **Godot**. Isso ativa o formato Godot.",
        "Desktop: crie seu projeto (ou mova-o) dentro da pasta do projeto do Godot, por exemplo `my_game/story/`. Web: descompacte o download ali.",
        "O Godot importa `story/godot/rpgst_table.gd` e `rpgst_condition.gd`, que adicionam as classes `RpgstTable` e `RpgstCondition`.",
        "Carregue uma tabela e leia um registro pelo ID:",
      ] },
      { code: "godotTable" },
      { p: "As condições (incluindo Dialogue) funcionam do mesmo jeito. `lookup` recebe o ID do registro de quem fala e depois o valor de cada campo:" },
      { code: "godotCondition" },
      { p: "Prefere dados simples? Os arquivos JSON também funcionam no Godot:" },
      { code: "godotJson" },
      { tip: "Tabelas em pastas mantêm a pasta: uma tabela Locations dentro da pasta World é `godot/tables/world/locations.tres`. O Godot recarrega um recurso quando o arquivo muda ao salvar." },
    ],
  },
  unity: {
    title: "Unity",
    summary: "Arraste tabelas e condições para o Inspector como assets ScriptableObject.",
    keywords: "unity c# csharp scriptableobject asset inspector",
    blocks: [
      { steps: [
        "**Arquivo → Arquivos para o motor…** → clique em **Unity**. Isso ativa o formato Unity.",
        "Desktop: coloque a pasta do projeto dentro da pasta `Assets` do seu projeto Unity, por exemplo `Assets/Story`. Web: descompacte o download ali.",
        "O Unity compila `Story/unity/RpgstTable.cs` e `RpgstCondition.cs` (namespace `RpgStoryToolkit`).",
        "Adicione um campo público `RpgstTable` ou `RpgstCondition` a um script e arraste para ele um `.asset` de `Story/unity/Tables` ou `Story/unity/Conditions`.",
      ] },
      { code: "unity" },
      { list: [
        "`Get`, `GetInt`, `GetFloat` e `GetBool` leem uma coluna pelo nome.",
        "`Find(...)` em uma condição recebe o ID do registro de quem fala e depois o valor de cada campo, e devolve todas as entradas que combinam (`kind`, `value` e, nos resultados de coluna, `collection`, `record`, `field`).",
      ] },
      { tip: "O Unity reimporta os assets quando você volta ao editor depois de salvar." },
    ],
  },
  unreal: {
    title: "Unreal Engine",
    summary: "Importe tabelas como DataTables a partir de CSV.",
    keywords: "unreal ue5 datatable csv struct blueprint c++",
    blocks: [
      { steps: [
        "**Arquivo → Arquivos para o motor…** → clique em **Unreal**. Isso ativa o CSV.",
        "No Unreal, crie uma estrutura (**Structure** de Blueprint, ou um struct C++ baseado em `FTableRowBase`) com um campo para cada coluna que você precisa, com o mesmo nome da coluna (`Name`, `Role`…). Deixe `ID` de fora.",
        "Arraste `csv/tables/characters.csv` para o Content Browser e escolha **DataTable** e sua estrutura.",
        "A primeira coluna, **ID**, vira o nome da linha, então você busca as linhas pelo ID.",
      ] },
      { code: "unrealBlueprint" },
      { code: "unrealCpp" },
      { p: "Quando o app salvar dados novos, clique com o botão direito na DataTable → **Reimport**. Para que isso aconteça sozinho, ative **Auto Reimport** nas preferências do editor e deixe a pasta do projeto dentro do projeto Unreal." },
      { tip: "Colunas que sua estrutura não tem são ignoradas com um aviso, então você só precisa dos campos que o jogo usa. As colunas `_icon` e `_links` só aparecem quando um registro tem ícone ou um nome vinculado." },
    ],
  },
  gamemaker: {
    title: "GameMaker",
    summary: "Leia os arquivos JSON como arquivos incluídos.",
    keywords: "gamemaker gml json arquivos incluídos datafiles",
    blocks: [
      { steps: [
        "O JSON vem ativado, então não há nada para ligar.",
        "Coloque a pasta do projeto na pasta `datafiles` do projeto GameMaker (por exemplo `datafiles/story`) para os arquivos irem junto como **Included Files**. Web: descompacte o download ali.",
        "Carregue um arquivo com `buffer_load` e `json_parse`:",
      ] },
      { code: "gamemaker" },
      { tip: "Os nomes das colunas viram campos do struct, então `_c.Name` funciona. Use `[$ \"…\"]` para nomes com espaços." },
    ],
  },
  rpgmaker: {
    title: "RPG Maker MZ / MV",
    summary: "Sincronize tabelas direto com o banco de dados do RPG Maker, ou carregue tudo com um plugin.",
    keywords: "rpg maker mz mv banco de dados atores itens armas armaduras inimigos plugin tags de nota",
    blocks: [
      { h: "Opção A: sincronizar com o banco de dados do RPG Maker (desktop)" },
      { steps: [
        "**Arquivo → Arquivos para o motor…** → clique em **RPG Maker**.",
        "Em **Banco de dados do RPG Maker**, escolha qual tabela vai para qual arquivo (Personagens → Actors, Itens → Items…).",
        "Em **Sincronizando com**, clique em **Alterar…** e escolha a pasta do seu projeto do RPG Maker.",
        "Salve. Seus registros aparecem no banco de dados do RPG Maker. Nome, descrição, preço, ícone e atributos vão para os campos do próprio RPG Maker; as outras colunas viram tags de nota.",
      ] },
      { code: "rpgmakerNote" },
      { list: [
        "Funciona nos dois sentidos: o que você edita no banco de dados do RPG Maker volta para suas tabelas.",
        "Entradas que você criou no RPG Maker nunca são tocadas. **Trazer para cá** as importa como registros.",
        "O editor do RPG Maker mantém a própria cópia, então feche e reabra o projeto no RPG Maker depois de salvar aqui.",
        "Mantenha seu projeto de história **fora** da pasta do projeto do RPG Maker: a implantação copia essa pasta inteira para dentro do jogo.",
      ] },
      { h: "Opção B: o plugin RPGST_Data" },
      { steps: [
        "Marque **RPG Maker** nos formatos de dados.",
        "Copie `rpgmaker/RPGST_Data.js` para a pasta `js/plugins` do seu jogo e ative-o no Gerenciador de plugins.",
        "Defina o parâmetro **Data folder** como o local da pasta `rpgmaker`, relativo à pasta do jogo.",
        "Use `$rpgst` em scripts, chamadas de script e ramificações condicionais:",
      ] },
      { code: "rpgmakerScript" },
    ],
  },
  ink: {
    title: "Ink",
    summary: "Grave condições como roteiros ink, um knot por cena.",
    keywords: "ink inky inkle narrativa roteiro knot",
    blocks: [
      { steps: [
        "**Arquivo → Arquivos para o motor…** → marque **Ink** nos roteiros de diálogo.",
        "Cada condição vira `ink/<condição>.ink`, com um knot por cena, nomeado pelos valores dos campos.",
        "Abra no Inky ou adicione ao seu projeto ink (por exemplo com a integração do ink para Unity).",
      ] },
      { code: "inkFile" },
      { p: "No código do jogo, pule para o knot de uma cena e leia as falas; o ID do registro de quem fala está nas tags:" },
      { code: "inkRuntime" },
      { list: [
        "Resultados de valor são falas com a tag `#kind:value`; mudanças de registro levam `#kind:column` com a tabela, o registro e o campo.",
        "No ink, os links para registros viram texto simples.",
      ] },
    ],
  },
  yarn: {
    title: "Yarn Spinner",
    summary: "Grave condições como roteiros Yarn, um nó por cena.",
    keywords: "yarn spinner yarnspinner diálogo nó unity godot",
    blocks: [
      { steps: [
        "**Arquivo → Arquivos para o motor…** → marque **Yarn** nos roteiros de diálogo.",
        "Cada condição vira `yarn/<condição>.yarn`, com um nó por cena, com título a partir dos valores dos campos.",
        "Adicione os arquivos ao seu **Yarn Project** (com a pasta dentro do seu projeto Unity ou Godot).",
      ] },
      { code: "yarnFile" },
      { p: "Comece uma cena pelo título do nó. Resultados de valor e de mudança de registro são os comandos `<<rpgst_value>>` e `<<rpgst_set>>`; adicione handlers para os que você usa:" },
      { code: "yarnUnity" },
      { tip: "As falas são gravadas como `Speaker: text #speaker:RECORD_ID`. No Yarn, os links para registros viram texto simples." },
    ],
  },
  json: {
    title: "JSON (qualquer motor)",
    summary: "Os arquivos JSON e Markdown simples que todo projeto grava, para motores e ferramentas próprios.",
    keywords: "json markdown motor próprio formato esquema tabelas condições documentos defold bevy love2d phaser",
    blocks: [
      { p: "Todo projeto grava estes arquivos por padrão, então qualquer motor ou ferramenta que leia JSON pode usar seus dados (Defold, Bevy, LÖVE, Phaser, seu próprio motor…)." },
      { list: [
        "`tables/<tabela>.json`: um array de registros, um objeto por registro, com o nome da coluna como chave.",
        "`conditions/<condição>.json`: `fields` (em ordem, `subject` primeiro quando as entradas têm quem fala) e `results`, aninhado pelo valor de cada campo até uma lista de resultados.",
        "`documents/<doc>.md`: Markdown, com links para registros como `[texto](../tables/<tabela>.json#ID)`.",
        "`assets/<tabela>/<ID>/…`: os arquivos de cada registro.",
      ] },
      { code: "jsonTable" },
      { code: "jsonCondition" },
      { p: "Um resultado tem um `kind`: `text` (uma fala), `value` (um valor com tipo) ou `column` (definir `record.field` como `value`). Texto com links para registros traz uma lista `links` com a posição e o ID de registro de cada link." },
    ],
  },
};

export default pt;
