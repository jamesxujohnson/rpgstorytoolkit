import { describe, expect, it } from "vitest";
import { createSeedProject } from "../platform/seedProject";
import { writeGameFiles, findEngineRoot, type VaultFs } from "../platform/vaultFiles";
import { buildDatasetFile } from "../dialogueExport";
import {
  buildCollectionExport, buildEngineFiles, resolveFormats, conditionSlugs,
  csvCell, godotValue, conditionInk, conditionYarn, tableCsv, conditionCsv, rpgMakerPlugin,
} from "../engineFormats";
import type { Project } from "../types";

// A tiny RFC 4180 reader, to check that CSV files read back to the same values.
function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  return rows;
}

// In-memory vault for writeGameFiles.
function memFs(initial: Record<string, string> = {}): VaultFs & { files: Map<string, string> } {
  const files = new Map(Object.entries(initial));
  const dirs = new Set<string>();
  return {
    files,
    async exists(p) { return files.has(p) || dirs.has(p) || [...files.keys()].some((k) => k.startsWith(p + "/")); },
    async read(p) { if (!files.has(p)) throw new Error("missing " + p); return files.get(p)!; },
    async write(p, c) { files.set(p, c); },
    async mkdir(p) { dirs.add(p); },
    async rename(a, b) { for (const k of [...files.keys()]) if (k === a || k.startsWith(a + "/")) { files.set(b + k.slice(a.length), files.get(k)!); files.delete(k); } },
    async listDir(p) { return [...new Set([...files.keys()].filter((k) => k.startsWith(p + "/")).map((k) => k.slice(p.length + 1).split("/")[0]))]; },
    async deleteFile(p) { files.delete(p); },
    async trash(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + "/")) files.delete(k); dirs.delete(p); },
    async pruneEmptyDirs() {},
  };
}

const seed = (): Project => createSeedProject(undefined, "developer", "en");
const withAll = (p: Project): Project => ({ ...p, engineFormats: { data: ["json", "csv", "godot", "unity", "rpgmaker"], dialogue: ["ink", "yarn"], documents: ["md"] } });

