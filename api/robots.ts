// robots.txt for app.rpgstorytoolkit.com: everything may be crawled (the editor app
// marks itself noindex), and every published wiki that allows indexing is listed
// with its own sitemap (api/wiki-sitemap.ts).
export const config = { runtime: "edge" };

const APP = "https://app.rpgstorytoolkit.com";

export default async function handler(): Promise<Response> {
  const lines = ["User-agent: *", "Allow: /", ""];
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (base && key) {
    try {
      const r = await fetch(`${base}/rest/v1/public_wikis?published=eq.true&select=slug,settings&order=updated_at.desc&limit=1000`, {
        headers: { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" },
      });
      if (r.ok) {
        for (const w of (await r.json()) as any[]) {
          if (!w?.slug || w.settings?.allowIndexing === false || !/^[A-Za-z0-9._~-]+$/.test(w.slug)) continue;
          lines.push(`Sitemap: ${APP}/${w.slug}/sitemap.xml`);
        }
      }
    } catch { /* plain robots.txt */ }
  }
  return new Response(lines.join("\n") + "\n", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600, s-maxage=3600" },
  });
}
