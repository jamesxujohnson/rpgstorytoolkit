import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { buildImportedDoc, decodeText, detectSeparator, freeName, isIgnoredPath, jsonTables, matchingTable, newTableSchema, parseCsv, prepareMarkdown, readImportFiles, recordFinder, textBlocks, withHeader, type RawFile } from "../importFiles";
import { planPaste } from "../tablePaste";
import { richToMarkdown } from "../mcp/richText";
import type { Collection } from "../types";

const cast: Collection = {
  id: "cast_1", name: "Cast (main)", color: "#f00", kind: "generic", schema: newTableSchema(),
  rows: [{ id: "r1", values: { id: "MIRA", name: "Mira", description: "" } }, { id: "r2", values: { id: "OLD_TOBIN", name: "Old Tobin", description: "" } }],
};
const find = recordFinder([cast]);
const asMd = (source: Parameters<typeof buildImportedDoc>[0]) => {
  const doc = buildImportedDoc(source, "d1", [cast], find);
  return { ...doc, md: richToMarkdown(JSON.parse(doc.richContent), (c, r) => `${c}#${r}`) };
};
const file = (path: string, body: string | Uint8Array): RawFile => {
  const bytes = typeof body === "string" ? new TextEncoder().encode(body) : body;
  return { path, size: bytes.length, bytes: async () => bytes };
};
const zip = async (parts: Record<string, string>) => {
  const z = new JSZip();
  for (const [k, v] of Object.entries(parts)) z.file(k, v);
  return z.generateAsync({ type: "uint8array" });
};

describe("spreadsheets", () => {
  it("finds the separator, also with quoted commas and Excel's sep line", () => {
    expect(detectSeparator('name;note\nA;"x, y"\nB;z')).toBe(";");
    expect(parseCsv('id,name,note\r\nA,Ann,"says ""hi"", twice\nthen goes"\r\n')).toEqual([["id", "name", "note"], ["A", "Ann", 'says "hi", twice\nthen goes']]);
    expect(parseCsv("sep=|\nname|hp\nA|1")).toEqual([["name", "hp"], ["A", "1"]]);
  });
  it("names the ID and Name columns whatever the file calls them", () => {
    expect(withHeader([["---", "Title", "Price"], ["SWORD", "Sword", "10"]])![0]).toEqual(["ID", "Name", "Price"]);
    expect(withHeader([["HP", "Monster"], ["10", "Bat"]])![0]).toEqual(["HP", "Name"]);
    expect(withHeader([["id", "name", "_icon", "_links"], ["A", "Ann", "", "[]"]])).toEqual([["ID", "Name"], ["A", "Ann"]]);
  });
  it("a first row that is data keeps being data", () => {
    expect(withHeader([["Bat", "10"], ["Rat", "4"]])).toEqual([["Name", "Column 2"], ["Bat", "10"], ["Rat", "4"]]);
    expect(withHeader([["name", "hp"]])).toBeNull();
  });
  it("becomes records with IDs from the names", () => {
    const grid = withHeader(parseCsv("Monster,HP,Boss\nBog Witch,12,true\nBat,3,false"))!;
    const plan = planPaste({ grid, tableName: "Enemies", schema: newTableSchema(), rows: [], visibleFieldIds: [], visibleRowIds: [], anchor: null, freshRowIds: new Set(), makeRowId: (n) => `r${n}` });
    expect(plan.mode).toBe("header");
    expect(plan.newFields.map((f) => f.type)).toEqual(["number", "bool"]);
    expect(plan.newRows.map((r) => r.values.id)).toEqual(["BOG_WITCH", "BAT"]);
  });
  it("reads JSON lists, records by ID and RPG Maker's leading null", () => {
    expect(jsonTables([null, { id: 1, name: "Potion", tags: ["a", "b"] }], "Items")).toEqual([{ name: "Items", grid: [["id", "name", "tags"], ["1", "Potion", "a, b"]] }]);
    expect(jsonTables({ SWORD: { atk: 3 }, BOW: { atk: 2, range: 9 } }, "W")[0].grid).toEqual([["ID", "atk", "range"], ["SWORD", "3", ""], ["BOW", "2", "9"]]);
    expect(jsonTables({ items: [{ a: 1 }], version: 2 }, "f").map((t) => t.name)).toEqual(["items"]);
    expect(jsonTables({ volume: 3 }, "f")).toEqual([]);
  });
  it("reads an Excel file: shared text, dates, gaps and hidden sheets", async () => {
    const bytes = await zip({
      "xl/workbook.xml": `<workbook><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/><sheet name="Old" state="hidden" r:id="rId2"/></sheets></workbook>`,
      "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet1.xml"/></Relationships>`,
      "xl/sharedStrings.xml": `<sst><si><t>Name</t></si><si><r><t>Bog </t></r><r><t>Witch &amp; co</t></r></si><si><t>花子</t><rPh><t>ハナコ</t></rPh></si></sst>`,
      "xl/styles.xml": `<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
      "xl/worksheets/sheet1.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>HP</t></is></c><c r="D1" t="str"><v>Born</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>0.30000000000000004</v></c><c r="D2" s="1"><v>45000</v></c></row><row r="3"><c r="A3" t="s"><v>2</v></c></row></sheetData></worksheet>`,
    });
    const [item] = await readImportFiles([file("Monsters.xlsx", bytes)]);
    expect(item).toMatchObject({ kind: "table", name: "Monsters", grid: [["Name", "HP", "Born"], ["Bog Witch & co", "0.3", "2023-03-15"], ["花子", "", ""]] });
  });
});

