#!/usr/bin/env python3
"""Build evenrift.com's home page (redesign "C", James picked it 13 Dec 2026).

Usage: python3 build.py            -> out/index.html
       python3 build.py --road     -> the live site: out-road/index.html, a page per language (out-road/zh/index.html, ...),
                                      and sitemap.xml. robots.txt and llms.txt are plain files in server/

The page is plain static HTML with inline CSS/JS, like the old one. Everything the old
page measured or promised carries over (see README.md, "Rules kept"):
  GA4 G-NKRQ8GDFHZ + Consent Mode v2 by region (same code, same localStorage key),
  the newsletter form (same ids, same Supabase function, same events + Substack fallback),
  outbound tracking (steam_wishlist_click, newsletter_click, community_click, ...),
  canonical/OG/Twitter, VideoGame + FAQPage JSON-LD, skip link, reduced motion,
  self-hosted fonts (no Google Fonts: blocked in mainland China).
"""
import html, json, os, re, sys

import lang

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = json.load(open(os.path.join(HERE, 'icons.json')))
OUT = os.path.join(HERE, 'out')
MARK = '<!-- evenrift-redesign-2026-12 -->'

def icon(name, size=20):
    return (f'<svg class="ico" width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
            f'<path fill="currentColor" d="{ICONS[name]}"/></svg>')

esc = html.escape
SITE = 'https://evenrift.com'
L = 'en'   # the language being built; set by site()

def tr(s):
    """The English string in the language being built. Every string the visitor sees goes through this."""
    return s if L == 'en' else lang.S[s][lang.ORDER.index(L)]

def path(code): return '/' if code == 'en' else '/pt-br/' if code == 'pt' else f'/{code}/'   # /pt is the Patreon short link
def url(code): return SITE + path(code)
def js(s): return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"

# ── Links (only accounts that exist; Patreon unpublished, Mastodon deleted) ──────
YT = 'https://www.youtube.com/channel/UCiTKd2lKdDePRSkCI5q7zmA'
IG = 'https://www.instagram.com/evenrift'
# TikTok is renamed to @evenrift around 20 Dec 2026: change this one line then.
TT = 'https://www.tiktok.com/@evenrift'
DC = 'https://discord.gg/hb7t4BkZm9'
NL = 'https://evenrift.substack.com/'
RD = 'https://reddit.com/r/evenrift'
BS = 'https://bsky.app/profile/jamesxujohnson.com'
XX = 'https://x.com/jamesxujohnson'
TH = 'https://www.threads.com/@jamesxujohnson'
ME = 'https://jamesxujohnson.com/'
RPGST = 'https://rpgstorytoolkit.com/?utm_source=evenrift&amp;utm_medium=referral&amp;utm_campaign=built_with'

# Game channels (@evenrift) first, as the Brand thread decided; IG and TikTok carry the same reels.
CHANNELS = [
    ('instagram', 'Instagram', '@evenrift', 'Short videos from the game and how I make it', IG),
    ('tiktok', 'TikTok', 'Evenrift', 'The same short videos, on TikTok', TT),
    ('youtube', 'YouTube', 'James Xu-Johnson', 'My channel: longer videos on games, plus Evenrift dev logs', YT),
    ('discord', 'Discord', 'Evenrift', 'The Evenrift server: chat with me and other players', DC),
    ('substack', 'Newsletter', 'Evenrift on Substack', 'Dev journals and lore by email, written by me', NL),
]
MORE = [('reddit', 'r/evenrift', RD), ('bluesky', 'Bluesky', BS), ('x', 'X', XX), ('threads', 'Threads', TH)]
PERSONAL = [('youtube', 'YouTube', YT), ('bluesky', 'Bluesky', BS), ('x', 'X', XX), ('threads', 'Threads', TH)]

FACTS = [
    ('Genre', 'Narrative RPG sidescroller', 'Hand-animated pixel art'),
    ('Inspired by', 'Metal Slug and Final Fantasy', 'Sidescrolling action, a party RPG story'),
    ('Platform', 'PC first', 'Consoles and mobile maybe later'),
    ('Release', 'No date yet', 'The newsletter hears first'),
    ('Price', 'About $9 to $15', 'USD, planned'),
    ('Made by', 'James Xu-Johnson', 'Solo developer'),
]

# Visible FAQ text = FAQPage JSON-LD text (Google wants them to match).
FAQ = [
    ('release', 'When is it coming out?',
     "No release date yet. It'll be announced on the newsletter first, so sign up to hear the moment it's set."),
    ('ai', 'Is any of it made with AI?',
     "Not the art, story or music. I draw all the art myself: every sprite, animation and background is drawn and "
     "animated by hand. I write the story and dialogue too. The music will be a mix of my own tracks and pieces by other "
     "real human artists. For transparency: I do use AI as a coding assistant. I was programming long before AI tools "
     "existed, and I use them to help with the code, like a lot of devs do now."),
    ('price', 'How much will it cost?',
     "I'm a solo indie dev funding this out of pocket, but I don't plan to price it too high. Expect something in the "
     "$9–$15 USD range."),
    ('platforms', 'What platforms will it be on?',
     "Development is focused on PC. I'd love to bring it to consoles later, and even mobile, but it will depend on how "
     "development goes and whether I can get the right support."),
    ('first', 'Have you made games before?',
     "No, Evenrift is my first full game. I've wanted to make a story-driven RPG for a long time, alongside videos "
     "sharing how I make it."),
    ('contact', 'Still have a question?',
     'Email hello@evenrift.com, or drop into the Discord and ask there.'),
]

# Shared with jamesxujohnson.com (proposed 13 Dec, waiting on James's OK).
BIO = ("Hi, I'm James. I spent ten years building apps as a product manager at tech startups, then left to make "
       "games full-time. Now I'm making Evenrift on my own, from the code and pixel art to the story. I write it in "
       "RPG Story Toolkit, a tool I built for it, which other game makers can use for free.")

# Static "Latest" rows: shown as-is if the live feeds can't load (no JS, blocked, offline).
# Filled from the live page's dev-log fallback; refresh when posting resumes.
STATIC_POSTS = [  # (network icon, network name, date, title, url, thumbnail or '')
    ('youtube', 'YouTube', '6 Jul 2026', 'I left my cushy tech job as a Product Manager to build Evenrift full-time',
     'https://www.youtube.com/shorts/MjopD1FbudM', 'https://i.ytimg.com/vi/MjopD1FbudM/mqdefault.jpg'),
    ('bluesky', 'Bluesky', '5 Apr 2026', 'World-building for my game was a mess, so I fixed it.',
     'https://bsky.app/profile/jamesxujohnson.com/post/3mirds6upk22n', ''),
    ('bluesky', 'Bluesky', '3 Apr 2026', 'If AI could do everything you do, would you still be a gamedev? I just enjoy the process of creating something, and maybe that’s reason enough.',
     'https://bsky.app/profile/jamesxujohnson.com/post/3mim7h734j22z', ''),
]

TITLE = 'Evenrift: An Upcoming Narrative Pixel RPG'
DESC = ('Evenrift is an upcoming narrative-driven pixel sidescroller RPG by solo developer James Xu-Johnson. '
        'Sign up to get notified on launch.')
OG_DESC = ('A hand-animated, narrative-driven pixel sidescroller RPG by solo dev James Xu-Johnson. Coming to PC. '
           'Sign up to get notified on launch.')
