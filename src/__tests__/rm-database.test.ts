import { describe, it, expect } from "vitest";
import type { Collection, Project } from "../types";
import { rmColumns, pushTable, pullTable, suggestRmFile, noteTags, rmStringify, rmTemplate, cleanRmDatabaseMap } from "../rmDatabase";
import { writeGameFiles, pullRpgMakerDatabase, type VaultFs } from "../platform/vaultFiles";

function memFs(initial: Record<string, string> = {}): VaultFs & { files: Map<string, string> } {
  const files = new Map(Object.entries(initial));
  const dirs = new Set<string>();
  return {
    files,
    async exists(p) { return files.has(p) || dirs.has(p) || [...files.keys()].some((k) => k.startsWith(p + "/")); },
    async read(p) { if (!files.has(p)) throw new Error("missing " + p); return files.get(p)!; },
    async write(p, c) { files.set(p, c); },
    async mkdir(p) { dirs.add(p); },
    async rename() {},
    async listDir(p) { return [...new Set([...files.keys()].filter((k) => k.startsWith(p + "/")).map((k) => k.slice(p.length + 1).split("/")[0]))]; },
    async deleteFile(p) { files.delete(p); },
    async trash(p) { for (const k of [...files.keys()]) if (k === p || k.startsWith(p + "/")) files.delete(k); },
    async pruneEmptyDirs() {},
  };
}

const items = (): Collection => ({
  id: "col-items", name: "Items", kind: "generic", color: "#fff",
  schema: [
    { id: "id", label: "ID", type: "string" },
    { id: "name", label: "Name", type: "string" },
    { id: "description", label: "Description", type: "text" },
    { id: "f-price", label: "Price", type: "number" },
    { id: "f-rarity", label: "Rarity", type: "string" },
    { id: "f-icon", label: "Icon", type: "number" },
  ],
  rows: [
    { id: "r1", values: { id: "POTION_PLUS", name: "Potion+", description: "Heals a lot.", "f-price": 120, "f-rarity": "Rare", "f-icon": 176 } },
    { id: "r2", values: { id: "ETHER", name: "Ether", description: "Restores MP.", "f-price": "", "f-rarity": "Common", "f-icon": 177 } },
  ],
});

// A database as RPG Maker MZ's new-project template has it: one item of the user's own and
// a few blank slots.
const userPotion = { ...rmTemplate("Items", 1), name: "Potion", description: "Heals 500 HP.", price: 50, note: "<Category:Heal>\nMy own note" };
const freshDb = () => [null, userPotion, rmTemplate("Items", 2), rmTemplate("Items", 3)];

const ownedBy = (data: unknown[], id: string) => data.find((e) => e && noteTags((e as { note: string }).note).get("rpgst") === id) as Record<string, any>;

describe("RPG Maker database: columns", () => {
  it("puts columns RPG Maker has into its fields and the rest into note tags", () => {
    const cols = rmColumns(items(), "Items");
    const by = Object.fromEntries(cols.map((c) => [c.label, c.target]));
    expect(by.Name).toEqual({ kind: "field", key: "name", type: "string" });
    expect(by.Description).toEqual({ kind: "field", key: "description", type: "string" });
    expect(by.Price).toEqual({ kind: "field", key: "price", type: "number" });
    expect(by.Icon).toEqual({ kind: "field", key: "iconIndex", type: "number" });
    expect(by.Rarity).toEqual({ kind: "tag", tag: "Rarity" });
    // Weapons: ATK / Defense go into params; Actors: Description into profile.
    const w = rmColumns({ ...items(), schema: [{ id: "a", label: "ATK", type: "number" }, { id: "d", label: "Defense", type: "number" }] }, "Weapons");
    expect(w.map((c) => c.target)).toEqual([{ kind: "param", index: 2 }, { kind: "param", index: 3 }]);
    expect(rmColumns(items(), "Actors").find((c) => c.fieldId === "description")!.target).toEqual({ kind: "field", key: "profile", type: "string" });
  });

  it("guesses the database file from the table's name", () => {
    expect(suggestRmFile("Characters")).toBe("Actors");
    expect(suggestRmFile("Items")).toBe("Items");
    expect(suggestRmFile("Enemies")).toBe("Enemies");
    expect(suggestRmFile("Abilities")).toBe("Skills");
    expect(suggestRmFile("Locations")).toBeUndefined();
    expect(cleanRmDatabaseMap({ a: "Items", b: "Items", c: "Nope" })).toEqual({ a: "Items" });
  });
});

