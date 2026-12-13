// OAuth protected-resource metadata (RFC 9728) for the MCP endpoint (api/mcp.ts). MCP
// clients read this to find the authorization server: Supabase Auth's OAuth 2.1 server.
export const config = { runtime: "edge" };

export default async function handler(): Promise<Response> {
  const base = (process.env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const body = {
    resource: "https://app.rpgstorytoolkit.com/mcp",
    authorization_servers: [`${base}/auth/v1`],
    bearer_methods_supported: ["header"],
    // No `openid`: see SCOPES in api/mcp.ts (ID tokens need asymmetric JWT keys).
    scopes_supported: ["email", "profile"],
    resource_name: "RPG Story Toolkit",
    resource_documentation: "https://rpgstorytoolkit.com",
  };
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