OG_ALT = 'Pixel art from Evenrift: three siblings at a campfire beside an old jeep under pink clouds'

HEAD_GTAG = r"""  <!-- Google tag (gtag.js) -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());

    (function () {
      var stored = null;
      try { stored = localStorage.getItem('evenrift_consent'); } catch (e) {}
      // Consent Mode v2, by region. UK/EEA/Switzerland: analytics stays off until the
      // visitor clicks Allow (GDPR/UK GDPR/ePrivacy). Everywhere else analytics is on by
      // default and "No thanks" turns it off. Ad storage is always denied.
      gtag('consent', 'default', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
        analytics_storage: 'denied', wait_for_update: 500,
        region: ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']
      });
      gtag('consent', 'default', {
        ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
        analytics_storage: 'granted'
      });
      if (stored === 'granted' || stored === 'denied') gtag('consent', 'update', { analytics_storage: stored });
    })();

    // someone the English page sent here by language: keep where they really came from
    var ref = null; try { ref = sessionStorage.getItem('evenrift_ref'); sessionStorage.removeItem('evenrift_ref'); } catch (e) {}
    gtag('config', 'G-NKRQ8GDFHZ', ref ? { page_referrer: ref } : {});
    // Fetched after the page has loaded, so a slow or blocked Google (it is blocked in mainland China) never holds the page up.
    // Events wait in dataLayer until it arrives.
    window.addEventListener('load', function () {
      var g = document.createElement('script'); g.async = true; g.src = 'https://www.googletagmanager.com/gtag/js?id=G-NKRQ8GDFHZ'; document.head.appendChild(g);
    });
  </script>"""

CSS = r"""
@font-face{font-family:'Inter';font-style:normal;font-weight:100 900;font-display:swap;src:url(/fonts/inter-latin.woff2) format('woff2')}
@font-face{font-family:'Pixelify Sans';font-style:normal;font-weight:400 700;font-display:swap;src:url(/fonts/pixelify-sans-latin.woff2) format('woff2')}
:root{--bg:#120f24;--bg2:#17132e;--surface:#1f1a3c;--surface2:#272149;--line:rgba(255,255,255,.09);
--text:#f4eef8;--text2:#c9bfdc;--text3:#9a90b5;--accent:#ffb454;--accent-ink:#2a1606;
--px:'Pixelify Sans',system-ui,sans-serif;--sans:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg);color:var(--text);font:16px/1.6 var(--sans);-webkit-font-smoothing:antialiased;scroll-behavior:smooth;scroll-padding-top:16px}
body{min-height:100vh}
a{color:inherit;text-decoration:none}
img{max-width:100%}
.px{image-rendering:pixelated}
.ico{display:block;flex:none}
h1,h2{font-family:var(--px);font-weight:600;letter-spacing:.01em;line-height:1.1}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;border-radius:6px}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.skip{position:absolute;left:12px;top:-60px;z-index:100;background:var(--accent);color:var(--accent-ink);font-weight:700;padding:10px 16px;border-radius:6px}
.skip:focus{top:12px}

/* hero: full-width looping clip, poster first */
.hero{position:relative;height:560px;overflow:hidden;background:#1c1838 url(/hero-night-1920x900.jpg) 50% 55%/cover no-repeat;image-rendering:pixelated}
.hero video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 55%;image-rendering:pixelated}
.hero:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,15,36,.4) 0%,rgba(18,15,36,0) 22%,rgba(18,15,36,0) 62%,var(--bg) 100%)}
.hero .in{position:absolute;left:0;right:0;bottom:0;z-index:1;max-width:640px;margin:0 auto;padding:0 20px}
.hero .logo{width:84px;height:84px;border-radius:14px;border:3px solid rgba(255,255,255,.15);display:block}
.hero h1{font-size:56px;letter-spacing:.04em;margin:12px 0 0;text-shadow:0 2px 16px rgba(0,0,0,.5)}
.topnav{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;justify-content:flex-end;gap:6px;padding:16px 24px}
.topnav a{height:38px;padding:0 15px;border-radius:99px;background:rgba(10,8,22,.6);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);display:flex;align-items:center;font-size:14px;font-weight:500}
.topnav a.nav-cta{background:var(--accent);color:var(--accent-ink);font-weight:700}

.col{max-width:640px;margin:0 auto;padding:8px 20px 40px}
.lede{margin:14px 0 18px;font-size:17px;color:var(--text2)}
.lede b{color:var(--text);font-weight:600}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}
.chip{display:inline-flex;align-items:center;gap:6px;min-height:30px;padding:0 12px;border-radius:99px;background:rgba(255,255,255,.08);border:1px solid var(--line);font:500 13px/1 var(--sans);color:var(--text2)}
button.chip{cursor:pointer}

/* notify card */
.primary{background:linear-gradient(135deg,#ffbe62,#ff9d3d);color:var(--accent-ink);border-radius:12px;padding:18px 18px 16px}
.primary h2{display:flex;align-items:center;gap:10px;font:700 18px/1.3 var(--sans);letter-spacing:0}
.primary .why{font-size:14px;margin:4px 0 12px}
.form-row{display:flex;gap:8px}
.form-row input{flex:1;min-width:0;height:48px;border-radius:6px;border:0;background:rgba(255,255,255,.94);color:#1a1208;padding:0 16px;font:16px var(--sans)}
.form-row input::placeholder{color:#6e5a44}
.form-row button{height:48px;padding:0 20px;border-radius:6px;border:0;background:var(--accent-ink);color:#ffd7a0;font:700 15px/1 var(--sans);cursor:pointer;white-space:nowrap}
.form-row button:disabled{opacity:.6;cursor:wait}
.primary :focus-visible{outline-color:var(--accent-ink)}
.signup-status{font-size:14px;font-weight:600;min-height:0;margin-top:8px}
.signup-status:empty{display:none}
.signup-status a{text-decoration:underline}
.fine{font-size:13px;margin-top:10px}
.fine a{text-decoration:underline;text-underline-offset:2px}

/* channels */
.links{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.row{display:flex;align-items:center;gap:14px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;transition:border-color .15s,background .15s}
.row:hover{border-color:rgba(255,180,84,.45);background:var(--surface2)}
.row .ib{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:var(--surface2);flex:none}
.row b{display:block;font-size:16px}
.row small{display:block;color:var(--text3);font-size:13px;line-height:1.4}
.row .ar{margin-left:auto;color:var(--text3);font-size:20px;padding-left:8px}
.minis{display:flex;gap:8px;justify-content:center;margin:16px 0 0}
.minis a{width:44px;height:44px;border-radius:99px;display:grid;place-items:center;border:1px solid var(--line);color:var(--text2)}
.minis a:hover{color:var(--text);border-color:rgba(255,255,255,.3)}

.blk{margin-top:52px}
.label{font:600 12px/1 var(--sans);letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
.blk h2{font-size:26px;margin:8px 0 14px}
.blk p.sub{color:var(--text2);margin-bottom:16px}
.more{color:var(--accent);font-weight:600;font-size:15px;display:inline-block;margin-top:14px}

/* latest */
.plist{display:flex;flex-direction:column;gap:10px}
.prow{display:flex;gap:14px;align-items:center;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px}
.prow:hover{border-color:rgba(255,180,84,.45)}
.prow .th{width:132px;height:auto;aspect-ratio:16/9;border-radius:8px;object-fit:cover;flex:none;background:var(--surface2)}
.prow .meta{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text3)}
.prow .t{font:600 15px/1.35 var(--sans);margin-top:4px;overflow-wrap:anywhere}
.prow.text{padding:14px 16px}

/* game */
.facts{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--line);border-radius:10px;overflow:hidden;background:var(--line);gap:1px}
.fact{background:var(--bg2);padding:16px 18px}
.fact dt{font-size:13px;color:var(--text3);margin-bottom:2px}
.fact dd{font-weight:600;font-size:16px}
.fact dd small{display:block;font-weight:400;font-size:14px;color:var(--text2)}

/* about */
.me{display:flex;gap:18px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:18px}
.me img{width:96px;height:96px;border-radius:50%;flex:none;object-fit:cover}
.me p{color:var(--text2);font-size:15px}
.me .acc{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}
.me .acc a{height:36px;padding:0 12px;border-radius:99px;border:1px solid var(--line);display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--text2)}
.me .acc a:hover{color:var(--text);border-color:rgba(255,255,255,.3)}

/* faq */
.faq{display:flex;flex-direction:column;gap:8px}
details{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
summary{font-weight:600;list-style:none;display:flex;justify-content:space-between;gap:12px;cursor:pointer}
summary::-webkit-details-marker{display:none}
summary:after{content:'+';color:var(--accent);font:600 20px/1 var(--sans)}
details[open] summary:after{content:'–'}
details p{color:var(--text2);margin-top:10px;font-size:15px}
details a{color:var(--accent)}

footer{border-top:1px solid var(--line);margin-top:24px;padding:36px 20px 72px;color:var(--text3);font-size:14px;text-align:center}
footer .fsoc{display:flex;gap:4px;justify-content:center;margin-bottom:10px;flex-wrap:wrap}
footer .fsoc a{width:40px;height:40px;display:grid;place-items:center;color:var(--text2);border-radius:8px}
footer .fsoc a:hover{color:var(--text)}
footer p{margin-top:6px}
footer p a,.cookie-link{color:var(--text2);text-decoration:underline;text-underline-offset:3px}
.cookie-link{background:none;border:0;font:inherit;cursor:pointer;padding:0}

/* consent: slim bottom strip, never over the form */
.cookie-bar{display:none;position:fixed;left:0;right:0;bottom:0;z-index:50;background:rgba(23,19,46,.97);border-top:1px solid var(--line);padding:10px 16px;text-align:center;font-size:13.5px;color:var(--text2)}
.cookie-bar p{display:inline;margin-right:12px}
.cookie-actions{display:inline-flex;gap:8px;vertical-align:middle;margin-top:4px}
.cookie-actions button{height:34px;padding:0 14px;border-radius:6px;border:1px solid var(--line);background:transparent;color:var(--text);font:600 13px var(--sans);cursor:pointer}
.cookie-actions .cookie-yes{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}

@media (max-width:700px){
 .hero{height:320px;background-image:url(/hero-night-960x450.jpg);background-position:92% 50%}
 .hero video{object-position:92% 50%}
 .hero h1{font-size:36px;margin-top:8px}.hero .logo{width:56px;height:56px;border-radius:12px}
 .lede{font-size:16px;margin:10px 0 14px}.chips{margin-bottom:16px}
 .cookie-bar{top:0;bottom:auto;border-top:0;border-bottom:1px solid var(--line);font-size:12.5px;line-height:1.45;padding:8px 12px}.cookie-bar p{display:block;margin:0 0 6px}.cookie-actions{margin:0}.cookie-actions button{height:32px}
 .topnav{padding:12px}
 .topnav a:not(.nav-cta){display:none}
 .prow .th{width:104px}
 .form-row{flex-direction:column}
 .form-row input,.form-row button{flex:none;width:100%}
 .me{flex-direction:column;align-items:center;text-align:center}.me .acc{justify-content:center}
}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.row{transition:none}}
"""