describe("RPG Maker database: two-way", () => {
  it("writes RPGST's records into blank slots and leaves the user's own entries alone", () => {
    const { data, base, changed } = pushTable(items(), "Items", freshDb(), undefined);
    expect(changed).toBe(true);
    expect(data[1]).toEqual(userPotion);
    const plus = ownedBy(data, "POTION_PLUS");
    expect(plus.id).toBe(2);
    expect(plus).toMatchObject({ name: "Potion+", description: "Heals a lot.", price: 120, iconIndex: 176 });
    expect(plus.note).toBe("<rpgst:POTION_PLUS>\n<Rarity:Rare>");
    // An empty number cell goes nowhere (the field keeps its default).
    expect(ownedBy(data, "ETHER")).toMatchObject({ id: 3, price: 0 });
    expect(base.recs.r1.rmId).toBe(2);
    // No edits on either side: nothing to pull, nothing to write.
    expect(pullTable(items(), "Items", data, base).patches).toEqual([]);
    expect(pushTable(items(), "Items", data, base).changed).toBe(false);
  });

  it("takes edits made in RPG Maker, and keeps RPGST's edits on the next save", () => {
    let { data, base } = pushTable(items(), "Items", freshDb(), undefined);
    const plus = ownedBy(data, "POTION_PLUS");
    plus.price = 150;
    plus.note = plus.note.replace("<Rarity:Rare>", "<Rarity:Epic>") + "\nAdded in RPG Maker";
    const pulled = pullTable(items(), "Items", data, base);
    expect(pulled.patches).toEqual([
      { collectionId: "col-items", rowId: "r1", fieldId: "f-price", value: "150" },
      { collectionId: "col-items", rowId: "r1", fieldId: "f-rarity", value: "Epic" },
    ]);
    expect(pulled.changes[0]).toMatchObject({ source: "rpgmaker", item: "Items › Potion+", summary: "Edited in RPG Maker: Price, Rarity" });

    // Apply, then edit the name in RPGST and save.
    const col = items();
    col.rows[0].values = { ...col.rows[0].values, "f-price": "150", "f-rarity": "Epic", name: "Mega Potion" };
    ({ data, base } = pushTable(col, "Items", data, base));
    const after = ownedBy(data, "POTION_PLUS");
    expect(after).toMatchObject({ name: "Mega Potion", price: 150 });
    expect(after.note).toBe("<rpgst:POTION_PLUS>\n<Rarity:Epic>\nAdded in RPG Maker");
    expect(pullTable(col, "Items", data, base).patches).toEqual([]);
  });

  it("reports a value edited on both sides and keeps RPGST's", () => {
    const { data, base } = pushTable(items(), "Items", freshDb(), undefined);
    ownedBy(data, "POTION_PLUS").name = "RM name";
    const col = items();
    col.rows[0].values.name = "RPGST name";
    const pulled = pullTable(col, "Items", data, base);
    expect(pulled.patches).toEqual([]);
    expect(pulled.conflicts).toEqual([expect.objectContaining({ kind: "both", field: "Name", ours: "RPGST name", theirs: "RM name" })]);
    expect(ownedBy(pushTable(col, "Items", data, base).data, "POTION_PLUS").name).toBe("RPGST name");
  });

  it("doesn't go backwards when RPG Maker's open editor saves its older copy", () => {
    let { data, base } = pushTable(items(), "Items", freshDb(), undefined);
    const editorCopy = JSON.parse(JSON.stringify(data)); // RPG Maker loaded the project now
    const col = items();
    col.rows[0].values.description = "Heals everything.";
    ({ data, base } = pushTable(col, "Items", data, base));
    expect(ownedBy(data, "POTION_PLUS").description).toBe("Heals everything.");
    // The user saves in RPG Maker: its old copy overwrites the file.
    const pulled = pullTable(col, "Items", editorCopy, base);
    expect(pulled.patches).toEqual([]);
    expect(pulled.conflicts).toEqual([expect.objectContaining({ kind: "stale", field: "Description", ours: "Heals everything.", theirs: "Heals a lot." })]);
    const restored = pushTable(col, "Items", editorCopy, base);
    expect(ownedBy(restored.data, "POTION_PLUS").description).toBe("Heals everything.");
    // A real edit in RPG Maker afterwards is taken as usual.
    ownedBy(restored.data, "POTION_PLUS").description = "New text from RPG Maker";
    expect(pullTable(col, "Items", restored.data, restored.base).patches).toEqual([
      { collectionId: "col-items", rowId: "r1", fieldId: "description", value: "New text from RPG Maker" },
    ]);
  });

  it("follows an ID rename, blanks a deleted record's entry, and never reads text in a number field as an edit", () => {
    let { data, base } = pushTable(items(), "Items", freshDb(), undefined);
    const col = items();
    col.rows[0].values.id = "HI_POTION";
    col.rows[1].values["f-price"] = "about 30";
    col.rows.push({ id: "r3", values: { id: "ELIXIR", name: "Elixir", description: "", "f-price": 900, "f-rarity": "", "f-icon": 0 } });
    ({ data, base } = pushTable(col, "Items", data, base));
    expect(ownedBy(data, "HI_POTION").id).toBe(2);
    expect(ownedBy(data, "ETHER").note).toBe("<rpgst:ETHER>\n<Price:about 30>\n<Rarity:Common>");
    expect(ownedBy(data, "ELIXIR").id).toBe(4); // appended: no blank slot left
    expect(pullTable(col, "Items", data, base).patches).toEqual([]);

    col.rows.splice(1, 1); // delete ETHER in RPGST
    ({ data } = pushTable(col, "Items", data, base));
    expect(data[3]).toEqual(rmTemplate("Items", 3));
    expect(data[1]).toEqual(userPotion);
    expect(rmStringify(data).split("\n")).toHaveLength(data.length + 2);
  });
});

