import { describe, it, expect } from "vitest";
import {
  aiPresence, nextWebPresence, parsePresenceRecords, prettyClientName, presenceFileName, stampPresence, tokenClientId,
  AI_LIVE_DESKTOP_MS, AI_LIVE_WEB_MS,
} from "../aiPresence";

const T0 = Date.parse("2026-12-16T10:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

describe("aiPresence", () => {
  it("names the common MCP clients", () => {
    expect(prettyClientName("claude-ai")).toBe("Claude");
    expect(prettyClientName("claude-code")).toBe("Claude Code");
    expect(prettyClientName("openai-mcp")).toBe("ChatGPT");
    expect(prettyClientName("cursor-vscode")).toBe("Cursor");
    expect(prettyClientName("my_cool-client")).toBe("My Cool Client");
    expect(prettyClientName("")).toBe("AI assistant");
    expect(presenceFileName("Claude AI/../x")).toBe("claude-ai-x.json");
  });

  it("desktop: live while the heartbeat is fresh and not closed", () => {
    const rec = stampPresence(undefined, { client: "claude-ai" }, T0);
    expect(aiPresence([rec], "desktop", T0 + 10_000)[0]).toMatchObject({ name: "Claude", live: true });
    expect(aiPresence([rec], "desktop", T0 + AI_LIVE_DESKTOP_MS + 1)[0].live).toBe(false);
    const closed = { ...rec, closedAt: iso(T0 + 5000), seenAt: iso(T0 + 5000) };
    expect(aiPresence([closed], "desktop", T0 + 6000)[0].live).toBe(false);
  });

  it("web: live when used in the last 15 minutes; gone after 30 days", () => {
    const rec = stampPresence(undefined, { client: "claude-ai", tool: "get_overview" }, T0);
    expect(rec.tool).toBe("get_overview");
    expect(aiPresence([rec], "web", T0 + AI_LIVE_WEB_MS - 1)[0].live).toBe(true);
    expect(aiPresence([rec], "web", T0 + AI_LIVE_WEB_MS + 1)[0].live).toBe(false);
    expect(aiPresence([rec], "web", T0 + 31 * 86400_000)).toEqual([]);
  });

  it("one entry per app, live first", () => {
    const a = stampPresence(undefined, { client: "claude-ai" }, T0 - 3600_000);
    const b = stampPresence(undefined, { client: "Claude" }, T0);
    const c = stampPresence(undefined, { client: "cursor" }, T0 - 7200_000);
    const out = aiPresence([c, a, b], "desktop", T0 + 1000);
    expect(out.map((p) => [p.name, p.live])).toEqual([["Claude", true], ["Cursor", false]]);
  });

  it("keeps the last tool call across later stamps", () => {
    const a = stampPresence(undefined, { client: "claude-ai", tool: "search" }, T0);
    const b = stampPresence(a, {}, T0 + 60_000);
    expect(b.toolAt).toBe(iso(T0));
    expect(b.startedAt).toBe(iso(T0));
    expect(b.seenAt).toBe(iso(T0 + 60_000));
  });

  it("web stamps: throttled, keyed by OAuth client", () => {
    const first = nextWebPresence(undefined, { clientId: "cid", client: "claude-ai" }, T0)!;
    expect(first.cid.client).toBe("claude-ai");
    expect(nextWebPresence(first, { clientId: "cid" }, T0 + 60_000)).toBeNull();
    // A first tool call is worth writing straight away.
    const withTool = nextWebPresence(first, { clientId: "cid", tool: "get_overview" }, T0 + 60_000)!;
    expect(withTool.cid.tool).toBe("get_overview");
    expect(withTool.cid.client).toBe("claude-ai");
    expect(nextWebPresence(withTool, { clientId: "cid", tool: "search" }, T0 + 120_000)).toBeNull();
    expect(nextWebPresence(withTool, { clientId: "cid" }, T0 + 10 * 60_000)).not.toBeNull();
  });

  it("ignores junk", () => {
    expect(parsePresenceRecords({ a: { seenAt: "nope" }, b: 3, c: { client: "x", seenAt: iso(T0) } })).toHaveLength(1);
    expect(parsePresenceRecords(null)).toEqual([]);
  });

  it("reads the client id from a token", () => {
    const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    expect(tokenClientId(`h.${b64({ sub: "u", client_id: "abc-123" })}.s`)).toBe("abc-123");
    expect(tokenClientId(`h.${b64({ sub: "u" })}.s`)).toBeUndefined();
    expect(tokenClientId("garbage")).toBeUndefined();
  });
});