def channel_rows():
    out = ''
    for k, name, handle, desc, url in CHANNELS:
        out += (f'<a class="row" href="{url}" target="_blank" rel="noopener noreferrer">'
                f'<span class="ib">{icon(k, 22)}</span><span><b>{esc(name)}</b>'
                f'<small>{esc(handle)} · {esc(desc)}</small></span><span class="ar" aria-hidden="true">›</span></a>')
    return out

def minis():
    return ''.join(f'<a href="{u}" target="_blank" rel="noopener noreferrer" aria-label="{esc(n)}" title="{esc(n)}">{icon(k, 18)}</a>'
                   for k, n, u in MORE)

def static_posts():
    if not STATIC_POSTS:
        return (f'<a class="prow text" href="{YT}" target="_blank" rel="noopener noreferrer"><div><div class="meta">{icon("youtube", 14)}YouTube</div>'
                f'<div class="t">Watch the latest videos on YouTube ↗</div></div></a>')
    out = ''
    for k, name, date, title, url, thumb in STATIC_POSTS:
        th = f'<img class="th" src="{thumb}" alt="" width="320" height="180" loading="lazy" decoding="async">' if thumb else ''
        out += (f'<a class="prow{"" if thumb else " text"}" href="{url}" target="_blank" rel="noopener noreferrer">{th}<div><div class="meta">{icon(k, 14)}{esc(name)} · <bdi>{esc(tr(date))}</bdi></div>'
                f'<div class="t"{"" if L == "en" else " lang=en dir=ltr"}>{esc(title)}</div></div></a>')
    return out

def facts(only=None):
    return ''.join(f'<div class="fact"><dt>{esc(tr(a))}</dt><dd>{esc(b if b == 'James Xu-Johnson' else tr(b))}<small>{esc(tr(c))}</small></dd></div>' for a, b, c in FACTS if not only or a in only)

def faq_html():
    out = ''
    for fid, q, a in FAQ:
        body = esc(tr(a)).replace('hello@evenrift.com', '<a href="mailto:hello@evenrift.com">hello@evenrift.com</a>')
        body = body.replace('Discord', f'<a href="{DC}" target="_blank" rel="noopener noreferrer">Discord</a>')
        out += f'<details id="faq-{fid}" data-q="{esc(q)}"><summary>{esc(tr(q))}</summary><p>{body}</p></details>'
    return out

def jsonld():
    game = {
        "@context": "https://schema.org", "@type": "VideoGame", "name": "Evenrift", "url": "https://evenrift.com/",
        "description": (tr("An upcoming hand-animated, narrative-driven pixel art sidescroller RPG by solo indie developer "
                        "James Xu-Johnson. Three siblings travel the fantasy world of Evenra in an old jeep. In development "
                        "for PC, made in Godot, with no AI art.")),
        "image": "https://evenrift.com/og-image.jpg",
        "genre": ["Role-playing game", "Adventure", "Side-scroller", "Pixel art", "Fantasy", "Story rich"],
        "keywords": ("upcoming pixel RPG, indie RPG, narrative RPG, story-driven RPG, pixel art sidescroller, "
                     "hand-animated pixel art, fantasy road trip, siblings, solo developer, Godot, no AI art"),
        "gamePlatform": "PC", "applicationCategory": "Game",
        "author": {"@type": "Person", "name": "James Xu-Johnson", "url": ME},
        "publisher": {"@type": "Person", "name": "James Xu-Johnson", "url": ME},
        "inLanguage": "en",
        "sameAs": [YT, IG, RD, NL, DC],
    }
    faq = {"@context": "https://schema.org", "@type": "FAQPage", "url": url(L), "inLanguage": lang.LANGS[L][1], "mainEntity": [
        {"@type": "Question", "name": tr(q), "acceptedAnswer": {"@type": "Answer", "text": tr(a)}} for _, q, a in FAQ]}
    dump = lambda o: json.dumps(o, ensure_ascii=False, indent=2).replace('</', '<\\/')
    return (f'<script type="application/ld+json">\n{dump(game)}\n</script>\n'
            f'<script type="application/ld+json">\n{dump(faq)}\n</script>')

