// Text for the personalised starter project built by the welcome flow
// (starterProject.ts), in every app language. Pure data, like seedText.ts.
// {place} and {character} are replaced by the names the visitor typed and become
// record links, so keep each placeholder exactly once where it appears.

export interface StarterText {
  docs: { chapter: string; session: string; episode: string; worldNotes: string };
  tables: { characters: string; npcs: string; locations: string; places: string; items: string; factions: string };
  begins: { both: string; place: string; character: string };
  setting: string; // "Setting: {setting}"
  placeholder: { character: string; place: string };
}

const en: StarterText = {
  docs: { chapter: 'Chapter 1', session: 'Session 1', episode: 'Episode 1', worldNotes: 'World notes' },
  tables: { characters: 'Characters', npcs: 'NPCs', locations: 'Locations', places: 'Places', items: 'Items', factions: 'Factions' },
  begins: { both: 'The story begins in {place}, with {character}.', place: 'The story begins in {place}.', character: 'The story begins with {character}.' },
  setting: 'Setting: {setting}',
  placeholder: { character: 'Main character', place: 'Starting place' },
};

const zh: StarterText = {
  docs: { chapter: '第一章', session: '第一次团', episode: '第一集', worldNotes: '世界笔记' },
  tables: { characters: '角色', npcs: 'NPC', locations: '地点', places: '地方', items: '物品', factions: '势力' },
  begins: { both: '故事从{place}开始，主角是{character}。', place: '故事从{place}开始。', character: '故事从{character}开始。' },
  setting: '题材：{setting}',
  placeholder: { character: '主角', place: '起始地点' },
};

const es: StarterText = {
  docs: { chapter: 'Capítulo 1', session: 'Sesión 1', episode: 'Episodio 1', worldNotes: 'Notas del mundo' },
  tables: { characters: 'Personajes', npcs: 'PNJ', locations: 'Lugares', places: 'Lugares', items: 'Objetos', factions: 'Facciones' },
  begins: { both: 'La historia empieza en {place}, con {character}.', place: 'La historia empieza en {place}.', character: 'La historia empieza con {character}.' },
  setting: 'Ambientación: {setting}',
  placeholder: { character: 'Protagonista', place: 'Lugar de inicio' },
};

const de: StarterText = {
  docs: { chapter: 'Kapitel 1', session: 'Sitzung 1', episode: 'Folge 1', worldNotes: 'Weltnotizen' },
  tables: { characters: 'Figuren', npcs: 'NSCs', locations: 'Orte', places: 'Schauplätze', items: 'Gegenstände', factions: 'Fraktionen' },
  begins: { both: 'Die Geschichte beginnt in {place}, mit {character}.', place: 'Die Geschichte beginnt in {place}.', character: 'Die Geschichte beginnt mit {character}.' },
  setting: 'Genre: {setting}',
  placeholder: { character: 'Hauptfigur', place: 'Startort' },
};

const pt: StarterText = {
  docs: { chapter: 'Capítulo 1', session: 'Sessão 1', episode: 'Episódio 1', worldNotes: 'Notas do mundo' },
  tables: { characters: 'Personagens', npcs: 'NPCs', locations: 'Locais', places: 'Lugares', items: 'Itens', factions: 'Facções' },
  begins: { both: 'A história começa em {place}, com {character}.', place: 'A história começa em {place}.', character: 'A história começa com {character}.' },
  setting: 'Ambientação: {setting}',
  placeholder: { character: 'Protagonista', place: 'Lugar inicial' },
};

const hi: StarterText = {
  docs: { chapter: 'अध्याय 1', session: 'सत्र 1', episode: 'एपिसोड 1', worldNotes: 'दुनिया के नोट्स' },
  tables: { characters: 'पात्र', npcs: 'NPC', locations: 'स्थान', places: 'जगहें', items: 'वस्तुएँ', factions: 'गुट' },
  begins: { both: 'कहानी {place} में {character} के साथ शुरू होती है।', place: 'कहानी {place} में शुरू होती है।', character: 'कहानी {character} के साथ शुरू होती है।' },
  setting: 'शैली: {setting}',
  placeholder: { character: 'मुख्य पात्र', place: 'शुरुआती जगह' },
};

const ar: StarterText = {
  docs: { chapter: 'الفصل 1', session: 'الجلسة 1', episode: 'الحلقة 1', worldNotes: 'ملاحظات العالم' },
  tables: { characters: 'الشخصيات', npcs: 'الشخصيات غير القابلة للعب', locations: 'الأماكن', places: 'الأماكن', items: 'الأغراض', factions: 'الفصائل' },
  begins: { both: 'تبدأ القصة في {place}، مع {character}.', place: 'تبدأ القصة في {place}.', character: 'تبدأ القصة مع {character}.' },
  setting: 'الطابع: {setting}',
  placeholder: { character: 'الشخصية الرئيسية', place: 'مكان البداية' },
};

const ja: StarterText = {
  docs: { chapter: '第1章', session: 'セッション1', episode: '第1話', worldNotes: '世界設定メモ' },
  tables: { characters: 'キャラクター', npcs: 'NPC', locations: '場所', places: '舞台', items: 'アイテム', factions: '勢力' },
  begins: { both: '物語は{place}で、{character}とともに始まる。', place: '物語は{place}で始まる。', character: '物語は{character}とともに始まる。' },
  setting: 'ジャンル：{setting}',
  placeholder: { character: '主人公', place: '始まりの場所' },
};

const STARTER_TEXTS: Record<string, StarterText> = { en, zh, es, de, pt, hi, ar, ja };

export function starterTextFor(lang: string | undefined): StarterText {
  return STARTER_TEXTS[lang ?? ''] ?? en;
}

