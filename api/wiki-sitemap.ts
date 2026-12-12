// Per-wiki XML sitemap: app.rpgstorytoolkit.com/<slug>/sitemap.xml
//
// Lists the wiki's home, pages, tables, records and map, so search engines find every
// page of a published wiki (robots.txt names each indexable wiki's sitemap, see
// api/robots.ts). A wiki whose author turned indexing off gets a 404.
export const config = { runtime: "edge" };

const APP = "https://app.rpgstorytoolkit.com";

const xmlEsc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const notFound = () => new Response("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  if (!slug || !/^[A-Za-z0-9._~-]+$/.test(slug) || !base || !key) return notFound();

  let row: any = null;
  try {
    const r = await fetch(
      `${base}/rest/v1/public_wikis?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=slug,snapshot,settings,updated_at&limit=1`,
      { headers: { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" } },
    );
    if (r.ok) row = ((await r.json()) as any[])[0] ?? null;
  } catch { /* 404 below */ }
  if (!row || row.settings?.allowIndexing === false) return notFound();

  const snap = row.snapshot ?? {};
  const home = `${APP}/${encodeURIComponent(slug)}`;
  const lastmod = row.updated_at ? new Date(row.updated_at).toISOString().slice(0, 10) : "";
  const urls: string[] = [home];
  for (const d of Array.isArray(snap.documents) ? snap.documents : []) urls.push(`${home}/page/${encodeURIComponent(d.id)}`);
  for (const c of Array.isArray(snap.collections) ? snap.collections : []) {
    urls.push(`${home}/collection/${encodeURIComponent(c.id)}`);
    for (const r of Array.isArray(c.rows) ? c.rows : []) urls.push(`${home}/collection/${encodeURIComponent(c.id)}?entity=${encodeURIComponent(r.id)}`);
  }
  if (snap.worldMap?.imagePath) urls.push(`${home}/map`);

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.slice(0, 50000).map((u) => `  <url><loc>${xmlEsc(u)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`).join("\n") +
    `\n</urlset>\n`;
  return new Response(body, {
    status: 200,
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600, s-maxage=600" },
  });
}