BODY_JS = r"""<script>
  // Consent bar. The defaults are set alongside the gtag snippet in <head>;
  // this only records the visitor's choice and updates it.
  (function () {
    var KEY = 'evenrift_consent';
    var bar = document.getElementById('cookie-bar');
    function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
    function choose(value) {
      try { localStorage.setItem(KEY, value); } catch (e) {}
      if (typeof gtag === 'function') {
        gtag('consent', 'update', { analytics_storage: value });
        gtag('event', 'consent_choice', { choice: value });
      }
      bar.style.display = 'none';
    }
    document.getElementById('cookie-yes').addEventListener('click', function () { choose('granted'); });
    document.getElementById('cookie-no').addEventListener('click', function () { choose('denied'); });
    var reopen = document.getElementById('cookie-reopen');
    if (reopen) reopen.addEventListener('click', function () { bar.style.display = 'block'; });
    var s = stored();
    if (s !== 'granted' && s !== 'denied') setTimeout(function () { bar.style.display = 'block'; }, 1200);
  })();

  // ── Outbound + conversion tracking (same events and parameters as before) ──
  (function () {
    function ev(name, params) { if (typeof gtag === 'function') gtag('event', name, params || {}); }
    function where(el) { var s = el.closest('section,nav,footer,header'); return (s && (s.id || s.tagName.toLowerCase())) || 'page'; }
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (/store\.steampowered\.com|s\.team\//.test(href)) ev('steam_wishlist_click', { link_location: where(a) });
      else if (/substack\.com/.test(href)) ev('newsletter_click', { link_location: where(a) });
      else if (href === '#top' || href === '#notify' || a.classList.contains('nav-cta')) ev('wishlist_cta', { link_location: where(a) });
      else if (/jamesxujohnson\.com|eveningado\.com|jayxujo\.com/.test(href) && !/bsky\.app/.test(href)) ev('click_brand_site', { link_location: where(a) });
      else if (/rpgstorytoolkit\.com/.test(href)) ev('click_rpgst', { link_location: where(a) });
      else if (/^https?:/.test(href)) ev('community_click', { network: (href.split('/')[2] || 'other').replace(/^www\./, ''), link_location: where(a) });
    }, true);

    // Which sections people actually reach (once each per page view).
    if ('IntersectionObserver' in window) {
      var seen = {};
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting || seen[en.target.id]) return;
          seen[en.target.id] = 1;
          ev('section_view', { section: en.target.id });
          io.unobserve(en.target);
        });
      }, { threshold: 0.35 });
      ['notify', 'follow', 'latest', 'about', 'made-by', 'faq'].forEach(function (id) {
        var el = document.getElementById(id); if (el) io.observe(el);
      });
    }

    // "No AI art" chip: jump to the FAQ and open the AI question.
    var tag = document.getElementById('no-ai-tag');
    var aiQ = document.getElementById('faq-ai');
    if (tag && aiQ) tag.addEventListener('click', function () {
      ev('no_ai_tag_click', {});
      aiQ.open = true;
      aiQ.scrollIntoView({ block: 'center' });
      aiQ.querySelector('summary').focus({ preventScroll: true });
    });

    // FAQ questions people open.
    document.querySelectorAll('#faq details').forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open) ev('faq_open', { question: d.dataset.q.slice(0, 60) });
      });
    });
  })();

  // Newsletter form: subscribe through our function, fall back to Substack's own page.
  (function () {
    var form = document.getElementById('nl-form');
    if (!form) return;
    var input = document.getElementById('nl-email');
    var btn = document.getElementById('nl-btn');
    var msg = document.getElementById('nl-msg');
    var FN = 'https://pkhqngaovzxvphtrpvdp.supabase.co/functions/v1/subscribe-newsletter';
    function track(name, params) { if (typeof gtag === 'function') gtag('event', name, params || {}); }
    function say(kind, text) { msg.className = 'signup-status ' + kind; msg.textContent = text; }
    var started = false;
    input.addEventListener('focus', function () { if (!started) { started = true; track('newsletter_start', { form_location: 'hero' }); } });
    function fallback(email, reason) {
      var a = document.createElement('a');
      a.href = 'https://evenrift.substack.com/subscribe?email=' + encodeURIComponent(email);
      a.target = '_blank';
      a.rel = 'noreferrer';
      a.textContent = 'finish on Substack';
      say('info', 'One more step: ');
      msg.appendChild(a);
      msg.appendChild(document.createTextNode(' (your email is already filled in).'));
      track('newsletter_fallback', { method: 'substack', reason: reason || 'unknown', form_location: 'hero' });
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = (input.value || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('error', "That email doesn't look quite right."); track('newsletter_error', { reason: 'invalid_email', form_location: 'hero' }); input.focus(); return; }
      btn.disabled = true;
      say('info', 'Signing you up...');
      track('newsletter_submit', { form_location: 'hero' });
      var ctrl = 'AbortController' in window ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 9000);
      fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email }), signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.ok) {
            say('success', "You're on the list. Look out for a welcome email from Substack.");
            input.value = '';
            track('generate_lead', { method: 'substack', form_location: 'hero' });
          } else { fallback(email, 'not_ok'); }
        })
        .catch(function () { fallback(email, 'network'); })
        .then(function () { clearTimeout(timer); btn.disabled = false; });
    });
  })();

  // Hero clip: wide or tall file, poster only for reduced motion / data saver, pause when hidden.
  (function () {
    var v = document.querySelector('.hero video');
    if (!v) return;
    var small = window.matchMedia('(max-width: 700px)').matches;
    v.poster = small ? v.dataset.posterSmall : v.dataset.poster;
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
                (navigator.connection && navigator.connection.saveData);
    if (still) return;
    v.muted = true;
    v.src = small ? v.dataset.srcSmall : v.dataset.src;
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    play();
    document.addEventListener('visibilitychange', function () { if (document.hidden) v.pause(); else play(); });
  })();

  // Latest: newest YouTube video + Bluesky posts. Built with textContent (no HTML from feeds).
  // If either feed fails, the static rows already in the page stay.
  (function () {
    var list = document.getElementById('latest-list');
    if (!list || !window.fetch) return;
    var YT_ID = 'UCiTKd2lKdDePRSkCI5q7zmA';
    var BSKY = 'did:plc:dggg4rlmmag56eppsszk72nl';
    var ICON = { youtube: list.dataset.iconYoutube, bluesky: list.dataset.iconBluesky };
    function fmt(d) { try { return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
    function safeUrl(u, host) { try { var x = new URL(u); return (x.protocol === 'https:' && (!host || x.hostname.slice(-host.length) === host)) ? x.href : ''; } catch (e) { return ''; } }
    function row(net, label, date, title, url, thumb) {
      var a = document.createElement('a'); a.className = 'prow' + (thumb ? '' : ' text'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      if (thumb) { var img = document.createElement('img'); img.className = 'th'; img.src = thumb; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; a.appendChild(img); }
      var box = document.createElement('div');
      var meta = document.createElement('div'); meta.className = 'meta';
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('width', '14'); svg.setAttribute('height', '14'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'ico');
      var p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', 'currentColor'); p.setAttribute('d', ICON[net]); svg.appendChild(p); meta.appendChild(svg);
      meta.appendChild(document.createTextNode(label + (date ? ' · \u2068' + date + '\u2069' : '')));
      var t = document.createElement('div'); t.className = 't'; t.textContent = title;
      box.appendChild(meta); box.appendChild(t); a.appendChild(box); return a;
    }
    var rows = { yt: [], bs: [] }, pending = 2;
    function done() {
      if (--pending) return;
      var all = rows.yt.concat(rows.bs);
      if (!all.length) return;
      list.textContent = '';
      all.slice(0, 4).forEach(function (r) { list.appendChild(r); });
    }
    var rss = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + YT_ID;
    fetch('https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(rss))
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        var it = d && d.items && d.items[0]; if (!it) return;
        var url = safeUrl(it.link, 'youtube.com'); if (!url) return;
        var id = (url.split('v=')[1] || '').replace(/[^\w-]/g, '');
        rows.yt.push(row('youtube', 'YouTube', it.pubDate ? fmt(it.pubDate.replace(' ', 'T') + 'Z') : '', it.title || 'Latest video', url, id ? 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg' : ''));
      })
      .catch(function () {}).then(done);
    fetch('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=' + BSKY + '&limit=6&filter=posts_no_replies')
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        (d.feed || []).filter(function (f) { return !f.reason; }).slice(0, 3).forEach(function (f) {
          var post = f.post || {}; var text = (post.record && post.record.text) || '';
          if (!text) return;
          var rkey = (post.uri || '').split('/').pop().replace(/[^\w-]/g, '');
          var thumb = (post.embed && ((post.embed.images && post.embed.images[0] && post.embed.images[0].thumb) || post.embed.thumbnail)) || '';
          thumb = safeUrl(thumb, 'bsky.app');
          if (text.length > 140) text = text.slice(0, 137) + '…';
          rows.bs.push(row('bluesky', 'Bluesky', fmt(post.indexedAt), text, 'https://bsky.app/profile/jamesxujohnson.com/post/' + rkey, thumb));
        });
      })
      .catch(function () {}).then(done);
  })();
</script>"""


