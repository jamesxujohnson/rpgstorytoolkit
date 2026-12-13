// Older MCP clients (2025-03-26 spec) look for authorization-server metadata on the MCP
// server's own origin. Serve Supabase Auth's OAuth 2.1 server metadata from here too.
export const config = { runtime: "edge" };

export default async function handler(): Promise<Response> {
  const base = (process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const r = await fetch(`${base}/.well-known/oauth-authorization-server/auth/v1`).catch(() => null);
  if (!r || !r.ok) return new Response("Not found", { status: 404 });
  // Drop `openid` from the advertised scopes: ID tokens fail while the project signs JWTs
  // with HS256 (see SCOPES in api/mcp.ts), and clients pick their scopes from this list.
  const meta = await r.json().catch(() => null);
  if (!meta) return new Response("Not found", { status: 404 });
  if (Array.isArray(meta.scopes_supported)) meta.scopes_supported = meta.scopes_supported.filter((s: unknown) => s !== "openid");
  return new Response(JSON.stringify(meta), {
    headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
