// The public, read-only wiki at app.rpgstorytoolkit.com/<slug>.
//
// Renders the published snapshot (`public_wikis.snapshot`, built by wikiSnapshot.ts):
// a header with search, a folder-tree sidebar, document pages with a contents list,
// record pages with an infobox and backlinks, table pages as card grids, and the
// world map. Every page sets its own title, description, canonical URL and JSON-LD.
// Redacted text arrives already masked (the real words are never in the snapshot).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CoverImage } from "./CoverImage";
import { supabase } from "../supabaseClient";
import { useLang } from "../i18n";
import WorldMapWiki from "../WorldMapWiki";
import type { EntityLink } from "../types";
import { applyNoIndex, applyPageSeo } from "./seo";
import { bodyText, renderRich, type Heading } from "./richRender";
import { Spoiler } from "./Spoiler";
import { appearanceVars, normalizeAppearance } from "./appearance";
import "./wiki.css";

type Route =
  | { slug: string; kind: "home" }
  | { slug: string; kind: "page"; id: string }
  | { slug: string; kind: "collection"; id: string; entity: string }
  | { slug: string; kind: "map" };

const parseRoute = (pathname = window.location.pathname, search = window.location.search): Route => {
  const segs = (pathname || "/").split("/").filter(Boolean).map((s) => decodeURIComponent(s));
  const slug = segs[0] ?? "";
  const rest = segs.slice(1);
  if (rest[0] === "page" && rest[1]) return { slug, kind: "page", id: rest[1] };
  if (rest[0] === "collection" && rest[1]) {
    return { slug, kind: "collection", id: rest[1], entity: new URLSearchParams(search).get("entity") ?? "" };
  }
  if (rest[0] === "map") return { slug, kind: "map" };
  return { slug, kind: "home" };
};

const DEFAULT_COLOR = "#7c5cff";

const rowLabel = (row: any): string => {
  const v = row?.values ?? {};
  for (const k of ["name", "title", "label", "Name"]) if (typeof v[k] === "string" && v[k].trim() && !/^\u2588+$/.test(v[k])) return v[k].trim();
  return "";
};

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};

// Snippet of `text` around the first match of `q`.
const snippetAround = (text: string, q: string, n = 140) => {
  const t = text.replace(/\s+/g, " ").trim();
  const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return clip(t, n);
  const from = Math.max(0, i - 50);
  return (from > 0 ? "…" : "") + clip(t.slice(from), n);
};

// Wrap the first case-insensitive match of q in <mark>.
const markMatch = (text: string, q: string): React.ReactNode => {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
};

// A property value. A redacted one (only bars) shows as the redaction bar.
const fmtValue = (v: any, yes: string, no: string, redacted?: string): React.ReactNode => {
  if (redacted && typeof v === "string" && /^\u2588+$/.test(v)) {
    return <span className="pw-redacted" role="img" aria-label={redacted} title={redacted}>{v}</span>;
  }
  if (v === true || v === "true") return yes;
  if (v === false || v === "false") return no;
  return String(v);
};

// A record's property for display: wrapped in a spoiler when the author set it so.
const fmtCell = (row: { spoilerFields?: string[] } | null | undefined, fieldId: string, v: unknown, t: (k: string) => string): React.ReactNode => {
  const shown = fmtValue(v, t("pw.yes"), t("pw.no"), t("pw.redacted"));
  return row?.spoilerFields?.includes(fieldId) ? <Spoiler label={t("pw.spoiler")}>{shown}</Spoiler> : shown;
};

// ── Icons (stroke SVGs, same family as the app's UiIcon) ───────────────────────
type IconName = "search" | "menu" | "list" | "close" | "doc" | "table" | "map" | "folder" | "chevron" | "home" | "arrowLeft" | "arrowRight" | "link";
const ICON_PATHS: Record<IconName, React.ReactNode> = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></>,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  doc: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></>,
  table: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 10v10" /></>,
  map: <><path d="m9 4-6 2v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  home: <><path d="m3 11 9-7 9 7" /><path d="M5 10v10h14V10" /></>,
  arrowLeft: <path d="M19 12H5m6-6-6 6 6 6" />,
  arrowRight: <path d="M5 12h14m-6-6 6 6-6 6" />,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
};
const Icon: React.FC<{ name: IconName; size?: number; className?: string }> = ({ name, size = 16, className }) => (
  <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON_PATHS[name]}
  </svg>
);

// Signed (or public) URLs for record cover images, cached per path.
function useCoverUrls() {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const pending = useRef(new Set<string>());
  const ensure = useCallback((path: string) => {
    if (!path || pending.current.has(path)) return;
    pending.current.add(path);
    (async () => {
      let url: string | undefined;
      try {
        const { data, error } = await supabase.storage.from("assets").createSignedUrl(path, 60 * 60);
        if (!error) url = data?.signedUrl;
      } catch {
        /* fall back below */
      }
      if (!url) {
        try {
          url = (supabase.storage.from("assets").getPublicUrl(path) as any)?.data?.publicUrl;
        } catch {
          /* no image */
        }
      }
      if (url) setUrls((p) => ({ ...p, [path]: url! }));
    })();
  }, []);
  return { urls, ensure };
}

// One folder tree for the sidebar (documents or tables), in display order.
type TreeNode = { folders: Map<string, TreeNode>; items: any[] };
const buildTree = (items: any[]): TreeNode => {
  const root: TreeNode = { folders: new Map(), items: [] };
  for (const it of items) {
    let node = root;
    for (const seg of it.folderPath ?? []) {
      const k = String(seg);
      if (!node.folders.has(k)) node.folders.set(k, { folders: new Map(), items: [] });
      node = node.folders.get(k)!;
    }
    node.items.push(it);
  }
  return root;
};
const flattenTree = (n: TreeNode): any[] => [...[...n.folders.values()].flatMap(flattenTree), ...n.items];

// In-wiki link: a real <a href> (crawlable, opens in a new tab with a modifier),
// navigating in place on a plain click.
const NavCtx = React.createContext<(e: React.MouseEvent, href: string) => void>(() => {});
const A: React.FC<{ href: string; className?: string; children: React.ReactNode; title?: string; style?: React.CSSProperties; "aria-current"?: "page" }> = ({ href, children, ...rest }) => {
  const onNav = React.useContext(NavCtx);
  return (
    <a href={href} onClick={(e) => onNav(e, href)} {...rest}>
      {children}
    </a>
  );
};

// `preview` renders a wiki that isn't (or isn't yet) published, inside the app's
// publish dialog: no fetch, no URL changes, no SEO tags, its own scroll box.
type Props = { preview?: { row: Record<string, unknown> } };