# ── languages ─────────────────────────────────────────────────────────────────────────────────────
# One static page per language, so every search engine can index each one: / (English), /zh/, /es/, /de/, /pt-br/, /hi/, /ar/, /ja/.
# Same languages, codes and first-visit rule as rpgstorytoolkit.com. Texts: lang.py.
BOTS = r"/bot\b|crawl|spider|slurp|yandex|baidu|yeti|daum|qwant|bingpreview|lighthouse/i"

def alternates():
    rows = [(c, url(c)) for c in lang.LANGS] + [('x-default', url('en'))]
    return '\n'.join(f'  <link rel="alternate" hreflang="{c}" href="{u}">' for c, u in rows)

def og_locales():
    return '\n'.join([f'  <meta property="og:locale" content="{lang.LANGS[L][2]}">'] +
                     [f'  <meta property="og:locale:alternate" content="{v[2]}">' for c, v in lang.LANGS.items() if c != L])

def first_visit():
    """Only the English home page sends anyone elsewhere: a first-time visitor whose browser prefers one of our languages, or
    someone who picked one before. Runs before analytics, so the visit is counted once, with its real referrer. Search engines
    stay where they are. The page links keep working without it."""
    if L != 'en': return ''
    codes = json.dumps({c: path(c) for c in lang.LANGS if c != 'en'})
    return f"""  <script>
    (function () {{
      if ({BOTS}.test(navigator.userAgent)) return;
      var ours = {codes}, to = null, saved = null, i, c;
      try {{ saved = localStorage.getItem('evenrift_lang'); }} catch (e) {{}}
      var want = saved ? [saved] : (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']);
      for (i = 0; i < want.length && !to; i++) {{ c = String(want[i] || '').slice(0, 2).toLowerCase(); if (c === 'en') return; if (ours[c]) to = ours[c]; }}
      if (!to) return;
      // sent back here straight away: that page can't be reached, so stay instead of going round in circles
      try {{ var sent = +sessionStorage.getItem('evenrift_sent'); sessionStorage.setItem('evenrift_sent', Date.now()); if (Date.now() - sent < 4000) return; }} catch (e) {{ return; }}
      try {{ if (document.referrer) sessionStorage.setItem('evenrift_ref', document.referrer); }} catch (e) {{}}
      location.replace(to + location.search + location.hash);
    }})();
  </script>
"""

def lang_links(kind):
    links = ''.join(f'<a href="{path(c)}" lang="{v[1]}" hreflang="{c}" data-lang="{c}"{" aria-current=page" if c == L else ""}>{v[0]}</a>'
                    for c, v in lang.LANGS.items())
    if kind == 'nav': return f'<nav class="flang" aria-label="{tr("Language")}">{links}</nav>'
    globe = ('<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">'
             '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5.4 5.4 5.4 12.6 0 18M12 3c-5.4 5.4-5.4 12.6 0 18"/></svg>')
    return f'<details class="lang"><summary aria-label="{tr("Language")}" title="{tr("Language")}">{globe}</summary><div>{links}</div></details>'

FLANG_CSS = """
.flang{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 4px;margin-top:14px}
.flang a{padding:8px;color:var(--text2)}.flang a:hover{color:var(--text)}.flang a[aria-current]{color:var(--accent)}
"""

def lang_css():
    css = FLANG_CSS
    if L in lang.SANS:
        px = f"'Pixelify Sans',{'\"Evenrift Pixel\",' if L in PIXEL else ''}{lang.SANS[L]},system-ui,sans-serif"
        css += f":root{{--sans:'Inter',{lang.SANS[L]},system-ui,sans-serif;--px:{px}}}\n"
        css += "h1,h2{line-height:1.3;letter-spacing:0}.label{letter-spacing:0}\n"
    if L in PIXEL:
        css += f"@font-face{{font-family:'Evenrift Pixel';font-display:swap;src:url(/fonts/{PIXEL[L]}) format('woff2')}}\n.stop h2:not(.primary h2){{font-weight:400}}\n"
    if L in ('zh', 'ja'):
        css += "p,dd,summary,.t{line-break:strict}\n"
    return css

def road_lang_css():
    return LANG_MENU_CSS + ("""
.route,.topnav .home{direction:ltr}
[dir=rtl] .topnav .home{margin-right:0;margin-left:auto}
@media (min-width:1000px){[dir=rtl].road .stop.two{direction:ltr}[dir=rtl].road .stop.two>*{direction:rtl}}
@media (min-width:701px){[dir=rtl].road .cookie-bar{text-align:right}}
""" if L in lang.RTL else '')

