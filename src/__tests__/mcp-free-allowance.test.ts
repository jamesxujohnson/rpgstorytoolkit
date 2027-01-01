import { afterEach, describe, expect, it, vi } from "vitest";
import { makeStore } from "../../api/mcp";
import { handleRpc } from "../mcp/protocol";
import { createSeedProject } from "../platform/seedProject";

// Free web accounts get 50 AI requests a month (counted by use_ai_request in the
// database) and keep the app's 3-document limit; Pro has neither.
describe("web MCP on the free plan", () => {
  afterEach(() => vi.unstubAllGlobals());

  const setup = (usage: object | null) => {
    const row = { id: "p1", name: "My Game", data: createSeedProject("My Game"), updated_at: "t1" };
    let saves = 0;
    let counted = 0;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const reply = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
      if (url.endsWith("/rpc/use_ai_request")) { counted++; return usage ? reply(usage) : reply({}, 500); }
      if (init?.method === "PATCH") { saves++; row.data = JSON.parse(String(init.body)).data; return reply([row]); }
      return reply([row]);
    });
    const call = async (name: string, args: object = {}) => {
      // A fresh store each time, as each HTTP request makes one.
      const r: any = await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, makeStore("http://sb", "anon", "tok", "u1"));
      return { text: r.result.content.map((c: any) => c.text).join("\n") as string, isError: !!r.result.isError };
    };
    return { call, saves: () => saves, counted: () => counted };
  };

  it("works under the cap and warns only when few are left", async () => {
    const a = setup({ pro: false, allowed: true, used: 3, limit: 50 });
    const r = await a.call("get_overview");
    expect(r.isError).toBe(false);
    expect(r.text).not.toContain("Free plan:");
    expect(a.counted()).toBe(1);
    const b = setup({ pro: false, allowed: true, used: 49, limit: 50 });
    expect((await b.call("get_overview")).text).toContain("1 AI request left this month");
  });

  it("refuses past the cap with the Pro offer", async () => {
    const r = await setup({ pro: false, allowed: false, used: 50, limit: 50 }).call("get_overview");
    expect(r.isError).toBe(true);
    expect(r.text).toContain("50 free AI requests");
    expect(r.text).toContain("?upgrade=1");
  });

  it("refuses when the count can't be checked", async () => {
    expect((await setup(null).call("get_overview")).isError).toBe(true);
  });

  it("keeps the free document limit, and Pro has none", async () => {
    const add = async (s: ReturnType<typeof setup>) => {
      const out = [];
      for (let i = 1; i <= 4; i++) out.push((await s.call("create_document", { title: `Chapter ${i}`, markdown: "Hi" })).isError);
      return out;
    };
    const free = setup({ pro: false, allowed: true, used: 1, limit: 50 });
    expect(await add(free)).toEqual([false, false, false, true]);
    expect(free.saves()).toBe(3);
    expect(await add(setup({ pro: true, allowed: true }))).toEqual([false, false, false, false]);
  });
});
