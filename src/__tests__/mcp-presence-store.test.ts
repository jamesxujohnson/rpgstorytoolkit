import { afterEach, describe, expect, it, vi } from "vitest";
import { notePresence } from "../../api/mcp";

// Supabase refuses PUT /auth/v1/user for OAuth tokens, so the stamp must go to the table.
describe("web MCP presence", () => {
  afterEach(() => vi.unstubAllGlobals());

  const run = async (apps: unknown) => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(init?.method === "POST" ? null : JSON.stringify(apps ? [{ apps }] : []), { status: init?.method === "POST" ? 201 : 200 });
    });
    await notePresence("http://sb", "anon", "tok", "u1", { clientId: "cid", client: "claude-ai", tool: "search" });
    return calls;
  };

  it("upserts the user's own row", async () => {
    const calls = await run(null);
    expect(calls).toHaveLength(2);
    expect(calls.every((c) => c.url.startsWith("http://sb/rest/v1/ai_presence?"))).toBe(true);
    const body = JSON.parse(String(calls[1].init?.body));
    expect(body.user_id).toBe("u1");
    expect(body.apps.cid).toMatchObject({ client: "claude-ai", tool: "search" });
  });

  it("writes nothing when it was stamped a moment ago", async () => {
    const at = new Date().toISOString();
    expect(await run({ cid: { client: "claude-ai", seenAt: at, toolAt: at, startedAt: at } })).toHaveLength(1);
  });
});