LANG_MENU_CSS = """
.lang{position:relative;background:none;border:0;padding:0;border-radius:0}
.lang summary{width:44px;height:38px;justify-content:center;align-items:center;border-radius:99px;background:rgba(10,8,22,.6)}
.lang summary:after{content:none!important}
.lang div{position:absolute;top:44px;inset-inline-end:0;min-width:150px;padding:6px;background:var(--bg2);border:1px solid rgba(255,255,255,.18);border-radius:8px}
.topnav .lang a{display:flex!important;height:40px;padding:0 12px;border-radius:5px;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;color:var(--text)}
.topnav .lang a:hover{background:var(--surface2)}.topnav .lang a[aria-current]{color:var(--accent)}
"""

# Pixel headings for Chinese and Japanese: a subset of Fusion Pixel (SIL Open Font License, see assets/fonts/pixel/) with only
# the characters our headings use. make_fonts.py writes the files; the name changes with the content, as fonts are cached for a year.
PIXEL = {c: f for c in ('zh', 'ja') for f in sorted(os.listdir(os.path.join(HERE, 'assets', 'fonts'))) if f.startswith(f'pixel-{c}-')}
HEADINGS = ['The story', 'The game', 'Follow Evenrift', 'New posts', 'Questions']

JS_STRINGS = ["finish on Substack", "One more step: ", " (your email is already filled in).", "Signing you up...",
              "You're on the list. Look out for a welcome email from Substack.", "That email doesn't look quite right.", "Latest video"]

def body_js():
    s = BODY_JS
    for t in JS_STRINGS:
        a = js(t) if "'" not in t else f'"{t}"'
        s = swap(s, a, js(tr(t)) if L != 'en' else a)
    s = swap(s, '</script>', LANG_JS + '</script>')
    return swap(s, "'en-GB'", js('en-GB' if L == 'en' else lang.LANGS[L][1]))

def road_js(s):
    for t in ('Turn sound on (M)', 'Turn sound off (M)'): s = swap(s, js(t), js(tr(t)))
    return s

LANG_JS = """
  // Language links: remember the choice, so the home page opens in it next time.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-lang]'), m = document.querySelector('.lang');
    if (a) { try { localStorage.setItem('evenrift_lang', a.dataset.lang); } catch (x) {} if (typeof gtag === 'function') gtag('event', 'language_select', { language: a.dataset.lang }); }
    else if (m && m.open && !m.contains(e.target)) m.open = false;
  });
  document.addEventListener('keydown', function (e) { var m = document.querySelector('.lang'); if (e.key === 'Escape' && m && m.open) { m.open = false; m.querySelector('summary').focus(); } });
"""

def cut(s, start, end):
    i = s.index(start); j = s.index(end, i) + len(end)
    return s[i:j], s[:i] + s[j:]

def swap(s, old, new):
    assert s.count(old) == 1, (s.count(old), old[:60])
    return s.replace(old, new)


def page(preview=False):
    robots = '\n  <meta name="robots" content="noindex">' if preview else ''
    channels = channel_rows()
    fsoc = ''.join(f'<a href="{u}" target="_blank" rel="noopener noreferrer" aria-label="{esc(n)}" title="{esc(n)}">{icon(k, 18)}</a>'
                   for k, n, _, _, u in CHANNELS) + ''.join(
        f'<a href="{u}" target="_blank" rel="noopener noreferrer" aria-label="{esc(n)}" title="{esc(n)}">{icon(k, 18)}</a>' for k, n, u in MORE)
    personal = ''.join(f'<a href="{u}" target="_blank" rel="noopener noreferrer">{icon(k, 14)}{esc(n)}</a>' for k, n, u in PERSONAL)
    return f"""<!DOCTYPE html>
<html lang="{lang.LANGS[L][1]}"{' dir="rtl"' if L in lang.RTL else ""}>
<head>
  <meta charset="UTF-8">
{first_visit()}{HEAD_GTAG}{robots}
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(tr(TITLE))}</title>
  <meta name="description" content="{esc(tr(DESC))}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="{url(L)}">
{alternates()}
  <link rel="icon" href="/favicon.png">
  <meta name="theme-color" content="#120f24">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Evenrift">
  <meta property="og:url" content="{url(L)}">
{og_locales()}
  <meta property="og:title" content="{esc(tr(TITLE))}">
  <meta property="og:description" content="{esc(tr(OG_DESC))}">
  <meta property="og:image" content="https://evenrift.com/og-image.jpg">
  <meta property="og:image:width" content="1080">
  <meta property="og:image:height" content="566">
  <meta property="og:image:alt" content="{esc(tr(OG_ALT))}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:creator" content="@jamesxujohnson">
  <meta name="twitter:title" content="{esc(tr(TITLE))}">
  <meta name="twitter:description" content="{esc(tr(OG_DESC))}">
  <meta name="twitter:image" content="https://evenrift.com/og-image.jpg">
  <meta name="twitter:image:alt" content="{esc(tr(OG_ALT))}">
  <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/pixelify-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
  {jsonld()}
  {MARK}
  <style>{CSS}{lang_css()}</style>
</head>
<body>
<a class="skip" href="#main">{tr('Skip to content')}</a>
<header class="hero" id="top">
  <video muted loop playsinline preload="none" aria-hidden="true" tabindex="-1"
    data-src="/hero-night-1920x900.mp4" data-poster="/hero-night-1920x900.jpg"
    data-src-small="/hero-night-960x450.mp4" data-poster-small="/hero-night-960x450.jpg"></video>
  <nav class="topnav" aria-label="{tr('Page sections')}">
    <a href="#latest">{tr('Latest')}</a><a href="#about">{tr('The game')}</a><a href="#made-by">{tr('About me')}</a><a href="#faq">{tr('FAQ')}</a>
    <a href="#notify" class="nav-cta">{tr('Get notified')}</a>
  </nav>
  <div class="in"><img class="logo px" src="/favicon.png" alt="" width="84" height="84"><h1>EVENRIFT</h1></div>
</header>

<main class="col" id="main">
  <p class="lede"><b>A hand-animated pixel RPG sidescroller.</b> Three siblings travel the fantasy world of Evenra in an old
    jeep, and Sil, the sister, has carried a strange amulet her whole life. Made by one person.</p>
  <div class="chips"><span class="chip">PC</span><span class="chip">{tr('Release date TBA')}</span>
    <button type="button" class="chip" id="no-ai-tag">{tr('No AI art or music')}</button></div>

  <section id="notify" class="primary" aria-labelledby="notify-h">
    <h2 id="notify-h">{icon('steam', 22)}{tr('Get the Steam launch alert')}</h2>
    <p class="why">{tr("Evenrift isn't on Steam yet. Leave your email and I'll tell you the moment you can wishlist it.")}</p>
    <!-- Newsletter signup: posts to the subscribe-newsletter Supabase function, which adds the
         address to the Evenrift Substack server-side. If that fails (Substack can ask for a
         captcha), the visitor gets Substack's own page with the email filled in. -->
    <form class="nl-form" id="nl-form" novalidate>
      <label for="nl-email" class="sr-only">{tr('Email address')}</label>
      <div class="form-row">
        <input type="email" id="nl-email" name="email" placeholder="you@email.com" autocomplete="email" required>
        <button type="submit" id="nl-btn">{tr('Notify me')}</button>
      </div>
      <p class="signup-status" id="nl-msg" role="status" aria-live="polite"></p>
    </form>
    <noscript><p class="fine"><a href="https://evenrift.substack.com/subscribe">{tr('Subscribe on Substack')}</a></p></noscript>
    <p class="fine">{tr("You'll get the Evenrift newsletter: dev updates and the launch news. Free.")}
      <a href="https://evenrift.substack.com/" target="_blank" rel="noreferrer">{tr('Unsubscribe any time.')}</a></p>
  </section>

  <section id="follow" aria-label="Follow Evenrift">
    <div class="links">{channels}</div>
    <div class="minis">{minis()}</div>
  </section>

  <section class="blk" id="latest" aria-labelledby="latest-h">
    <div class="label">{tr('Latest')}</div><h2 id="latest-h">{tr('New posts')}</h2>
    <div class="plist" id="latest-list" data-icon-youtube="{ICONS['youtube']}" data-icon-bluesky="{ICONS['bluesky']}">{static_posts()}</div>
    <a class="more" href="{YT}" target="_blank" rel="noopener noreferrer">{tr('See every video on YouTube →')}</a>
  </section>

  <section class="blk" id="about" aria-labelledby="about-h">
    <div class="label">{tr('The game')}</div><h2 id="about-h">Quick facts</h2>
    <dl class="facts">{facts()}</dl>
  </section>

  <section class="blk" id="made-by" aria-labelledby="made-by-h">
    <div class="label">{tr('Made by')}</div><h2 id="made-by-h">James Xu-Johnson</h2>
    <div class="me">
      <img src="/img/james.jpg" alt="James Xu-Johnson" width="96" height="96" loading="lazy" decoding="async">
      <div><p>{esc(tr(BIO)).replace('RPG Story Toolkit', f'<a href="{RPGST}" target="_blank" rel="noopener" style="color:var(--accent)">RPG Story Toolkit</a>', 1)}</p>
        <div class="acc">{personal}<a href="{ME}" target="_blank" rel="noopener">jamesxujohnson.com</a></div></div>
    </div>
  </section>

  <section class="blk" id="faq" aria-labelledby="faq-h">
    <div class="label">{tr('FAQ')}</div><h2 id="faq-h">{tr('Questions')}</h2>
    <div class="faq">{faq_html()}</div>
  </section>
</main>

<footer>
  <div class="fsoc">{fsoc}</div>
  <p>© 2026 Evenrift · {tr('Made by {name}').replace('{name}', f'<a href="{ME}" target="_blank" rel="noopener">James Xu-Johnson</a>')} · <a href="mailto:hello@evenrift.com">hello@evenrift.com</a> · <a href="/privacy.html">{tr('Privacy')}</a> · <button type="button" class="cookie-link" id="cookie-reopen">{tr('Cookies')}</button></p>
  <p>{tr('Story and data written in {name}').replace('{name}', f'<a href="{RPGST}" target="_blank" rel="noopener">RPG Story Toolkit</a>')}<span id="ph-live" hidden> · <a href="https://www.producthunt.com/posts/rpg-story-toolkit" target="_blank" rel="noopener">{tr('live on Product Hunt this week')}</a></span></p><script>(function(){{var n=Date.now();if(n>=Date.UTC(2027,0,5,8,1)&&n<Date.UTC(2027,0,12,8,0)){{var e=document.getElementById("ph-live");if(e)e.hidden=false;}}}})();</script>
  {lang_links("nav")}
</footer>

<div class="cookie-bar" id="cookie-bar" role="dialog" aria-live="polite" aria-label="{tr('Cookies')}">
  <p>{tr('We use Google Analytics to count visits and see which pages people actually read. No ads, nothing sold, and no tracking across other sites.')}</p>
  <div class="cookie-actions">
    <button type="button" id="cookie-no">{tr('No thanks')}</button>
    <button type="button" id="cookie-yes" class="cookie-yes">{tr('Allow')}</button>
  </div>
</div>
{body_js()}
</body>
</html>
"""


