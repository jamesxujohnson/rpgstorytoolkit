// <head> helpers for the app and the public wiki: title, description, robots,
// Open Graph / Twitter tags, canonical URL, favicon and JSON-LD structured data.

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel: string, href: string) {
  let el = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

export function applyNoIndex(title?: string) {
  if (title) document.title = title;
  upsertMeta("name", "robots", "noindex,nofollow");
}

export interface PageSeo {
  title: string;
  description: string;
  canonical: string;
  image?: string;
  siteName: string;
  indexable: boolean;
  type?: "website" | "article";
  jsonLd?: unknown[];
}

export function applyPageSeo(s: PageSeo) {
  document.title = s.title;
  upsertMeta("name", "description", s.description);
  upsertMeta("name", "robots", s.indexable ? "index,follow,max-image-preview:large" : "noindex,nofollow");
  upsertMeta("property", "og:title", s.title);
  upsertMeta("property", "og:description", s.description);
  upsertMeta("property", "og:type", s.type ?? "website");
  upsertMeta("property", "og:site_name", s.siteName);
  upsertMeta("property", "og:url", s.canonical);
  upsertMeta("property", "og:image", s.image ?? "");
  upsertMeta("name", "twitter:card", s.image ? "summary_large_image" : "summary");
  upsertMeta("name", "twitter:title", s.title);
  upsertMeta("name", "twitter:description", s.description);
  upsertLink("canonical", s.canonical);
  // The wiki's share image doubles as its favicon.
  if (s.image) upsertLink("icon", s.image);

  let ld = document.getElementById("pw-jsonld") as HTMLScriptElement | null;
  if (!s.indexable || !s.jsonLd?.length) {
    ld?.remove();
    return;
  }
  if (!ld) {
    ld = document.createElement("script");
    ld.type = "application/ld+json";
    ld.id = "pw-jsonld";
    document.head.appendChild(ld);
  }
  ld.textContent = JSON.stringify(s.jsonLd.length === 1 ? s.jsonLd[0] : s.jsonLd).replace(/</g, "\\u003c");
}