const PublicWiki: React.FC<Props> = ({ preview: previewWiki }) => {
  const { t, lang } = useLang();
  const isPreview = !!previewWiki;
  const [route, setRoute] = useState<Route>(() => (previewWiki ? { slug: String(previewWiki.row?.slug ?? ""), kind: "home" } : parseRoute()));
  const [loading, setLoading] = useState(!previewWiki);
  const [err, setErr] = useState<string | null>(null);
  const [loadedRow, setRow] = useState<any>(null);
  const row = previewWiki ? previewWiki.row : loadedRow;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [isNarrow, setIsNarrow] = useState(() => window.matchMedia("(max-width: 860px)").matches);
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [tableFilter, setTableFilter] = useState("");
  const [preview, setPreview] = useState<{ key: string; rect: DOMRect; pinned: boolean } | null>(null);
  const [activeHeading, setActiveHeading] = useState("");
  const closeTimer = useRef<number | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const { urls: coverUrls, ensure: ensureCover } = useCoverUrls();

  // ── Page chrome: viewport tag, browser theme, back/forward ──────────────────
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 860px)");
    const onChange = () => {
      setIsNarrow(mq.matches);
      if (!mq.matches) setNavOpen(false);
    };
    mq.addEventListener("change", onChange);
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const onDark = () => setPrefersDark(dark.matches);
    dark.addEventListener("change", onDark);
    if (isPreview) {
      return () => {
        mq.removeEventListener("change", onChange);
        dark.removeEventListener("change", onDark);
      };
    }
    // The editor app has no viewport tag (desktop-only); the wiki needs one for phones.
    let meta = document.querySelector('meta[name="viewport"]') as HTMLMetaElement | null;
    const added = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "viewport";
      document.head.appendChild(meta);
    }
    meta.content = "width=device-width, initial-scale=1";
    const onPop = () => {
      setRoute(parseRoute());
      setNavOpen(false);
      setPreview(null);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      mq.removeEventListener("change", onChange);
      dark.removeEventListener("change", onDark);
      window.removeEventListener("popstate", onPop);
      if (added) meta?.remove();
    };
  }, [isPreview]);

  // ── Load the published wiki ────────────────────────────────────────────────
  useEffect(() => {
    if (isPreview) return;
    if (!route.slug) {
      setErr(t("wiki.notFound"));
      setLoading(false);
      applyNoIndex(t("wiki.unavailable"));
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase
        .from("public_wikis")
        .select("slug, snapshot, settings, updated_at")
        .eq("slug", route.slug)
        .eq("published", true)
        .single();
      if (cancelled) return;
      if (error || !data) {
        setRow(null);
        setErr(t("wiki.notFoundOrUnpublished"));
        applyNoIndex(t("wiki.unavailable"));
      } else {
        setRow(data);
        setErr(null);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.slug]);

  const goto = useCallback((path: string) => {
    if (isPreview) {
      const u = new URL(path, window.location.origin);
      setRoute(parseRoute(u.pathname, u.search));
    } else {
      window.history.pushState({}, "", path);
      setRoute(parseRoute());
    }
    setNavOpen(false);
    setSearchOpen(false);
    setPreview(null);
    setTableFilter("");
    const hash = path.split("#")[1];
    if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
    else if (isPreview) rootRef.current?.scrollTo(0, 0);
    else window.scrollTo(0, 0);
  }, [isPreview]);

  // ── Derived data ───────────────────────────────────────────────────────────
  const data = useMemo(() => {
    const snap = row?.snapshot ?? {};
    const settings = row?.settings ?? {};
    const docs: any[] = Array.isArray(snap.documents) ? snap.documents : [];
    const cols: any[] = Array.isArray(snap.collections) ? snap.collections : [];
    const docTree = buildTree(docs);
    const colTree = buildTree(cols);
    const docOrder = flattenTree(docTree);
    const homeId = typeof settings.homeDocumentId === "string" && docs.some((d) => d.id === settings.homeDocumentId) ? settings.homeDocumentId : docs[0]?.id ?? "";

    const entity = (cid: string, eid: string) => {
      const col = cols.find((c) => String(c.id) === cid);
      const r = col?.rows?.find((x: any) => String(x.id) === eid);
      if (col && r) return { col, row: r, published: true };
      const le = (snap.linkedEntities ?? {})[`${cid}:${eid}`];
      if (le) {
        return {
          col: { id: cid, name: le.collectionName, color: le.color, schema: le.schema },
          row: { id: eid, values: le.values, cover: le.cover, spoilerFields: le.spoilerFields },
          published: !!le.published,
        };
      }
      return null;
    };

    // Backlinks: record key -> pages and records that link to it.
    const back = new Map<string, { kind: "doc" | "record"; title: string; href: string; snippet: string; color?: string }[]>();
    const addBack = (l: EntityLink, item: { kind: "doc" | "record"; title: string; href: string; snippet: string; color?: string }, text: string) => {
      const k = `${l.collectionId}:${l.entityId}`;
      const list = back.get(k) ?? [];
      if (list.some((x) => x.href === item.href)) return;
      // A link inside a spoiler would give the spoiler away: no backlink for it.
      if (/^\u2591+$/.test(text.slice(l.start, l.end))) return;
      // The sentence around the link.
      const s = Math.max(text.lastIndexOf(".", l.start) + 1, text.lastIndexOf("\n", l.start) + 1, l.start - 90);
      const nl = text.indexOf("\n", l.end);
      const e = Math.min(nl < 0 ? text.length : nl, l.end + 110);
      const raw = text.slice(s, e).replace(/\u2588+/g, "\u2588\u2588\u2588").replace(/\u2591+/g, "\u2026").trim();
      const cut = e < text.length && e === l.end + 110;
      list.push({ ...item, snippet: (l.start - s >= 90 ? "\u2026" : "") + clip(raw, 170) + (cut ? "\u2026" : "") });
      back.set(k, list);
    };
    const slug = row?.slug ?? route.slug;
    for (const d of docs) {
      for (const l of d.entityLinks ?? []) addBack(l, { kind: "doc", title: d.title || t("common.untitled"), href: `/${slug}/page/${d.id}`, snippet: "" }, String(d.content ?? ""));
    }
    for (const c of cols) {
      for (const r of c.rows ?? []) {
        const text = String(r.values?.description ?? "");
        for (const l of r.descriptionLinks ?? []) {
          if (l.collectionId === c.id && l.entityId === r.id) continue;
          addBack(l, { kind: "record", title: rowLabel(r) || t("common.untitled"), href: `/${slug}/collection/${c.id}?entity=${encodeURIComponent(r.id)}`, snippet: "", color: c.color }, text);
        }
      }
    }
    const recordCount = cols.reduce((s, c) => s + (c.rows?.length ?? 0), 0);
    return { snap, settings, docs, cols, docTree, colTree, docOrder, homeId, entity, back, recordCount };
  }, [row, route.slug, t]);

  const { snap, settings, docs, cols } = data;
  const slug = row?.slug ?? route.slug;
  const wikiName = String(snap.name ?? slug);
  const siteTitle = String(settings.seoTitle ?? "").trim() || wikiName;
  const siteDesc = String(settings.seoDescription ?? "").trim();
  const shareImage = String(settings.seoImageUrl ?? "").trim();
  const indexable = settings.allowIndexing !== false;
  const look = normalizeAppearance(settings.appearance);
  const dark = look.mode === "dark" || (look.mode === "auto" && prefersDark);
  const drawerNav = isNarrow || look.layout !== "classic";
  const coverUrl = look.coverPath ? coverUrls[look.coverPath] ?? "" : "";
  const rootStyle = useMemo(() => appearanceVars(look, dark), [settings.appearance, dark]); // eslint-disable-line react-hooks/exhaustive-deps

  // The page behind the wiki follows its theme (overscroll, scrollbars).
  useEffect(() => {
    if (isPreview) return;
    const html = document.documentElement;
    html.setAttribute("data-theme", dark ? "dark" : "light");
    html.style.backgroundColor = String((rootStyle as Record<string, unknown>)["--bg"] ?? "");
    return () => {
      html.style.backgroundColor = "";
    };
  }, [dark, rootStyle, isPreview]);
  const base = `/${encodeURIComponent(slug)}`;
  const recordHref = (cid: string, eid: string) => `${base}/collection/${encodeURIComponent(cid)}?entity=${encodeURIComponent(eid)}`;

  // ── Search index ───────────────────────────────────────────────────────────
  const index = useMemo(() => {
    const out: { kind: "page" | "record" | "table"; title: string; sub: string; text: string; href: string; color?: string }[] = [];
    for (const d of docs) out.push({ kind: "page", title: d.title || t("common.untitled"), sub: (d.folderPath ?? []).join(" / "), text: bodyText(d), href: `${base}/page/${encodeURIComponent(d.id)}` });
    for (const c of cols) {
      out.push({ kind: "table", title: c.name, sub: "", text: "", href: `${base}/collection/${encodeURIComponent(c.id)}`, color: c.color });
      for (const r of c.rows ?? []) {
        const vals = Object.entries(r.values ?? {}).filter(([k]) => k !== "description" && k !== "name" && !(r.spoilerFields ?? []).includes(k)).map(([, v]) => String(v ?? "")).filter((v) => !/^\u2588+$/.test(v)).join(" · ");
        out.push({ kind: "record", title: rowLabel(r) || t("common.untitled"), sub: c.name, text: `${String(r.values?.description ?? "").replace(/█+/g, "").replace(/\u2591+/g, "\u2026")} ${vals}`, href: recordHref(c.id, r.id), color: c.color });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs, cols, base, t]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const scored: { item: (typeof index)[number]; score: number }[] = [];
    for (const item of index) {
      const title = item.title.toLowerCase();
      let score = 0;
      if (title === q) score = 100;
      else if (title.startsWith(q)) score = 80;
      else if (title.includes(q)) score = 60;
      else if (item.text.toLowerCase().includes(q)) score = 30;
      else if (item.sub.toLowerCase().includes(q)) score = 10;
      if (score) scored.push({ item, score: score + (item.kind === "page" ? 3 : item.kind === "table" ? 2 : 0) });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, 12).map((s) => s.item);
  }, [query, index]);

  useEffect(() => setActiveIdx(0), [query]);

  // Ctrl/Cmd+K or "/" opens search; Esc closes overlays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable='true']");
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearchOpen(true);
        requestAnimationFrame(() => searchRef.current?.focus());
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setPreview(null);
        setNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Close a pinned link preview when clicking elsewhere.
  useEffect(() => {
    if (!preview?.pinned) return;
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest?.(".pw-preview") || el.closest?.(".pw-elink")) return;
      setPreview(null);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [preview?.pinned]);

  // Plain left clicks on wiki links navigate in place (the hrefs stay real for crawlers).
  const onNav = (e: React.MouseEvent, href: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goto(href);
  };

  // ── Record links inside documents ─────────────────────────────────────────
  const hoverCapable = typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
  const renderLink = (l: EntityLink, text: string, key: string) => {
    const ent = data.entity(String(l.collectionId), String(l.entityId));
    if (!ent || !ent.published) return <React.Fragment key={key}>{text}</React.Fragment>;
    const href = recordHref(ent.col.id, ent.row.id);
    const pkey = `${ent.col.id}:${ent.row.id}`;
    const color = ent.col.color || DEFAULT_COLOR;
    return (
      <a
        key={key}
        href={href}
        className="pw-elink"
        style={{ "--pw-link": color } as React.CSSProperties}
        onMouseEnter={(e) => {
          if (!hoverCapable) return;
          if (closeTimer.current) window.clearTimeout(closeTimer.current);
          const rect = e.currentTarget.getBoundingClientRect();
          if (ent.row.cover?.path) ensureCover(ent.row.cover.path);
          setPreview((p) => (p?.pinned ? p : { key: pkey, rect, pinned: false }));
        }}
        onMouseLeave={() => {
          if (!hoverCapable) return;
          closeTimer.current = window.setTimeout(() => setPreview((p) => (p?.pinned ? p : null)), 160);
        }}
        onClick={(e) => {
          // Touch: the first tap shows the preview, its button opens the record.
          if (!hoverCapable && preview?.key !== pkey) {
            e.preventDefault();
            if (ent.row.cover?.path) ensureCover(ent.row.cover.path);
            setPreview({ key: pkey, rect: e.currentTarget.getBoundingClientRect(), pinned: true });
            return;
          }
          onNav(e, href);
        }}
      >
        {text}
      </a>
    );
  };

  const rich = (body: any, opts?: { dropLeadingH1?: boolean; idPrefix?: string }) =>
    renderRich(body, { renderLink, redactedLabel: t("pw.redacted"), spoilerLabel: t("pw.spoiler"), ...opts });

  // ── Current page ───────────────────────────────────────────────────────────
  const activeDoc =
    route.kind === "page" ? docs.find((d) => String(d.id) === route.id) ?? null : route.kind === "home" ? docs.find((d) => d.id === data.homeId) ?? null : null;
  const activeCol = route.kind === "collection" ? cols.find((c) => String(c.id) === route.id) ?? null : null;
  const activeRow = route.kind === "collection" && activeCol && route.entity ? activeCol.rows?.find((r: any) => String(r.id) === route.entity) ?? null : null;

  const docRender = useMemo(
    () => (activeDoc ? rich(activeDoc, { dropLeadingH1: true, idPrefix: "" }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeDoc, data, preview?.key, hoverCapable]
  );
  const headings: Heading[] = docRender?.headings ?? [];

  // Contents scroll-spy.
  useEffect(() => {
    if (headings.length < 2) return;
    const els = headings.map((h) => document.getElementById(h.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActiveHeading(vis[0].target.id);
      },
      { rootMargin: "-70px 0px -65% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [headings.map((h) => h.id).join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  // Covers for the visible table grid / record / infobox, the wiki's cover image and
  // (magazine home) the table tiles.
  useEffect(() => {
    if (look.coverPath) ensureCover(look.coverPath);
    if (look.layout === "magazine" && route.kind === "home") {
      for (const c of cols) {
        const r = (c.rows ?? []).find((x: { cover?: { path?: string } }) => x.cover?.path);
        if (r) ensureCover(r.cover.path);
      }
    }
    if (activeRow?.cover?.path) ensureCover(activeRow.cover.path);
    if (activeCol && !activeRow) for (const r of (activeCol.rows ?? []).slice(0, 120)) if (r.cover?.path) ensureCover(r.cover.path);
  }, [activeCol, activeRow, ensureCover, look.coverPath, look.layout, route.kind, cols]);

  // ── SEO for the current page ───────────────────────────────────────────────
  useEffect(() => {
    if (!row || isPreview) return;
    const origin = window.location.origin;
    const home = `${origin}${base}`;
    const crumbs: { name: string; url: string }[] = [{ name: siteTitle, url: home }];
    let title = siteTitle;
    let desc = siteDesc;
    let canonical = home;
    let type: "website" | "article" = "website";
    const ld: any[] = [];
    const site = { "@type": "WebSite", name: siteTitle, url: home };
    if (route.kind === "page" && activeDoc) {
      canonical = `${home}/page/${encodeURIComponent(activeDoc.id)}`;
      const name = activeDoc.title || t("common.untitled");
      title = `${name} · ${siteTitle}`;
      desc = clip(bodyText(activeDoc), 160) || siteDesc;
      type = "article";
      crumbs.push({ name, url: canonical });
      ld.push({ "@context": "https://schema.org", "@type": "Article", headline: name, description: desc, url: canonical, isPartOf: site, ...(row.updated_at ? { dateModified: row.updated_at } : {}), ...(shareImage ? { image: shareImage } : {}) });
    } else if (route.kind === "collection" && activeCol) {
      const colUrl = `${home}/collection/${encodeURIComponent(activeCol.id)}`;
      crumbs.push({ name: activeCol.name, url: colUrl });
      if (activeRow) {
        const name = rowLabel(activeRow) || t("common.untitled");
        canonical = `${colUrl}?entity=${encodeURIComponent(activeRow.id)}`;
        title = `${name} · ${activeCol.name} · ${siteTitle}`;
        desc = clip(String(activeRow.values?.description ?? "").replace(/█+/g, "").replace(/\u2591+/g, "\u2026"), 160) || siteDesc;
        type = "article";
        crumbs.push({ name, url: canonical });
        ld.push({ "@context": "https://schema.org", "@type": "WebPage", name, description: desc, url: canonical, isPartOf: site, about: { "@type": "Thing", name, description: desc } });
      } else {
        canonical = colUrl;
        title = `${activeCol.name} · ${siteTitle}`;
        desc = siteDesc || clip((activeCol.rows ?? []).map(rowLabel).filter(Boolean).join(", "), 160);
        ld.push({ "@context": "https://schema.org", "@type": "CollectionPage", name: activeCol.name, url: canonical, isPartOf: site, mainEntity: { "@type": "ItemList", numberOfItems: activeCol.rows?.length ?? 0, itemListElement: (activeCol.rows ?? []).slice(0, 100).map((r: any, i: number) => ({ "@type": "ListItem", position: i + 1, name: rowLabel(r), url: `${colUrl}?entity=${encodeURIComponent(r.id)}` })) } });
      }
    } else if (route.kind === "map") {
      canonical = `${home}/map`;
      const name = snap.worldMap?.name || t("term.worldMap");
      title = `${name} · ${siteTitle}`;
      crumbs.push({ name, url: canonical });
    } else {
      desc = siteDesc || clip(bodyText(activeDoc), 160);
      ld.push({ "@context": "https://schema.org", ...site, description: desc });
    }
    if (crumbs.length > 1) {
      ld.push({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.url })) });
    }
    applyPageSeo({ title, description: desc, canonical, image: shareImage || undefined, siteName: wikiName, indexable, type, jsonLd: ld });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, route, activeDoc, activeCol, activeRow]);

  // ── States ─────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="pw pw-center">
        <div className="pw-spinner" aria-label={t("wiki.loading")} />
      </div>
    );
  }
  if (err || !row) {
    return (
      <div className="pw pw-center">
        <div className="pw-empty-state">
          <h1>{t("wiki.unavailable")}</h1>
          <p>{err ?? t("wiki.notFound")}</p>
          <a className="pw-btn" href="https://rpgstorytoolkit.com/">RPG Story Toolkit</a>
        </div>
      </div>
    );
  }

  // ── Sidebar ────────────────────────────────────────────────────────────────
  const renderTree = (node: TreeNode, kind: "doc" | "col", depth: number, key: string): React.ReactNode => (
    <>
      {[...node.folders.entries()].map(([name, child]) => {
        const fk = `${key}/${name}`;
        const isClosed = collapsed[fk] ?? false;
        return (
          <div key={fk} role="group">
            <button
              type="button"
              className="pw-nav-folder"
              style={{ paddingInlineStart: 8 + depth * 14 }}
              aria-expanded={!isClosed}
              onClick={() => setCollapsed((p) => ({ ...p, [fk]: !isClosed }))}
            >
              <Icon name="chevron" size={12} className={"pw-chev flip-rtl" + (isClosed ? "" : " is-open")} />
              <Icon name="folder" size={14} />
              <span>{name}</span>
            </button>
            {!isClosed && renderTree(child, kind, depth + 1, fk)}
          </div>
        );
      })}
      {node.items.map((it) => {
        if (kind === "doc") {
          const href = `${base}/page/${encodeURIComponent(it.id)}`;
          const cur = route.kind === "page" && activeDoc?.id === it.id;
          return (
            <A key={it.id} href={href} className={"pw-nav-item" + (cur ? " is-active" : "")} aria-current={cur ? "page" : undefined}>
              <span style={{ paddingInlineStart: depth * 14 }} className="pw-nav-pad" />
              <Icon name="doc" size={14} />
              <span className="pw-nav-label">{it.title || t("common.untitled")}</span>
            </A>
          );
        }
        const href = `${base}/collection/${encodeURIComponent(it.id)}`;
        const cur = activeCol?.id === it.id;
        return (
          <div key={it.id}>
            <A href={href} className={"pw-nav-item" + (cur && !activeRow ? " is-active" : "")} aria-current={cur && !activeRow ? "page" : undefined}>
              <span style={{ paddingInlineStart: depth * 14 }} className="pw-nav-pad" />
              <span className="pw-dot" style={{ background: it.color || DEFAULT_COLOR }} />
              <span className="pw-nav-label">{it.name}</span>
              <span className="pw-nav-count">{it.rows?.length ?? 0}</span>
            </A>
            {cur && (it.rows?.length ?? 0) > 0 && (
              <div className="pw-nav-sub">
                {(it.rows as any[]).slice(0, 300).map((r) => {
                  const sel = activeRow?.id === r.id;
                  return (
                    <A key={r.id} href={recordHref(it.id, r.id)} className={"pw-nav-item pw-nav-rec" + (sel ? " is-active" : "")} aria-current={sel ? "page" : undefined}>
                      <span style={{ paddingInlineStart: depth * 14 + 22 }} className="pw-nav-pad" />
                      <span className="pw-nav-label">{rowLabel(r) || t("common.untitled")}</span>
                    </A>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </>
  );

  const nav = (
    <nav id="pw-nav" className={"pw-nav" + (drawerNav ? " is-drawer" : "")} aria-label={t("wiki.pages")} hidden={drawerNav && !navOpen}>
      <A href={base} className={"pw-nav-item pw-nav-home" + (route.kind === "home" ? " is-active" : "")} aria-current={route.kind === "home" ? "page" : undefined}>
        <Icon name="home" size={14} />
        <span className="pw-nav-label">{t("wiki.home")}</span>
      </A>
      {docs.length > 0 && (
        <div className="pw-nav-section">
          <div className="pw-nav-heading">{t("nav.documents")}</div>
          {renderTree(data.docTree, "doc", 0, "d")}
        </div>
      )}
      {cols.length > 0 && (
        <div className="pw-nav-section">
          <div className="pw-nav-heading">{t("nav.database")}</div>
          {renderTree(data.colTree, "col", 0, "c")}
        </div>
      )}
      {snap.worldMap?.imagePath && (
        <div className="pw-nav-section">
          <div className="pw-nav-heading">{t("term.worldMap")}</div>
          <A href={`${base}/map`} className={"pw-nav-item" + (route.kind === "map" ? " is-active" : "")} aria-current={route.kind === "map" ? "page" : undefined}>
            <Icon name="map" size={14} />
            <span className="pw-nav-label">{snap.worldMap.name || t("term.worldMap")}</span>
          </A>
        </div>
      )}
    </nav>
  );

  // ── Breadcrumbs ────────────────────────────────────────────────────────────
  const crumbs: { label: string; href?: string }[] = [{ label: wikiName, href: base }];
  if (route.kind === "page" && activeDoc) {
    for (const f of activeDoc.folderPath ?? []) crumbs.push({ label: String(f) });
    crumbs.push({ label: activeDoc.title || t("common.untitled") });
  } else if (activeCol) {
    for (const f of activeCol.folderPath ?? []) crumbs.push({ label: String(f) });
    crumbs.push({ label: activeCol.name, href: activeRow ? `${base}/collection/${encodeURIComponent(activeCol.id)}` : undefined });
    if (activeRow) crumbs.push({ label: rowLabel(activeRow) || t("common.untitled") });
  } else if (route.kind === "map") crumbs.push({ label: snap.worldMap?.name || t("term.worldMap") });
  const breadcrumbs =
    route.kind === "home" ? null : (
      <nav className="pw-crumbs" aria-label={t("pw.breadcrumbs")}>
        <ol>
          {crumbs.map((c, i) => (
            <li key={i}>
              {c.href ? <A href={c.href}>{c.label}</A> : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
            </li>
          ))}
        </ol>
      </nav>
    );

  // ── Pieces ─────────────────────────────────────────────────────────────────
  const backlinks = (cid: string, eid: string) => {
    const list = data.back.get(`${cid}:${eid}`) ?? [];
    if (!list.length) return null;
    return (
      <section className="pw-section" aria-labelledby="pw-mentioned">
        <h2 id="pw-mentioned" className="pw-section-title">
          {t("pw.mentionedIn")} <span className="pw-count">{list.length}</span>
        </h2>
        <ul className="pw-backlinks">
          {list.map((b) => (
            <li key={b.href}>
              <A href={b.href} className="pw-backlink">
                <span className="pw-backlink-title">
                  {b.kind === "doc" ? <Icon name="doc" size={14} /> : <span className="pw-dot" style={{ background: b.color || DEFAULT_COLOR }} />}
                  {b.title}
                </span>
                {b.snippet && <span className="pw-backlink-snippet" dir="auto">{b.snippet}</span>}
              </A>
            </li>
          ))}
        </ul>
      </section>
    );
  };

  const recordCard = (c: any, r: any) => {
    const cover = r.cover?.path ? coverUrls[r.cover.path] : "";
    const label = rowLabel(r) || t("common.untitled");
    const desc = String(r.values?.description ?? "").replace(/█+/g, "███").replace(/\u2591+/g, "\u2026");
    const firstField = (c.schema ?? []).find((f: any) => f.id !== "name" && r.values?.[f.id] != null && String(r.values[f.id]).trim() !== "");
    return (
      <A key={r.id} href={recordHref(c.id, r.id)} className="pw-card">
        <span className="pw-card-media" style={{ "--pw-c": c.color || DEFAULT_COLOR } as React.CSSProperties}>
          {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="pw-card-initial">{label.slice(0, 1).toUpperCase()}</span>}
        </span>
        <span className="pw-card-body">
          <span className="pw-card-title" dir="auto">{label}</span>
          {desc ? (
            <span className="pw-card-text" dir="auto">{clip(desc, 120)}</span>
          ) : firstField ? (
            <span className="pw-card-text" dir="auto">
              {firstField.label}: {fmtCell(r, firstField.id, r.values[firstField.id], t)}
            </span>
          ) : null}
        </span>
      </A>
    );
  };

  const prevNext = (docId: string) => {
    const order = data.docOrder;
    const i = order.findIndex((d) => d.id === docId);
    if (i < 0 || order.length < 2) return null;
    const prev = order[i - 1];
    const next = order[i + 1];
    return (
      <nav className="pw-prevnext" aria-label={t("pw.morePages")}>
        {prev ? (
          <A href={`${base}/page/${encodeURIComponent(prev.id)}`} className="pw-pn">
            <span className="pw-pn-dir"><Icon name="arrowLeft" size={14} className="flip-rtl" /> {t("pw.prev")}</span>
            <span className="pw-pn-title">{prev.title || t("common.untitled")}</span>
          </A>
        ) : <span />}
        {next ? (
          <A href={`${base}/page/${encodeURIComponent(next.id)}`} className="pw-pn pw-pn-next">
            <span className="pw-pn-dir">{t("pw.next")} <Icon name="arrowRight" size={14} className="flip-rtl" /></span>
            <span className="pw-pn-title">{next.title || t("common.untitled")}</span>
          </A>
        ) : <span />}
      </nav>
    );
  };

  const linkedRecords = (doc: any) => {
    const seen = new Set<string>();
    const items: { col: any; row: any }[] = [];
    const text = String(doc.content ?? "");
    for (const l of doc.entityLinks ?? []) {
      // Links inside a spoiler would give it away.
      if (/^\u2591+$/.test(text.slice(l.start, l.end))) continue;
      const k = `${l.collectionId}:${l.entityId}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const ent = data.entity(String(l.collectionId), String(l.entityId));
      if (ent?.published) items.push({ col: ent.col, row: ent.row });
    }
    if (!items.length) return null;
    return (
      <section className="pw-section" aria-labelledby="pw-inpage">
        <h2 id="pw-inpage" className="pw-section-title">
          {t("pw.inThisPage")} <span className="pw-count">{items.length}</span>
        </h2>
        <div className="pw-chips">
          {items.map(({ col, row: r }) => (
            <A key={`${col.id}:${r.id}`} href={recordHref(col.id, r.id)} className="pw-chip">
              <span className="pw-dot" style={{ background: col.color || DEFAULT_COLOR }} />
              <span dir="auto">{rowLabel(r) || t("common.untitled")}</span>
              <span className="pw-chip-sub">{col.name}</span>
            </A>
          ))}
        </div>
      </section>
    );
  };

  const readMinutes = (doc: any) => Math.max(1, Math.round(bodyText(doc).split(/\s+/).filter(Boolean).length / 220));

  // ── Main content by route ──────────────────────────────────────────────────
  let main: React.ReactNode = null;
  let toc: React.ReactNode = null;
  let inlineToc: React.ReactNode = null;

  if (route.kind === "map" && snap.worldMap) {
    main = (
      <div className="pw-map">
        <WorldMapWiki worldMap={snap.worldMap} docs={docs} cols={cols} slug={slug} goto={goto} />
      </div>
    );
  } else if (route.kind === "collection" && activeCol && activeRow) {
    const label = rowLabel(activeRow) || t("common.untitled");
    const cover = activeRow.cover?.path ? coverUrls[activeRow.cover.path] : "";
    const color = activeCol.color || DEFAULT_COLOR;
    const fields = (activeCol.schema ?? [])
      .filter((f: any) => f.id !== "name" && f.id !== "id" && f.id !== "description")
      .map((f: any) => ({ id: String(f.id), label: String(f.label ?? f.id), value: activeRow.values?.[f.id] }))
      .filter((f: any) => f.value != null && String(f.value).trim() !== "");
    const hasDesc = activeCol.descriptionEnabled !== false && (String(activeRow.descriptionRich ?? "").trim() || String(activeRow.values?.description ?? "").trim());
    const desc = hasDesc
      ? rich({ richContent: activeRow.descriptionRich ?? "", content: String(activeRow.values?.description ?? ""), entityLinks: activeRow.descriptionLinks ?? [] }, { idPrefix: "d-" })
      : null;
    const siblings = (activeCol.rows ?? []).filter((r: any) => r.id !== activeRow.id);
    main = (
      <article className="pw-article pw-record">
        <header className="pw-head">
          <A href={`${base}/collection/${encodeURIComponent(activeCol.id)}`} className="pw-kicker" title={activeCol.name}>
            <span className="pw-dot" style={{ background: color }} />
            {activeCol.name}
          </A>
          <h1 dir="auto">{label}</h1>
        </header>
        <div className="pw-record-grid">
          <aside className="pw-infobox" aria-label={label} style={{ "--pw-c": color } as React.CSSProperties}>
            <div className="pw-infobox-title" dir="auto">{label}</div>
            {cover ? <img className="pw-infobox-img" src={cover} alt={label} /> : null}
            {fields.length > 0 && (
              <dl>
                {fields.map((f: any) => (
                  <div key={f.label} className="pw-infobox-row">
                    <dt>{f.label}</dt>
                    <dd dir="auto">{fmtCell(activeRow, f.id, f.value, t)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {!cover && fields.length === 0 && <div className="pw-infobox-none">{activeCol.name}</div>}
          </aside>
          <div className="pw-prose">{desc?.nodes}</div>
        </div>
        {backlinks(activeCol.id, activeRow.id)}
        {siblings.length > 0 && (
          <section className="pw-section">
            <h2 className="pw-section-title">{t("pw.moreIn").replace("{table}", activeCol.name)}</h2>
            <div className="pw-chips">
              {siblings.slice(0, 24).map((r: any) => (
                <A key={r.id} href={recordHref(activeCol.id, r.id)} className="pw-chip">
                  <span className="pw-dot" style={{ background: color }} />
                  <span dir="auto">{rowLabel(r) || t("common.untitled")}</span>
                </A>
              ))}
            </div>
          </section>
        )}
      </article>
    );
  } else if (route.kind === "collection" && activeCol) {
    const q = tableFilter.trim().toLowerCase();
    const rows: any[] = (activeCol.rows ?? []).filter((r: any) => !q || JSON.stringify(r.values ?? {}).toLowerCase().includes(q));
    const n = activeCol.rows?.length ?? 0;
    main = (
      <article className="pw-article pw-wide">
        <header className="pw-head">
          <div className="pw-kicker">
            <Icon name="table" size={14} /> {t("nav.database")}
          </div>
          <h1 dir="auto">{activeCol.name}</h1>
          <p className="pw-meta">{n === 1 ? t("pw.record1") : t("pw.records").replace("{n}", String(n))}</p>
        </header>
        {n > 6 && (
          <label className="pw-filter">
            <Icon name="search" size={14} />
            <input value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} placeholder={t("pw.filter").replace("{table}", activeCol.name)} aria-label={t("pw.filter").replace("{table}", activeCol.name)} />
          </label>
        )}
        {rows.length ? <div className={`pw-grid is-${look.records}`}>{rows.map((r) => recordCard(activeCol, r))}</div> : <p className="pw-muted">{n ? t("pw.noMatches") : t("wiki.noRecords")}</p>}
      </article>
    );
  } else if (route.kind === "collection") {
    main = (
      <div className="pw-empty-state">
        <h1>{t("wiki.unavailable")}</h1>
        <p>{t("wiki.notFound")}</p>
      </div>
    );
  } else {
    const isHome = route.kind === "home";
    const title = docRender?.leadingH1 || activeDoc?.title || wikiName;
    if (headings.length >= 2 && !isHome && look.layout === "book") {
      inlineToc = (
        <details className="pw-toc-inline" open={!isNarrow}>
          <summary><Icon name="list" size={15} /> {t("pw.contents")}</summary>
          <ol>
            {headings.map((h) => (
              <li key={h.id} className={`pw-toc-l${h.level}`}>
                <a href={`#${h.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: "smooth" }); if (!isPreview) history.replaceState(null, "", `#${h.id}`); }}>
                  {h.text}
                </a>
              </li>
            ))}
          </ol>
        </details>
      );
    } else if (headings.length >= 2 && !isHome) {
      toc = (
        <aside className="pw-toc" aria-label={t("pw.contents")}>
          <div className="pw-toc-title">{t("pw.contents")}</div>
          <ol>
            {headings.map((h) => (
              <li key={h.id} className={`pw-toc-l${h.level}` + (activeHeading === h.id ? " is-active" : "")}>
                <a href={`#${h.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(h.id)?.scrollIntoView({ behavior: "smooth" }); if (!isPreview) history.replaceState(null, "", `#${h.id}`); }}>
                  {h.text}
                </a>
              </li>
            ))}
          </ol>
        </aside>
      );
    }
    main = (
      <article className="pw-article">
        {isHome ? (
          <header className={"pw-hero" + (look.coverPath ? " has-cover" : "") + (look.coverPath && look.coverFit === "fit" ? " cover-fit" : "")}>
            {look.coverPath && (
              <div className="pw-hero-cover">
                {coverUrl && <CoverImage url={coverUrl} fit={look.coverFit} focus={look.coverFocus} crop={look.coverCrop} />}
              </div>
            )}
            <div className="pw-hero-text">
              <h1 dir="auto">{wikiName}</h1>
              {siteDesc && <p className="pw-lede" dir="auto">{siteDesc}</p>}
              <p className="pw-meta">
                {[docs.length ? (docs.length === 1 ? t("pw.onePage") : t("pw.pagesCount").replace("{n}", String(docs.length))) : "", data.recordCount ? (data.recordCount === 1 ? t("pw.record1") : t("pw.records").replace("{n}", String(data.recordCount))) : ""].filter(Boolean).join(" · ")}
              </p>
            </div>
          </header>
        ) : (
          <header className="pw-head">
            <h1 dir="auto">{title}</h1>
            {activeDoc && <p className="pw-meta">{t("pw.readTime").replace("{n}", String(readMinutes(activeDoc)))}</p>}
          </header>
        )}
        {inlineToc}
        {isHome && (cols.length > 0 || snap.worldMap?.imagePath) && (
          <section className="pw-section pw-section-first" aria-labelledby="pw-explore">
            <h2 id="pw-explore" className="pw-section-title">{t("pw.explore")}</h2>
            <div className="pw-explore">
              {cols.map((c) => {
                const tilePath = look.layout === "magazine" ? (c.rows ?? []).find((x: { cover?: { path?: string } }) => x.cover?.path)?.cover?.path : undefined;
                const tileImg = tilePath ? coverUrls[tilePath] : "";
                return (
                <A key={c.id} href={`${base}/collection/${encodeURIComponent(c.id)}`} className={"pw-tile" + (tileImg ? " has-img" : "")} title={c.name} style={{ "--pw-c": c.color || DEFAULT_COLOR } as React.CSSProperties}>
                  {tileImg && <img className="pw-tile-img" src={tileImg} alt="" loading="lazy" />}
                  <span className="pw-tile-bar" style={{ background: c.color || DEFAULT_COLOR }} />
                  <span className="pw-tile-title"><Icon name="table" size={15} /> {c.name}</span>
                  <span className="pw-tile-meta">{(c.rows?.length ?? 0) === 1 ? t("pw.record1") : t("pw.records").replace("{n}", String(c.rows?.length ?? 0))}</span>
                  <span className="pw-tile-text" dir="auto">{(c.rows ?? []).slice(0, 4).map(rowLabel).filter(Boolean).join(", ")}</span>
                </A>
                );
              })}
              {snap.worldMap?.imagePath && (
                <A href={`${base}/map`} className="pw-tile">
                  <span className="pw-tile-bar" />
                  <span className="pw-tile-title"><Icon name="map" size={15} /> {snap.worldMap.name || t("term.worldMap")}</span>
                  <span className="pw-tile-meta">{t("term.worldMap")}</span>
                </A>
              )}
            </div>
          </section>
        )}
        {activeDoc ? (
          <div className="pw-prose">
            {isHome && docRender?.leadingH1 && <h2 dir="auto">{docRender.leadingH1}</h2>}
            {docRender?.nodes}
          </div>
        ) : route.kind === "page" ? (
          <p className="pw-muted">{t("wiki.notFound")}</p>
        ) : null}
        {isHome && docs.length > 1 && (
          <section className="pw-section" aria-labelledby="pw-allpages">
            <h2 id="pw-allpages" className="pw-section-title">{t("nav.documents")}</h2>
              <ul className={"pw-pagelist" + (look.layout === "magazine" ? " is-cards" : "")}>
                {data.docOrder.filter((d) => d.id !== data.homeId).slice(0, 30).map((d) => (
                  <li key={d.id}>
                    <A href={`${base}/page/${encodeURIComponent(d.id)}`}>
                      <Icon name="doc" size={14} />
                      <span className="pw-pagelist-title" dir="auto">{d.title || t("common.untitled")}</span>
                      <span className="pw-pagelist-text" dir="auto">{clip(bodyText(d), 110)}</span>
                    </A>
                  </li>
                ))}
              </ul>
          </section>
        )}
        {!isHome && activeDoc && linkedRecords(activeDoc)}
        {!isHome && activeDoc && prevNext(activeDoc.id)}
      </article>
    );
  }

  // ── Link preview card ──────────────────────────────────────────────────────
  let previewCard: React.ReactNode = null;
  if (preview) {
    const [cid, eid] = preview.key.split(":");
    const ent = data.entity(cid, eid);
    if (ent) {
      const pad = 12;
      const width = Math.min(340, window.innerWidth - pad * 2);
      const rtl = document.documentElement.dir === "rtl";
      const left = Math.min(window.innerWidth - width - pad, Math.max(pad, rtl ? preview.rect.right - width : preview.rect.left));
      const below = preview.rect.bottom + 8;
      const top = below + 260 > window.innerHeight && preview.rect.top > 280 ? undefined : below;
      const bottom = top === undefined ? window.innerHeight - preview.rect.top + 8 : undefined;
      const label = rowLabel(ent.row) || t("common.untitled");
      const cover = ent.row.cover?.path ? coverUrls[ent.row.cover.path] : "";
      const desc = String(ent.row.values?.description ?? "").replace(/█+/g, "███").replace(/\u2591+/g, "\u2026");
      const props = (ent.col.schema ?? [])
        .filter((f: any) => !["id", "name", "description"].includes(f.id))
        .map((f: any) => [String(f.label ?? f.id), ent.row.values?.[f.id], String(f.id)] as const)
        .filter(([, v]: readonly [string, any, string]) => v != null && String(v).trim() !== "")
        .slice(0, 4);
      previewCard = (
        <div
          className="pw-preview"
          role="dialog"
          aria-label={label}
          style={{ left, top, bottom, width, "--pw-c": ent.col.color || DEFAULT_COLOR } as React.CSSProperties}
          onMouseEnter={() => closeTimer.current && window.clearTimeout(closeTimer.current)}
          onMouseLeave={() => !preview.pinned && setPreview(null)}
        >
          {cover && <img src={cover} alt="" className="pw-preview-img" />}
          <div className="pw-preview-body">
            <div className="pw-preview-kicker"><span className="pw-dot" style={{ background: ent.col.color || DEFAULT_COLOR }} /> {ent.col.name}</div>
            <div className="pw-preview-title" dir="auto">{label}</div>
            {desc && <p dir="auto">{clip(desc, 180)}</p>}
            {props.length > 0 && (
              <dl>
                {props.map(([k, v, fid]: readonly [string, any, string]) => (
                  <div key={k}><dt>{k}</dt><dd dir="auto">{fmtCell(ent.row, fid, v, t)}</dd></div>
                ))}
              </dl>
            )}
            {preview.pinned && (
              <div className="pw-preview-actions">
                <A href={recordHref(ent.col.id, ent.row.id)} className="pw-btn">{t("wiki.viewRecord")}</A>
                <button type="button" className="pw-btn pw-btn-ghost" onClick={() => setPreview(null)}>{t("common.close")}</button>
              </div>
            )}
          </div>
        </div>
      );
    }
  }

  // ── Search ─────────────────────────────────────────────────────────────────
  const kindLabel = { page: t("pw.kindPage"), record: t("pw.kindRecord"), table: t("pw.kindTable") };
  const searchBox = (
    <div className={"pw-search" + (searchOpen ? " is-open" : "")} role="search">
      <label className="pw-search-field">
        <Icon name="search" size={16} />
        <input
          ref={searchRef}
          type="search"
          value={query}
          placeholder={t("pw.search")}
          aria-label={t("pw.search")}
          aria-expanded={searchOpen && !!query}
          aria-controls="pw-results"
          aria-activedescendant={results[activeIdx] ? `pw-r-${activeIdx}` : undefined}
          role="combobox"
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setSearchOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActiveIdx((i) => Math.min(results.length - 1, i + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActiveIdx((i) => Math.max(0, i - 1)); }
            else if (e.key === "Enter" && results[activeIdx]) { e.preventDefault(); goto(results[activeIdx].href); setQuery(""); searchRef.current?.blur(); }
          }}
          onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
        />
        {!isNarrow && !query && <kbd className="pw-kbd">{/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</kbd>}
      </label>
      {searchOpen && query.trim() && (
        <div className="pw-results" id="pw-results" role="listbox">
          {results.length === 0 ? (
            <div className="pw-results-empty">{t("pw.noResults").replace("{q}", query.trim())}</div>
          ) : (
            results.map((r, i) => (
              <a
                key={r.href}
                id={`pw-r-${i}`}
                role="option"
                aria-selected={i === activeIdx}
                href={r.href}
                className={"pw-result" + (i === activeIdx ? " is-active" : "")}
                onMouseEnter={() => setActiveIdx(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => { onNav(e, r.href); setQuery(""); }}
              >
                <span className="pw-result-icon">
                  {r.kind === "page" ? <Icon name="doc" size={15} /> : r.kind === "table" ? <Icon name="table" size={15} /> : <span className="pw-dot" style={{ background: r.color || DEFAULT_COLOR }} />}
                </span>
                <span className="pw-result-main">
                  <span className="pw-result-title" dir="auto">{markMatch(r.title, query.trim())}</span>
                  {r.text.trim() && <span className="pw-result-text" dir="auto">{markMatch(snippetAround(r.text, query.trim(), 110), query.trim())}</span>}
                </span>
                <span className="pw-result-kind">{r.kind === "record" ? r.sub : kindLabel[r.kind]}</span>
              </a>
            ))
          )}
        </div>
      )}
    </div>
  );

  const updated = row.updated_at ? new Date(row.updated_at) : null;

  return (
    <NavCtx.Provider value={onNav}>
    <div
      ref={rootRef}
      className={
        `pw layout-${look.layout} font-${look.font}` +
        (drawerNav ? " nav-drawer" : "") +
        (isPreview ? " is-preview" : "") +
        (route.kind === "home" ? " is-home" : "") +
        (toc ? " has-toc" : "") +
        (route.kind === "map" ? " is-map" : "") +
        (activeCol && !activeRow ? " is-wide" : "") +
        (activeRow ? " is-record" : "")
      }
      style={rootStyle}
    >
      <a href="#pw-main" className="pw-skip">{t("pw.skip")}</a>
      <header className="pw-top">
        {drawerNav && (
          <button
            type="button"
            className={"pw-iconbtn" + (!isNarrow ? " has-label" : "")}
            aria-label={navOpen ? t("wiki.closeMenu") : t("wiki.openMenu")}
            aria-expanded={navOpen}
            aria-controls="pw-nav"
            onClick={() => setNavOpen((o) => !o)}
          >
            <Icon name={navOpen ? "close" : "menu"} size={20} />
            {!isNarrow && <span>{t("pw.browse")}</span>}
          </button>
        )}
        <A href={base} className="pw-brand">
          {shareImage ? <img src={shareImage} alt="" className="pw-brand-img" /> : <span className="pw-brand-mark">{wikiName.slice(0, 1).toUpperCase()}</span>}
          <span className="pw-brand-name">{wikiName}</span>
        </A>
        {searchBox}
      </header>
      {look.layout === "magazine" && !isNarrow && (
        <nav className="pw-tabs" aria-label={t("pw.sections")}>
          <A href={base} className={"pw-tab" + (route.kind === "home" ? " is-active" : "")} aria-current={route.kind === "home" ? "page" : undefined}>
            {t("wiki.home")}
          </A>
          {cols.slice(0, 8).map((c) => (
            <A key={c.id} href={`${base}/collection/${encodeURIComponent(c.id)}`} className={"pw-tab" + (activeCol?.id === c.id ? " is-active" : "")} aria-current={activeCol?.id === c.id && !activeRow ? "page" : undefined}>
              <span className="pw-dot" style={{ background: c.color || DEFAULT_COLOR }} />
              {c.name}
            </A>
          ))}
          {snap.worldMap?.imagePath && (
            <A href={`${base}/map`} className={"pw-tab" + (route.kind === "map" ? " is-active" : "")} aria-current={route.kind === "map" ? "page" : undefined}>
              <Icon name="map" size={14} />
              {snap.worldMap.name || t("term.worldMap")}
            </A>
          )}
        </nav>
      )}
      {drawerNav && navOpen && <div className="pw-scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />}
      <div className="pw-body">
        {nav}
        <main id="pw-main" className="pw-main" tabIndex={-1}>
          {breadcrumbs}
          <div className="pw-content">
            {main}
            {toc}
          </div>
          <footer className="pw-foot">
            {look.footerText && <span className="pw-foot-note" dir="auto">{look.footerText}</span>}
            {updated && !isNaN(updated.getTime()) && <span>{t("pw.updated").replace("{date}", updated.toLocaleDateString(lang, { year: "numeric", month: "long", day: "numeric" }))}</span>}
            <span>
              {t("pw.madeWith")} <a href="https://rpgstorytoolkit.com/?ref=wiki" target="_blank" rel="noopener">RPG Story Toolkit</a>
            </span>
          </footer>
        </main>
      </div>
      {previewCard}
    </div>
    </NavCtx.Provider>
  );
};

export default PublicWiki;
