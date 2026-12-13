// Tells IndexNow search engines (Bing, Yandex, Naver, Seznam, Yep...) that a public
// wiki changed, so they recrawl it without waiting. Called by the app after a wiki is
// published (and at most every few hours after saves). It only ever submits the public
// URLs of a wiki that is published, allows indexing and was updated in the last
// 15 minutes, so calling it for someone else's wiki does nothing useful or harmful.
// The key file is public/<key>.txt (the same key as the three websites).
export const config = { runtime: "edge" };

const APP = "https://app.rpgstorytoolkit.com";
const HOST = "app.rpgstorytoolkit.com";
const KEY = "646628b74f024c5af1c2ef2606d9532a";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== "POST") return json(405, { ok: false });
  let slug = "";
  try {
    slug = String(((await req.json()) as { slug?: unknown })?.slug ?? "");
  } catch { /* bad body */ }
  if (!/^[A-Za-z0-9._~-]{1,120}$/.test(slug)) return json(400, { ok: false });
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!base || !key) return json(500, { ok: false });

  type Snap = {
    documents?: { id: string }[];
    collections?: { id: string; rows?: { id: string }[] }[];
    worldMap?: { imagePath?: string };
  };
  type Row = { slug: string; snapshot?: Snap; settings?: { allowIndexing?: boolean }; updated_at?: string };
  let row: Row | null = null;
  try {
    const r = await fetch(
      `${base}/rest/v1/public_wikis?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=slug,snapshot,settings,updated_at&limit=1`,
      { headers: { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" } },
    );
    if (r.ok) row = ((await r.json()) as Row[])[0] ?? null;
  } catch { /* none */ }
  if (!row || row.settings?.allowIndexing === false) return json(200, { ok: false, reason: "not indexable" });
  const updated = Date.parse(String(row.updated_at ?? ""));
  if (!isFinite(updated) || Date.now() - updated > 15 * 60 * 1000) return json(200, { ok: false, reason: "not recently updated" });

  const home = `${APP}/${encodeURIComponent(row.slug)}`;
  const snap: Snap = row.snapshot ?? {};
  const urls = [home];
  for (const d of Array.isArray(snap.documents) ? snap.documents : []) urls.push(`${home}/page/${encodeURIComponent(d.id)}`);
  for (const c of Array.isArray(snap.collections) ? snap.collections : []) {
    const colUrl = `${home}/collection/${encodeURIComponent(c.id)}`;
    urls.push(colUrl);
    for (const r of Array.isArray(c.rows) ? c.rows : []) urls.push(`${colUrl}?entity=${encodeURIComponent(r.id)}`);
  }
  if (snap.worldMap?.imagePath) urls.push(`${home}/map`);

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `${APP}/${KEY}.txt`, urlList: urls.slice(0, 10000) }),
    });
    return json(200, { ok: res.status === 200 || res.status === 202, status: res.status, submitted: Math.min(urls.length, 10000) });
  } catch {
    return json(200, { ok: false, reason: "indexnow unreachable" });
  }
}