describe("engine formats", () => {
  it("defaults to JSON + Markdown, so existing vaults write exactly what they did", async () => {
    expect(resolveFormats(undefined)).toEqual({ data: ["json"], dialogue: [], documents: ["md"] });
    const fs = memFs();
    await writeGameFiles(fs, "/v", seed());
    const top = new Set([...fs.files.keys()].map((k) => k.split("/")[2]));
    expect([...top].sort()).toEqual(["conditions", "documents", "tables"]);
    expect(fs.files.has("/v/.evenstory/engine-files.json")).toBe(false);
  });

  it("writes every format into its own folder and leaves the JSON files byte-identical", async () => {
    const before = memFs();
    await writeGameFiles(before, "/v", seed());
    const fs = memFs();
    await writeGameFiles(fs, "/v", withAll(seed()));
    for (const [k, v] of before.files) expect(fs.files.get(k), k).toBe(v);
    const top = new Set([...fs.files.keys()].map((k) => k.split("/")[2]));
    for (const f of ["csv", "godot", "unity", "rpgmaker", "ink", "yarn"]) expect(top.has(f), f).toBe(true);
    expect(fs.files.has("/v/godot/rpgst_table.gd")).toBe(true);
    expect(fs.files.has("/v/unity/RpgstTable.cs.meta")).toBe(true);
    expect(fs.files.has("/v/rpgmaker/RPGST_Data.js")).toBe(true);
  });

  it("turning a format off removes only the files it wrote", async () => {
    const fs = memFs({ "/v/godot/my_own_script.gd": "keep me" });
    await writeGameFiles(fs, "/v", withAll(seed()));
    const p = seed();
    p.engineFormats = { data: ["json", "csv"], dialogue: ["yarn"] };
    await writeGameFiles(fs, "/v", p);
    const keys = [...fs.files.keys()];
    expect(keys.filter((k) => k.startsWith("/v/godot/"))).toEqual(["/v/godot/my_own_script.gd"]);
    expect(keys.some((k) => k.startsWith("/v/unity/"))).toBe(false);
    expect(keys.some((k) => k.startsWith("/v/ink/"))).toBe(false);
    expect(keys.some((k) => k.startsWith("/v/csv/"))).toBe(true);
    expect(keys.some((k) => k.startsWith("/v/yarn/"))).toBe(true);
  });

  it("a renamed table's old files go away", async () => {
    const fs = memFs();
    const p = withAll(seed());
    await writeGameFiles(fs, "/v", p);
    const renamed = { ...p, collections: p.collections.map((c, i) => (i === 0 ? { ...c, name: "Heroes" } : c)) };
    await writeGameFiles(fs, "/v", renamed);
    const old = p.collections[0].name.toLowerCase();
    expect([...fs.files.keys()].some((k) => k.startsWith("/v/csv/tables/") && k.includes(`/${old}.csv`))).toBe(false);
    expect(fs.files.has("/v/csv/tables/heroes.csv")).toBe(true);
  });

  it("JSON can be turned off, and only the app's own table files are removed", async () => {
    const fs = memFs({ "/v/tables/notes.txt": "mine" });
    await writeGameFiles(fs, "/v", seed());
    const p = seed();
    p.engineFormats = { data: ["csv"] };
    await writeGameFiles(fs, "/v", p);
    expect([...fs.files.keys()].filter((k) => k.startsWith("/v/tables/"))).toEqual(["/v/tables/notes.txt"]);
    expect([...fs.files.keys()].some((k) => k.startsWith("/v/conditions/"))).toBe(false);
  });

  it("CSV tables read back to the same values as the JSON (ID first)", () => {
    const p = seed();
    for (const c of p.collections) {
      const rows = readCsv(tableCsv(c, p.collections));
      const json = buildCollectionExport(c, p.collections);
      const head = rows[0];
      expect(head[0]).toBe(c.schema.find((f) => f.id === "id")!.label);
      json.forEach((rec, i) => {
        for (const [k, v] of Object.entries(rec)) {
          const got = rows[i + 1][head.indexOf(k)];
          expect(got).toBe(typeof v === "object" ? JSON.stringify(v) : String(v));
        }
      });
    }
  });

  it("CSV conditions hold every entry, so the JSON tree can be rebuilt from them", () => {
    const p = seed();
    for (const { ds } of conditionSlugs(p)) {
      const rows = readCsv(conditionCsv(p, ds));
      const nested = buildDatasetFile(p, ds);
      expect(rows[0].slice(0, nested.fields.length)).toEqual(nested.fields);
      expect(rows.length - 1).toBe(ds.entries.length);
      // Walk each CSV row's keys into the JSON tree and find its value there.
      for (const r of rows.slice(1)) {
        let node: any = nested.results;
        for (const k of r.slice(0, nested.fields.length)) node = node[k];
        expect(node.some((x: any) => String(x.value) === r[nested.fields.length + 2])).toBe(true);
      }
    }
  });

  it("condition files key speakers by record ID, not name", () => {
    const p = seed();
    const ds = p.datasets!.find((d) => d.entries.some((e) => e.subjectEntityId))!;
    const file = buildDatasetFile(p, ds);
    expect(file.fields[0]).toBe("subject");
    const ids = ds.entries.filter((e) => e.subjectEntityId).map((e) => {
      const row = p.collections.find((c) => c.id === e.subjectCollectionId)!.rows.find((r) => r.id === e.subjectEntityId)!;
      return String(row.values.id);
    });
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(id).toMatch(/^[A-Z0-9_]+$/);
      expect(Object.keys(file.results)).toContain(id);
    }
  });

  it("escapes awkward text in every format", () => {
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("line\nbreak")).toBe('"line\nbreak"');
    expect(godotValue('a "q" \\ b\nc')).toBe('"a \\"q\\" \\\\ b\\nc"');
    expect(godotValue({ x: [1, true, null] })).toBe('{\n\t"x": [\n\t\t1,\n\t\ttrue,\n\t\tnull\n\t]\n}');
    const p = seed();
    const ds = p.datasets[0];
    const odd = {
      ...ds,
      entries: [{ ...ds.entries[0], result: { kind: "text" as const, value: "-> {not} a // divert #tag" } }],
    };
    const ink = conditionInk(p, odd);
    expect(ink).toContain("\\-> \\{not\\} a \\/\\/ divert \\#tag");
    const yarn = conditionYarn(p, odd);
    expect(yarn).toContain("-\\> \\{not\\} a \\/\\/ divert \\#tag");
  });

  // Found by compiling with inklecate 1.2.1 and YarnSpinner.Compiler 3.3.2 (Dec 2026).
  it("names with braces stay text in ink tags and Yarn commands, and records go by ID", () => {
    const p = seed();
    const items = p.collections.find((c) => c.name === "Items")!;
    const row = items.rows[0];
    items.name = "Big {x} // sword > \\ \"q\"";
    const ds = { id: "q", name: "Q", fieldDefs: [], entries: [{ id: "e", fields: {}, result: { kind: "column" as const, collectionId: items.id, entityId: row.id, fieldId: "name", value: "{y}" } }] };
    const id = String(row.values.id);
    expect((buildDatasetFile(p, ds).results as any)._).toEqual([expect.objectContaining({ kind: "column", record: id })]);
    const ink = conditionInk(p, ds);
    expect(ink).toContain(`#table:Big \\{x\\} \\/\\/ sword > \\\\ "q" #record:${id} #field:Name`);
    const yarn = conditionYarn(p, ds);
    expect(yarn).toContain(`<<rpgst_set "Big {"{"}x{"}"} // sword {">"} \\\\ \\"q\\"" ${id} Name "{"{"}y{"}"}">>`);
  });

  it("a speaker's name with # or brackets in it doesn't break the Yarn line", () => {
    const p = seed();
    const { ds } = conditionSlugs(p)[0];
    const said = ds.entries.find((e) => e.subjectEntityId)!;
    p.collections.find((c) => c.id === said.subjectCollectionId)!.rows.find((r) => r.id === said.subjectEntityId)!.values.name = "Guard #2 [night] {x}";
    expect(conditionYarn(p, ds)).toMatch(/^Guard \\#2 \\\[night\\\] \\\{x\\\}: /m);
  });

  it("Ink and Yarn have one knot / node per scene with every line", () => {
    const p = seed();
    for (const { ds } of conditionSlugs(p)) {
      const texts = ds.entries.filter((e) => e.result.kind === "text").map((e) => String(e.result.value));
      const ink = conditionInk(p, ds);
      const yarn = conditionYarn(p, ds);
      for (const t of texts) {
        const first = t.split("\n")[0].replace(/[{}#|[\]\\]/g, "");
        expect(ink.replace(/\\/g, "")).toContain(first);
        expect(yarn.replace(/\\/g, "")).toContain(first);
      }
      expect((yarn.match(/^title: /gm) ?? []).length).toBe((yarn.match(/^===$/gm) ?? []).length);
      expect((ink.match(/^=== /gm) ?? []).length).toBe((yarn.match(/^title: /gm) ?? []).length);
    }
  });

  it("Unity assets are valid YAML holding every record value", async () => {
    const yaml: any = await import("js-yaml" as string);
    const p = seed();
    const files = buildEngineFiles({ ...p, engineFormats: { data: ["unity"] } });
    const assets = files.filter((f) => f.path.endsWith(".asset"));
    expect(assets.length).toBe(p.collections.length + p.datasets.length);
    for (const c of p.collections) {
      const f = assets.find((a) => a.path.startsWith("unity/Tables/") && a.content.includes(`tableName: ${JSON.stringify(c.name)}`))!;
      const doc = yaml.load(f.content.split("\n").slice(3).join("\n")).MonoBehaviour;
      const json = buildCollectionExport(c, p.collections);
      expect(doc.records.length).toBe(json.length);
      doc.records.forEach((r: any, i: number) => {
        for (const v of r.values) expect(v.value).toBe(String(json[i][v.key]));
      });
    }
  });

  it("RPG Maker files look like its database and list everything in index.json", () => {
    const p = seed();
    const files = buildEngineFiles({ ...p, engineFormats: { data: ["rpgmaker"] } });
    const index = JSON.parse(files.find((f) => f.path === "rpgmaker/index.json")!.content);
    expect(index.tables.length).toBe(p.collections.length);
    for (const t of index.tables) {
      const data = JSON.parse(files.find((f) => f.path === "rpgmaker/" + t.file)!.content);
      expect(data[0]).toBeNull();
      expect(data[1].id).toBe(1);
      expect(typeof data[1].key).toBe("string");
    }
  });

  it("the RPG Maker plugin has help in each editor language, all with the same folder setting", () => {
    const js = rpgMakerPlugin("my/folder");
    const blocks = [...js.matchAll(/\/\*:(\w*)\n([\s\S]*?)\*\//g)];
    expect(blocks.map((b) => b[1])).toEqual(["", "ja", "zh", "es", "pt", "de"]);
    for (const [, , body] of blocks) {
      expect(body).toContain("@target MZ");
      expect(body).toContain("@param folder");
      expect(body).toContain("@default my/folder");
      expect(body).toContain('$rpgst.lookup("Dialogue", "ARIA", 1, 2)');
    }
    expect(() => new Function(js)).not.toThrow();
  });

  it("every script the app writes into a game says it is MIT licensed", async () => {
    const p = createSeedProject("Licence test", undefined, "en");
    const files = buildEngineFiles({ ...p, engineFormats: { data: ["godot", "unity", "rpgmaker"] } });
    const scripts = files.filter((f) => /\.(gd|cs|js)$/.test(f.path));
    expect(scripts.map((f) => f.path.split("/").pop()).sort()).toEqual(
      ["RPGST_Data.js", "RpgstCondition.cs", "RpgstTable.cs", "rpgst_condition.gd", "rpgst_table.gd"],
    );
    for (const f of scripts) expect(f.content).toContain("MIT licence");
  });

  it("finds the Godot project the vault sits in", async () => {
    const fs = memFs({ "/games/evenrift/project.godot": "" });
    expect(await findEngineRoot(fs, "/games/evenrift/data/story")).toEqual({ engine: "godot", rel: "data/story", dir: "/games/evenrift" });
    const files = buildEngineFiles({ ...seed(), engineFormats: { data: ["csv"] } }, { inGodot: true });
    expect(files.some((f) => f.path.endsWith(".csv.import"))).toBe(true);
    expect(await findEngineRoot(memFs(), "/x/y")).toBeNull();
  });
});

describe("engine files edited outside the app", () => {
  it("are backed up before the app writes over them", async () => {
    const fs = memFs();
    const p = { ...seed(), engineFormats: { data: ["json" as const, "csv" as const] } };
    await writeGameFiles(fs, "/v", p);
    fs.files.set("/v/csv/tables/characters.csv", "ID,Name\r\nARIA,Edited in a spreadsheet\r\n");
    const p2 = { ...p, collections: p.collections.map((c, i) => (i === 0 ? { ...c, rows: c.rows.slice(0, 1) } : c)) };
    await writeGameFiles(fs, "/v", p2);
    const backups = [...fs.files.keys()].filter((k) => k.startsWith("/v/.evenstory/backups/engine-edits/"));
    expect(backups.length).toBe(1);
    expect(backups[0].endsWith("/csv/tables/characters.csv")).toBe(true);
    expect(fs.files.get(backups[0])).toContain("Edited in a spreadsheet");
    // A file the app wrote and nobody touched isn't backed up.
    await writeGameFiles(fs, "/v", p);
    expect([...fs.files.keys()].filter((k) => k.startsWith("/v/.evenstory/backups/")).length).toBe(1);
  });
});

describe("stored setting", () => {
  it("keeps only known formats", async () => {
    const { cleanEngineFormats } = await import("../engineFormats");
    expect(cleanEngineFormats(undefined)).toBeUndefined();
    expect(cleanEngineFormats({ data: ["csv", "nope"], engine: "godot", x: 1 })).toEqual({ data: ["csv"], engine: "godot" });
    expect(cleanEngineFormats({ data: [] })).toEqual({ data: [] });
  });
});