# ── The road version (the live home page since 23 Dec 2026) ──────────────────────────────────────
# James: "we should use the road theme for my evenrift.com website instead". The first screen becomes a drive through the
# game's own scenery with four stops. Since 31 Dec 2026 (James) the whole page is on the road, with nothing under it.
# Built from page() with checked replacements, so an edit to the copy above reaches both versions.
ROAD = os.path.join(HERE, 'road')
ROAD_STOPS = ['Start', 'Story', 'FAQ', 'About me']

def road_page():
    s = page()
    read = lambda f: open(os.path.join(ROAD, f), encoding='utf-8').read()
    _, s = cut(s, '<header class="hero" id="top">', '</header>')
    notify, s = cut(s, '<section id="notify"', '</section>')
    chips, s = cut(s, '<div class="chips">', '</div>')
    posts, s = cut(s, '<div class="plist"', '</div></a></div>')
    me, s = cut(s, '<div class="me">', '</div></div>\n    </div>')
    questions, s = cut(s, '<div class="faq">', '</details></div>')
    credit, s = cut(s, '<p>' + esc(tr('Story and data written in {name}')).split('{name}')[0], '</script>')
    # everything lives on the road, so nothing is left under it
    _, s = cut(s, '<main class="col" id="main">', '</footer>\n')
    # the old hero clip isn't on this page
    _, s = cut(s, '  // Hero clip: wide or tall file', '  })();\n')
    follow = ''.join(f'<a href="{u}" target="_blank" rel="noopener noreferrer" title="{esc(tr(n) if n == 'Newsletter' else n)}">{icon(k, 22)}<span><b>{esc(tr(n) if n == 'Newsletter' else n)}</b><small>{esc(tr(ROAD_SAY[k]))}</small></span></a>'
                     for k, n, u in [(c[0], c[1], c[4]) for c in CHANNELS] + [('reddit', 'Reddit', RD)])
    route = ''.join(f'<li><button type="button" data-stop="{n}">{esc(tr(n))}</button></li>' for n in ROAD_STOPS)
    arrow = lambda d: f'<svg width="22" height="22" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="{d}"/></svg>'
    drive = f"""<main id="main">
<div class="drive" id="drive" data-art="/road/">
  <div class="stage">
    <canvas aria-hidden="true"></canvas>
    <header id="top">
      <nav class="topnav" aria-label="{tr('Page sections')}">
        <a href="#top" class="home">evenrift</a>
        <button type="button" id="mute"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path class="wave" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/><path class="off" d="M17 9.5l5 5m0-5l-5 5"/></svg></button>
        <a href="#story" class="nav-hide">{tr('Story')}</a><a href="#faq">{tr('FAQ')}</a><a href="#made-by" class="nav-hide">{tr('About me')}</a>
        {lang_links("menu")}
        <a href="#notify" class="nav-cta">{tr('Get notified')}</a>
      </nav>
      <div class="still"></div>
    </header>
    <div class="stop two" data-view="notify follow">
      <div class="intro">
        <h1>EVENRIFT</h1>
        <p class="lede">{tr('<b>A hand-animated pixel RPG sidescroller</b> about three siblings and their old jeep. Made by one person.')}</p>
        {chips}
      </div>
      {notify}
      <section class="card" id="follow" aria-labelledby="follow-h">
        <h2 id="follow-h">{tr('Follow Evenrift')}</h2>
        <div class="follow">{follow}</div>
      </section>
    </div>
    <section class="stop" id="story" data-view="story about" aria-labelledby="story-h">
      <h2 id="story-h">{tr('The story')}</h2>
      <p class="say">{tr('Sil, her older brother and her younger sister travel the fantasy world of Evenra in an old jeep. Sil has carried a strange amulet her whole life.')}</p>
      <dl class="facts" id="about">{facts(('Genre', 'Inspired by'))}</dl>
    </section>
    <section class="stop wide" id="faq" data-view="faq" aria-labelledby="faq-h">
      <h2 id="faq-h">{tr('Questions')}</h2>
      {questions.replace('<details ', '<details name="faq" ')}
    </section>
    <div class="stop two" data-view="made-by latest">
      <section id="made-by" aria-labelledby="made-by-h">
        <h2 id="made-by-h">James Xu-Johnson</h2>
        {me}
      </section>
      <section class="card" id="latest" aria-labelledby="latest-h">
        <h2 id="latest-h">{tr('New posts')}</h2>
        {posts}
      </section>
    </div>
    <div class="route" role="group" aria-label="{tr('Drive the jeep')}">
      <button type="button" class="pedal" data-go="-1" aria-label="{tr('Drive back (left arrow key)')}">{arrow('M7 1h1v9h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h1v-1h1v-1h1v-1h1z')}</button>
      <ol>{route}</ol>
      <button type="button" class="pedal go" data-go="1" aria-label="{tr('Drive on (right arrow key)')}">{arrow('M4 1h-1v9h1v-1h1v-1h1v-1h1v-1h1v-1h-1v-1h-1v-1h-1v-1h-1z')}</button>
    </div>
    <footer>
      <p><span>© 2026 Evenrift</span><a href="mailto:hello@evenrift.com">hello@evenrift.com</a><a href="/privacy.html">{tr('Privacy')}</a><button type="button" class="cookie-link" id="cookie-reopen">{tr('Cookies')}</button></p>
      {credit}
    </footer>
  </div>
</div>
</main>
"""
    s = swap(s, '<div class="cookie-bar"', drive + '\n<div class="cookie-bar"')
    s = swap(s, '</style>\n</head>', read('road.css') + road_lang_css() + '</style>\n</head>')
    # sections on the road count as seen when the jeep gets there, not because they exist on the first screen
    s = swap(s, "var el = document.getElementById(id); if (el) io.observe(el);",
             "var el = document.getElementById(id); if (el && !(document.documentElement.classList.contains('road') && el.closest('.stage'))) io.observe(el);")
    # the "No AI art" chip drives to the FAQ
    s = swap(s, "      aiQ.scrollIntoView({ block: 'center' });\n",
             "      if (document.documentElement.classList.contains('road')) { ROAD.go('#faq', aiQ.querySelector('summary')); return; }\n      aiQ.scrollIntoView({ block: 'center' });\n")
    s = swap(s, 'all.slice(0, 4)', 'all.slice(0, 3)')
    s = swap(s, '<script>\n  // Consent bar.', '<script>\n' + road_js(read('road.js')) + '</script>\n<script>\n  // Consent bar.')
    for i in ('nl-form', 'follow', 'about', 'faq', 'made-by', 'latest', 'latest-list', 'cookie-reopen', 'ph-live'): assert s.count(f'id="{i}"') == 1, i
    return s

