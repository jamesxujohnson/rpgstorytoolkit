// Server-rendered head + text for public wiki links, for clients that don't run JavaScript.
//
// The wiki (AuthGate.tsx PublicWiki) sets its title, description and image in the browser,
// so link-preview bots (X, Discord, Slack, WhatsApp, LinkedIn, Bluesky, Facebook...) and AI
// crawlers saw only the bare SPA shell. vercel.json routes those user agents here; this
// returns the same wiki's title, description, share image and readable text.
// Search engines that don't run JavaScript well (Bing, Yandex, Baidu, Naver, Seznam,
// DuckDuckGo, Apple, Petal, Sogou, Coc Coc, Mojeek...) get the same readable page, so a
// wiki is indexable everywhere, not only on Google (which renders the app itself).
// People never land here: anything that isn't a known bot gets the normal app (index.html).
export const config = { runtime: "edge" };

const BOT_UA =
  /facebookexternalhit|facebot|twitterbot|slackbot|slack-imgproxy|discordbot|whatsapp|linkedinbot|telegrambot|bluesky|cardyb|redditbot|pinterest|embedly|iframely|skypeuripreview|mastodon|vkshare|tumblr|xing-contenttabreceiver|gptbot|chatgpt-user|oai-searchbot|claudebot|claude-user|claude-searchbot|perplexitybot|perplexity-user|meta-externalagent|youbot|amazonbot|ccbot|cohere-ai|mistralai-user|bingbot|msnbot|adidxbot|bingpreview|yandex|baiduspider|duckduckbot|duckassistbot|yeti|naverbot|seznambot|applebot|petalbot|sogou|360spider|haosouspider|yisouspider|bytespider|daum|qwantify|qwantbot|mojeek|coccocbot|slurp|ecosia/i;

const APP = "https://app.rpgstorytoolkit.com";
const DEFAULT_IMAGE = `${APP}/og-image.png`;
const MAX_TEXT = 24000;

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Redacted passages arrive as runs of "█" (the real words are never published).
const unmask = (s: string) => s.replace(/\u2588+/g, "[redacted]").replace(/\u2591+/g, "[spoiler]");

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

// Plain text of a Lexical JSON document (record descriptions are stored this way).
function lexicalText(rich: unknown): string {
  let root: any = rich;
  if (typeof rich === "string") {
    if (!rich.trim()) return "";
    try { root = JSON.parse(rich); } catch { return ""; }
  }
  const out: string[] = [];
  const walk = (n: any) => {
    if (!n || typeof n !== "object") return;
    // Spoiler text (Lexical capitalize bit, 1 << 10) stays out of crawler HTML.
    if (typeof n.text === "string") out.push(typeof n.format === "number" && n.format & 1024 ? "\u2591" : n.text);
    if (Array.isArray(n.children)) {
      n.children.forEach(walk);
      if (n.type === "paragraph" || n.type === "heading" || n.type === "listitem") out.push("\n");
    }
  };
  walk(root?.root ?? root);
  return out.join("").replace(/​/g, "").replace(/\n{3,}/g, "\n\n").trim();
}

function rowLabel(row: any): string {
  const v = row?.values ?? {};
  const ok = (x: unknown): x is string => typeof x === "string" && !!x.trim() && !/^\u2588+$/.test(x); // not a redacted bar
  for (const k of ["name", "title", "label"]) if (ok(v[k])) return v[k].trim();
  const first = Object.values(v).find((x) => ok(x) && x.length < 80);
  return (first as string | undefined)?.trim() || "Untitled";
}

// Best guess at the page language from its script, for <html lang>. Latin text could be
// any of many languages, so it gets no tag rather than a wrong one.
function guessLang(text: string): string {
  const t = text.slice(0, 4000);
  const n = (re: RegExp) => (t.match(re) ?? []).length;
  const kana = n(/[\u3040-\u30ff]/g), han = n(/[\u4e00-\u9fff]/g), hangul = n(/[\uac00-\ud7af]/g);
  const arabic = n(/[\u0600-\u06ff]/g), deva = n(/[\u0900-\u097f]/g), cyr = n(/[\u0400-\u04ff]/g), latin = n(/[A-Za-z]/g);
  const best = Math.max(kana + han, hangul, arabic, deva, cyr);
  if (best < 20 || best < latin) return "";
  if (kana > 10 && kana + han === best) return "ja";
  if (han === best || kana + han === best) return "zh";
  if (hangul === best) return "ko";
  if (arabic === best) return "ar";
  if (deva === best) return "hi";
  return "ru";
}

