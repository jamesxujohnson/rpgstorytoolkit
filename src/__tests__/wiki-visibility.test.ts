import { describe, expect, it } from "vitest";
import { createSeedProject } from "../platform/seedProject";
import { buildWikiSnapshot, REDACTED_VALUE } from "../wiki/wikiSnapshot";
import { redactForWiki, SPOILER_FORMAT, REDACT_FORMAT } from "../wiki/redact";
import { markdownToRich, richToMarkdown } from "../mcp/richText";

describe("wiki property visibility", () => {
  const setup = () => {
    const p = createSeedProject("T", undefined, "en");
    const c = p.collections.find((x) => x.schema.some((f) => f.id === "role"))!;
    return { p, c };
  };

  it("hides a column, redacts one record, shows another", () => {
    const { p, c } = setup();
    c.wikiFields = { role: "hidden" };
    c.rows[0].wikiCells = { role: "redacted" };
    c.rows[1].wikiCells = { role: "shown" };
    const real = c.rows[0].values.role;
    const snap = buildWikiSnapshot(p, [], [c.id]);
    const rows = snap.collections[0].rows;
    expect(rows[0].values.role).toBe(REDACTED_VALUE);
    expect(JSON.stringify(snap)).not.toContain(String(real));
    expect(rows[1].values.role).toBe(c.rows[1].values.role);
    expect("role" in rows[2].values).toBe(false);
    expect(snap.collections[0].schema.some((f) => f.id === "role")).toBe(true);
  });

  it("drops a column hidden for every record from the schema", () => {
    const { p, c } = setup();
    c.wikiFields = { role: "hidden" };
    const snap = buildWikiSnapshot(p, [], [c.id]);
    expect(snap.collections[0].schema.some((f) => f.id === "role")).toBe(false);
  });

  it("lists spoiler properties", () => {
    const { p, c } = setup();
    c.wikiFields = { role: "spoiler" };
    const snap = buildWikiSnapshot(p, [], [c.id]);
    expect((snap.collections[0].rows[0] as { spoilerFields?: string[] }).spoilerFields).toEqual(["role"]);
  });
});

describe("spoilers", () => {
  const state = { root: { type: "root", children: [{ type: "paragraph", children: [
    { type: "text", text: "Aria is ", format: 0 },
    { type: "text", text: "the lost princess", format: SPOILER_FORMAT },
    { type: "text", text: " and ", format: 0 },
    { type: "text", text: "secret", format: REDACT_FORMAT },
  ] }] } };

  it("hides spoiler text from the plain text but keeps offsets", () => {
    const content = "Aria is the lost princess and secret";
    const r = redactForWiki(JSON.stringify(state), content, []);
    expect(r.spoilerCount).toBe(1);
    expect(r.content).not.toContain("princess");
    expect(r.content.startsWith("Aria is ")).toBe(true);
    expect(r.content.indexOf(" and ")).toBe(content.indexOf(" and "));
    expect(r.richContent).toContain("the lost princess"); // published, blurred by the wiki
    expect(r.richContent).not.toContain("secret");
  });

  it("round-trips through MCP Markdown", () => {
    const md = richToMarkdown(state, () => null);
    expect(md).toContain(">!the lost princess!<");
    const back = markdownToRich(md, (() => null) as never, () => undefined);
    const kids = back.state.root.children[0].children;
    expect(kids.find((k: { text: string }) => k.text === "the lost princess").format).toBe(SPOILER_FORMAT);
  });
});