describe("RPG Maker database: in the vault", () => {
  it("syncs through data/*.json of the RPG Maker project the vault is in", async () => {
    const fs = memFs({
      "/g/game.rmmzproject": "RPGMZ 1.8.0",
      "/g/data/Items.json": rmStringify(freshDb()),
    });
    const project = { documents: [], collections: [items()], datasets: [], engineFormats: { rmDatabase: { "col-items": "Items" } } } as unknown as Project;
    await writeGameFiles(fs, "/g/story", project);
    const written = JSON.parse(fs.files.get("/g/data/Items.json")!);
    expect(ownedBy(written, "ETHER").name).toBe("Ether");
    // The database file was backed up before the first write.
    expect([...fs.files.keys()].some((k) => k.startsWith("/g/story/.evenstory/backups/rpgmaker/") && k.endsWith("/Items.json"))).toBe(true);

    ownedBy(written, "ETHER").name = "Ether (RM)";
    fs.files.set("/g/data/Items.json", rmStringify(written));
    const pulled = await pullRpgMakerDatabase(fs, "/g/story", project);
    expect(pulled.patches).toEqual([{ collectionId: "col-items", rowId: "r2", fieldId: "name", value: "Ether (RM)" }]);

    // Not inside an RPG Maker project: nothing happens.
    const elsewhere = memFs({ "/x/data/Items.json": rmStringify(freshDb()) });
    await writeGameFiles(elsewhere, "/x/story", project);
    expect(elsewhere.files.get("/x/data/Items.json")).toBe(rmStringify(freshDb()));
  });
});

describe("RPG Maker database: bringing in, linking, MV", () => {
  it("brings the game's own entries in as records, tagged so they sync", async () => {
    const { claimEntries, unclaimedCount } = await import("../rmDatabase");
    const db = [null, userPotion, { ...rmTemplate("Items", 2), name: "Hi Potion", price: 200 }, { ...rmTemplate("Items", 3), name: "回復薬" }, rmTemplate("Items", 4)];
    expect(unclaimedCount(db)).toBe(3);
    let n = 0;
    const res = claimEntries(items(), "Items", db, () => `new${++n}`);
    expect(res.rows.map((r) => r.values.id)).toEqual(["POTION", "HI_POTION", "ITEM_3"]);
    expect(res.rows[0].values).toMatchObject({ name: "Potion", description: "Heals 500 HP.", "f-price": 50, "f-rarity": "" });
    expect((res.data[1] as any).note).toBe("<rpgst:POTION>\n<Category:Heal>\nMy own note");
    expect(unclaimedCount(res.data)).toBe(0);
    // Pushing the table with the new rows changes nothing in those entries.
    const col = items();
    col.rows.push(...res.rows);
    const pushed = pushTable(col, "Items", res.data, undefined);
    expect(pushed.data[1]).toMatchObject({ id: 1, name: "Potion", price: 50, description: "Heals 500 HP." });
    expect(pushed.data[2]).toMatchObject({ id: 2, name: "Hi Potion", price: 200 });
  });

  it("syncs with an RPG Maker project linked from elsewhere, and finds MV projects", async () => {
    const { writeRpgMakerLink, rpgMakerRoot, findEngineRoot } = await import("../platform/vaultFiles");
    const fs = memFs({ "/games/mv/Game.rpgproject": "RPGMV 1.6.2", "/games/mv/data/Items.json": rmStringify(freshDb()) });
    expect(await findEngineRoot(fs, "/games/mv/story")).toMatchObject({ engine: "rpgmaker", dir: "/games/mv" });
    expect(await rpgMakerRoot(fs, "/docs/story")).toBeNull();
    await writeRpgMakerLink(fs, "/docs/story", "/games/mv");
    expect(await rpgMakerRoot(fs, "/docs/story")).toEqual({ dir: "/games/mv", linked: true });
    const project = { documents: [], collections: [items()], datasets: [], engineFormats: { rmDatabase: { "col-items": "Items" } } } as unknown as Project;
    await writeGameFiles(fs, "/docs/story", project);
    expect(ownedBy(JSON.parse(fs.files.get("/games/mv/data/Items.json")!), "ETHER").name).toBe("Ether");
  });
});
