// Older MCP clients (2025-03-26 spec) look for authorization-server metadata on the MCP
// server's own origin. Serve Supabase Auth's OAuth 2.1 server metadata from here too.
export const config = { runtime: "edge" };

export default async function handler(): Promise<Response> {
  const base = (process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const r = await fetch(`${base}/.well-known/oauth-authorization-server/auth/v1`).catch(() => null);
  if (!r || !r.ok) return new Response("Not found", { status: 404 });
  return new Response(await r.text(), {
    headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