const paras = (text: string) =>
  text.split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("\n");

async function appShell(req: Request): Promise<Response> {
  const res = await fetch(new URL("/index.html", req.url));
  return new Response(res.body, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" } });
}

export default async function handler(req: Request): Promise<Response> {
  const ua = req.headers.get("user-agent") ?? "";
  if (!BOT_UA.test(ua)) return appShell(req);

  const url = new URL(req.url);
  const path = (url.searchParams.get("path") ?? "").replace(/^\/+/, "");
  const segs = path.split("/").filter(Boolean);
  const slug = segs[0] ?? "";
  const base = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!slug || !/^[A-Za-z0-9._~-]+$/.test(slug) || !base || !key) return appShell(req);

  let row: any = null;
  try {
    const r = await fetch(
      `${base}/rest/v1/public_wikis?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=slug,snapshot,settings&limit=1`,
      { headers: { apikey: key, authorization: `Bearer ${key}`, accept: "application/json" } },
    );
    if (r.ok) row = ((await r.json()) as any[])[0] ?? null;
  } catch { /* fall through */ }
  if (!row) return appShell(req);

  const snap = row.snapshot ?? {};
  const settings = row.settings ?? {};
  const wikiName = String(snap.name ?? slug);
  const siteTitle = String(settings.seoTitle ?? "").trim() || wikiName;
  const siteDesc = String(settings.seoDescription ?? "").trim();
  const allowIndexing = settings.allowIndexing !== false;
  const image = String(settings.seoImageUrl ?? "").trim() || DEFAULT_IMAGE;
  const wikiHome = `${APP}/${encodeURIComponent(slug)}`;

  const docs: any[] = Array.isArray(snap.documents) ? snap.documents : [];
  const cols: any[] = Array.isArray(snap.collections) ? snap.collections : [];

  let title = siteTitle;
  let desc = siteDesc;
  let body = "";
  const crumbs: [string, string][] = [[siteTitle, wikiHome]];
  const kind = segs[1];
  const id = segs[2] ?? "";

  if (kind === "page" && id) {
    const d = docs.find((x) => String(x.id) === id);
    if (d) {
      const text = unmask(String(d.content ?? "").replace(/\u200B/g, ""));
      title = `${d.title || "Untitled"} · ${siteTitle}`;
      crumbs.push([d.title || "Untitled", `${wikiHome}/page/${encodeURIComponent(d.id)}`]);
      desc = clip(text.replace(/\s+/g, " ").trim(), 200) || siteDesc;
      body = `<h1>${esc(d.title || "Untitled")}</h1>\n${paras(clip(text, MAX_TEXT))}`;
    }
  } else if (kind === "collection" && id) {
    const c = cols.find((x) => String(x.id) === id);
    if (c) {
      const rows: any[] = Array.isArray(c.rows) ? c.rows : [];
      const entity = url.searchParams.get("entity") ?? "";
      const sel = entity ? rows.find((r) => String(r.id) === entity) : null;
      if (sel) {
        const descText = unmask(lexicalText(sel.descriptionRich) || String(sel.values?.description ?? ""));
        const fields = (Array.isArray(c.schema) ? c.schema : [])
          .map((f: any): [string, any] => [String(f.name ?? f.id), (sel.spoilerFields ?? []).includes(f.id) ? "[spoiler]" : sel.values?.[f.id]])
          .filter(([, v]: [string, any]) => v !== undefined && v !== null && String(v).trim() !== "");
        title = `${rowLabel(sel)} · ${c.name} · ${siteTitle}`;
        crumbs.push([c.name, `${wikiHome}/collection/${encodeURIComponent(c.id)}`], [rowLabel(sel), `${wikiHome}/collection/${encodeURIComponent(c.id)}?entity=${encodeURIComponent(sel.id)}`]);
        desc = clip(descText.replace(/\s+/g, " ").trim(), 200) || siteDesc;
        body = `<h1>${esc(rowLabel(sel))}</h1>\n<p>${esc(c.name)}</p>\n${paras(clip(descText, MAX_TEXT))}` +
          (fields.length ? `\n<dl>${fields.map(([k, v]: [string, any]) => `<dt>${esc(k)}</dt><dd>${esc(unmask(String(v)))}</dd>`).join("")}</dl>` : "");
      } else {
        title = `${c.name} · ${siteTitle}`;
        crumbs.push([c.name, `${wikiHome}/collection/${encodeURIComponent(c.id)}`]);
        desc = siteDesc || `${rows.length} entries in ${c.name}.`;
        body = `<h1>${esc(c.name)}</h1>\n<ul>${rows.slice(0, 300).map((r) =>
          `<li><a href="${wikiHome}/collection/${encodeURIComponent(c.id)}?entity=${encodeURIComponent(r.id)}">${esc(rowLabel(r))}</a></li>`).join("")}</ul>`;
      }
    }
  } else if (kind === "map") {
    title = `${snap.worldMap?.name || "World map"} · ${siteTitle}`;
  }

  if (!body) {
    body = `<h1>${esc(siteTitle)}</h1>\n${siteDesc ? `<p>${esc(siteDesc)}</p>` : ""}` +
      (docs.length ? `\n<h2>Pages</h2><ul>${docs.map((d) => `<li><a href="${wikiHome}/page/${encodeURIComponent(d.id)}">${esc(d.title || "Untitled")}</a></li>`).join("")}</ul>` : "") +
      (cols.length ? `\n<h2>Database</h2><ul>${cols.map((c) => `<li><a href="${wikiHome}/collection/${encodeURIComponent(c.id)}">${esc(c.name)}</a></li>`).join("")}</ul>` : "");
  }
  // Every page links to every page and table, so crawlers can find the whole wiki.
  let nav = "";
  if (allowIndexing && (docs.length || cols.length)) {
    nav = `<nav><ul><li><a href="${esc(wikiHome)}">${esc(wikiName)}</a></li>` +
      docs.slice(0, 200).map((d) => `<li><a href="${wikiHome}/page/${encodeURIComponent(d.id)}">${esc(d.title || "Untitled")}</a></li>`).join("") +
      cols.slice(0, 100).map((c) => `<li><a href="${wikiHome}/collection/${encodeURIComponent(c.id)}">${esc(c.name)}</a></li>`).join("") +
      `</ul></nav>`;
  }
  const lang = guessLang(`${title} ${body.replace(/<[^>]+>/g, " ")}`);
  if (!allowIndexing) body = `<h1>${esc(title)}</h1>`; // the author opted out of indexing: preview only, no text

  const canonical = `${APP}/${path}${kind === "collection" && url.searchParams.get("entity") ? `?entity=${encodeURIComponent(url.searchParams.get("entity")!)}` : ""}`;
  const html = `<!doctype html>
<html${lang ? ` lang="${lang}"${lang === "ar" ? ' dir="rtl"' : ""}` : ""}><head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${allowIndexing ? "index,follow,max-image-preview:large" : "noindex,nofollow"}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(wikiName)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
${allowIndexing ? `<script type="application/ld+json">${JSON.stringify([
    { "@context": "https://schema.org", "@type": "WebSite", name: siteTitle, url: wikiHome },
    ...(crumbs.length > 1 ? [{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) }] : []),
  ]).replace(/</g, "\\u003c")}</script>` : ""}
</head><body>
<main>
${body}
</main>
${nav}
<footer><p><a href="${esc(wikiHome)}">${esc(wikiName)}</a> · made with <a href="https://rpgstorytoolkit.com/">RPG Story Toolkit</a></p></footer>
</body></html>`;
  return new Response(html, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=300", vary: "user-agent" },
  });
}