# One short line each: what you get there
ROAD_SAY = {'instagram': 'Short videos', 'tiktok': 'The same short videos', 'youtube': 'My channel: longer videos, dev logs',
            'discord': 'Chat with me and other players', 'substack': 'Dev journals and lore by email', 'reddit': 'Our subreddit'}

def road_preview():
    """One self-contained file for a private preview: art and fonts inside, no analytics, and the sign-up goes nowhere."""
    import base64, glob, re
    b64 = lambda p, t: f'data:{t};base64,' + base64.b64encode(open(p, 'rb').read()).decode()
    s = road_page()
    _, s = cut(s, '  <!-- Google tag (gtag.js) -->', "document.head.appendChild(g);\n    });\n  </script>")
    _, s = cut(s, '  <script>\n    (function () {\n      if (/bot', '</script>\n')
    s = re.sub(r'\s*<link rel="(preload|canonical|icon)"[^>]*>', '', s)
    s = re.sub(r'\s*<meta property="og:[^>]*>|\s*<meta name="twitter:[^>]*>', '', s)
    s = s.replace('<title>', '<meta name="robots" content="noindex">\n  <title>', 1)
    for f in ('inter-latin', 'pixelify-sans-latin'):
        s = swap(s, f'/fonts/{f}.woff2', b64(os.path.join(HERE, 'assets/fonts', f + '.woff2'), 'font/woff2'))
    s = s.replace('/road/still.png', b64(os.path.join(ROAD, 'art/still.png'), 'image/png'))
    s = s.replace('/img/james.jpg', b64(os.path.join(HERE, 'assets/img/james.jpg'), 'image/jpeg'))
    art = {os.path.basename(p)[:-4]: b64(p, 'image/png') for p in sorted(glob.glob(os.path.join(ROAD, 'art/*.png'))) if not p.endswith('still.png')}
    s = swap(s, '<script>\n// The drive on', f'<script>window.ROAD_ART = {json.dumps(art)};</script>\n<script>\n// The drive on')
    s = re.sub(r'<img class="th"[^>]*>', '', s)           # a preview can't load pictures or feeds from other sites
    s = swap(s, "bar.style.display = 'block'; }, 1200);", "}, 1200);")   # nothing is counted here, so no cookie question
    s = s.replace('</title>', '</title>\n  <meta name="claude:search" content="Private preview of a home page for Evenrift, a pixel art RPG. '
                  'You drive a jeep through the game\'s scenery with the arrow keys, two buttons or by scrolling, past four stops: sign-up and links, story, questions, and the person making it.">', 1)
    s = swap(s, "      btn.disabled = true;\n", "      say('info', 'This is a preview, so nothing was sent.'); return;\n      btn.disabled = true;\n")
    return s

def sitemap():
    """One entry per language, each naming all the others. go-live-road.sh puts the upload day where it says TODAY."""
    alts = ''.join(f'    <xhtml:link rel="alternate" hreflang="{c}" href="{url(c)}"/>\n' for c in lang.LANGS) + f'    <xhtml:link rel="alternate" hreflang="x-default" href="{url("en")}"/>\n'
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
            + ''.join(f'  <url>\n    <loc>{url(c)}</loc>\n    <lastmod>TODAY</lastmod>\n{alts}  </url>\n' for c in lang.LANGS) + '</urlset>\n')

if __name__ == '__main__':
    def write(to, s):
        os.makedirs(os.path.dirname(to), exist_ok=True)
        open(to, 'w', encoding='utf-8').write(s)
        print(os.path.relpath(to, HERE), len(s.encode('utf-8')), 'bytes')
    write(os.path.join(OUT, 'index.html'), page())
    if '--road' in sys.argv:   # the live site: see README, "The road"
        for L in lang.LANGS:
            write(os.path.join(OUT + '-road', path(L).strip('/'), 'index.html'), road_page())
        L = 'en'
        write(os.path.join(OUT + '-road', 'sitemap.xml'), sitemap())
        write(os.path.join(OUT + '-road', 'preview.html'), road_preview())