describe("Markdown", () => {
  it("[[wiki links]] to a record become links, others become text", () => {
    const d = asMd({ md: "Then [[Mira]] met [[OLD_TOBIN|the old man]] in [[The Harbour#Docks]]." });
    expect(d.content).toBe("Then Mira met the old man in The Harbour.");
    expect(d.links.map((l) => [l.entityId, d.content.slice(l.start, l.end)])).toEqual([["r1", "Mira"], ["r2", "the old man"]]);
  });
  it("a document this app wrote gets its links back", () => {
    expect(asMd({ md: "Ask [Mira](../tables/cast_main.json#MIRA)." }).links).toHaveLength(1);
  });
  it("keeps headings, lists, bold italic and code, and names pictures and web links", () => {
    const d = asMd({ md: "Act One\n=======\n\n***Loud*** __bold__ snake_case\n\n- [ ] buy\n- [x] sell\n\n> quoted\n\n```\n# not a heading\n- *raw*\n```\n![map](a/b.png) and [site](https://x.io/a_b)\n\n| A | B |\n|---|---|\n| 1 |  |" });
    expect(d.content).toBe("Act One\n\nLoud bold snake_case\n\n☐ buy\n\n☑ sell\n\nquoted\n\n# not a heading\n\n- *raw*\n\n[map] and site (https://x.io/a_b)\n\nA | B\n\n1 |");
    expect(d.md).toContain("# Act One");
    expect(d.md).toContain("***Loud*** **bold**");
    expect(prepareMarkdown("![a](b.png)", find).pictures).toBe(1);
  });
  it("keeps a note's properties as text", () => {
    expect(asMd({ md: "---\ntags: npc\nage: 40\n---\nHello" }).content).toBe("tags: npc\n\nage: 40\n\nHello");
  });
  it("joins hand-wrapped lines but not a script", () => {
    const wrapped = "The road went on for miles through the reeds and the low grey water\nand nobody who walked it spoke of what they had seen by the old mill\nor who had lit the lamps.";
    expect(textBlocks(wrapped)).toHaveLength(1);
    expect(textBlocks("MIRA: Hello.\nTOBIN: Go away.\n\nMIRA: No.")).toHaveLength(3);
  });
  it("Arabic text runs right to left", () => {
    expect(JSON.parse(asMd({ md: "مرحبا\n\nHello" }).richContent).root.children.map((b: any) => b.direction)).toEqual(["rtl", "ltr"]);
  });
});

describe("Word", () => {
  it("reads headings, lists, formatting and tables, without deleted text or repeats", async () => {
    const p = (inner: string, props = "") => `<w:p><w:pPr>${props}</w:pPr>${inner}</w:p>`;
    const r = (text: string, props = "") => `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r>`;
    const bytes = await zip({
      "word/document.xml": `<?xml version="1.0"?><w:document><w:body>${p(r("Kapitel", "<w:b/>"), '<w:pStyle w:val="berschrift1"/>')}${p(r("Salt ") + r("&amp; ", "<w:b/>") + r("smoke", '<w:b/><w:i w:val="0"/>') + "<w:del><w:r><w:delText>gone</w:delText></w:r></w:del>")}${p(r("one"), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="3"/></w:numPr>')}<w:tbl><w:tr><w:tc>${p(r("A"))}</w:tc><w:tc>${p(r("B"))}</w:tc></w:tr></w:tbl><w:p/><mc:AlternateContent><mc:Choice><w:drawing/></mc:Choice><mc:Fallback>${p(r("twice"))}</mc:Fallback></mc:AlternateContent></w:body></w:document>`,
      "word/styles.xml": `<w:styles><w:style w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style></w:styles>`,
      "word/numbering.xml": `<w:numbering><w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="3"><w:abstractNumId w:val="7"/></w:num></w:numbering>`,
    });
    const [item] = await readImportFiles([file("Act 1/ch_one.docx", bytes)]);
    expect(item).toMatchObject({ kind: "doc", title: "ch one", folder: ["Act 1"], pictures: 1 });
    if (item.kind !== "doc") throw new Error();
    expect(asMd(item.source).md).toBe("# Kapitel\n\nSalt **& smoke**\n\n- one\n\nA | B");
  });
});

describe("a batch", () => {
  it("says what it can't use and never stops on a bad file", async () => {
    const items = await readImportFiles([file("a.docx", "not a zip"), file("b.png", "x"), file("c.pdf", "x"), file("d.md", "  "), file("e.json", '{"a":1}'), file("Kai: notes.txt", "Hi")]);
    expect(items.map((i) => (i.kind === "skip" ? i.reason : i.kind))).toEqual(["unreadable", "image", "type", "empty", "noList", "doc"]);
    expect(items[5]).toMatchObject({ title: "Kai - notes" });
  });
  it("names, matches and encodings", () => {
    const taken = new Set(["lore/orun"]);
    expect([freeName("Orun", ["Lore"], taken), freeName("Orun", ["Lore"], taken), freeName("Orun", [], taken)]).toEqual(["Orun 2", "Orun 3", "Orun"]);
    expect(matchingTable("cast main", [cast])?.id).toBe("cast_1");
    expect(isIgnoredPath("Vault/.obsidian/app.json")).toBe(true);
    expect(decodeText(new Uint8Array([0x43, 0x61, 0x66, 0xe9]))).toBe("Café");
  });
});
