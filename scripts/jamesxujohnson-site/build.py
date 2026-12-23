#!/usr/bin/env python3
"""Builds jamesxujohnson.com into ./site/ (static files for the SiteGround web root).

  python3 build.py            # writes site/
  python3 build.py --check    # build, then list the output with sizes

Source of truth for the site since 13 Dec 2026 (before that it lived only on the server).
English is at /, the other languages at /<lang>/ (strings in i18n.py). Never hand-edit site/.
Upload with upload.sh (see README.md); it never deletes server files.
"""
import hashlib, html, json, os, re, shutil, sys
from i18n import LANGS, LANG_NAMES, HTML_LANG, OG_LOCALE, RTL, T
from plain_text import P
from gear_data import GEAR_PATH, GEAR_LASTMOD, AMAZON_TAG, GEAR, G, SECTIONS, FAVOURITES, HOTSPOTS, HISTORY

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'site')
SITE = 'https://jamesxujohnson.com'
GA = 'G-8HWTVBXMNC'
CONSENT_KEY = 'jamesxujohnson_consent'   # same key as the old site, so earlier choices carry over
THEME_KEY = 'jxj_theme'
LANG_KEY = 'jxj_lang'
EMAIL = 'hello@evenrift.com'
YEAR = 2026
LASTMOD = '2026-12-23'
V = '20261213'  # cache-buster for CSS-referenced assets

URL = {
  'evenrift': 'https://evenrift.com/',
  'youtube': 'https://www.youtube.com/channel/UCiTKd2lKdDePRSkCI5q7zmA',
  'bluesky': 'https://bsky.app/profile/jamesxujohnson.com',
  'x': 'https://x.com/jamesxujohnson',
  'threads': 'https://www.threads.com/@jamesxujohnson',
  # Twitch and TikTok still use the old usernames until they're renamed
  # (TikTok -> @evenrift on 20 Dec 2026, Twitch -> jamesxujohnson on 19 Jan 2027).
  'twitch': 'https://www.twitch.tv/eveningado',
  'instagram': 'https://www.instagram.com/evenrift',
  'tiktok': 'https://www.tiktok.com/@evenrift',
  'discord': 'https://discord.gg/hb7t4BkZm9',
  'reddit': 'https://www.reddit.com/r/evenrift',
  'substack': 'https://evenrift.substack.com/',
  'linkedin': 'https://www.linkedin.com/in/jamesxujohnson',
  'github': 'https://github.com/jamesxujohnson',
  'itch': 'https://jamesxujohnson.itch.io/',
}
# Personal accounts only (the game's accounts belong to Evenrift, not to the person).
SAME_AS = [URL[k] for k in ('youtube', 'bluesky', 'x', 'threads', 'twitch', 'linkedin', 'github', 'itch')]


def rpgst_url(lang):
    return 'https://rpgstorytoolkit.com/' + ('' if lang == 'en' else lang + '/')


def page_url(lang, path=''):
    return SITE + '/' + ('' if lang == 'en' else lang + '/') + path


def esc(s):
    return html.escape(s, quote=True)


# ---------- icons ----------
def icon(name, size=18):
    s = open(os.path.join(HERE, 'assets', 'icons', name + '.svg')).read()
    s = re.sub(r'<title>.*?</title>', '', s)
    s = s.replace(' role="img"', '')
    return s.replace('<svg ', f'<svg class="ico" width="{size}" height="{size}" fill="currentColor" aria-hidden="true" focusable="false" ', 1)


OUT_ARROW = ('<svg class="ico chev flip" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
             'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7M8 7h9v9"/></svg>')
CTA_ARROW = ('<svg class="ico flip" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" '
             'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>')
SUN = ('<svg class="sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false">'
       '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>')
MOON = ('<svg class="moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
        '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>')
GLOBE = ('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">'
         '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>')

# ---------- styles ----------
FONTS_CSS = """
@font-face{font-family:'Fraunces';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/fraunces-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:'Inter';font-style:normal;font-weight:400 700;font-display:swap;src:url(/assets/fonts/inter-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
"""

BASE_CSS = FONTS_CSS + """
:root{color-scheme:dark;--ib-bg:#fffaf1;--ib-fg:#1f1b16;--bg:#16130f;--paper:#211d18;--paper2:#2a251f;--ink:#f3ece0;--text2:#c9beae;--text3:#a39886;--line:rgba(255,255,255,.11);--accent:#e8844c;--tip-bg:#f3ece0;--tip-fg:#16130f;--serif:'Fraunces',Georgia,'Times New Roman',serif;--sans:'Inter',system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans','Helvetica Neue',Arial,sans-serif}
html[data-theme=light]{color-scheme:light;--ib-bg:#1f1b16;--ib-fg:#fffaf1;--tip-bg:#1f1b16;--tip-fg:#fffaf1;--bg:#f5efe4;--paper:#fffaf1;--paper2:#f9f2e6;--ink:#1f1b16;--text2:#5a5147;--text3:#6f655a;--line:rgba(31,27,22,.13);--accent:#a83f12}
*{box-sizing:border-box;margin:0;padding:0}
html{background:var(--bg);color:var(--ink);font:16px/1.6 var(--sans);-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{min-height:100vh}
a{color:inherit;text-decoration:none}
.ico{display:block;flex:none}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:6px}
.skip{position:absolute;inset-inline-start:12px;top:-80px;z-index:100;background:var(--ink);color:var(--bg);padding:10px 16px;border-radius:8px;font-weight:600}
.skip:focus{top:12px}
.theme{position:absolute;top:16px;inset-inline-end:16px;z-index:20;width:42px;height:42px;border-radius:50%;border:1px solid var(--line);background:var(--paper);color:var(--ink);display:grid;place-items:center;cursor:pointer}
.theme:hover{background:var(--paper2)}
.theme .moon,html[data-theme=light] .theme .sun{display:none}
html[data-theme=light] .theme .moon{display:block}
[dir=rtl] .flip{transform:scaleX(-1)}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
"""

HOME_CSS = """
main{max-width:600px;margin:0 auto;padding:72px 20px 32px;text-align:center}
.photo{position:relative;width:104px;height:104px;margin:0 auto}
.photo .me{width:104px;height:104px;border-radius:50%;display:block;object-fit:cover;background:var(--paper)}
.photo .sil{position:absolute;inset-inline-end:-6px;bottom:-2px;width:38px;height:38px;border-radius:10px;border:3px solid var(--bg);background:var(--paper);image-rendering:pixelated}
h1{font:500 34px/1.15 var(--serif);letter-spacing:-.015em;margin:20px 0 8px}
.line{color:var(--text2);font-size:16px;max-width:400px;margin:0 auto;text-wrap:balance}
.links{margin-top:24px;text-align:start}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:6px}
.card{display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden;transition:transform .15s,border-color .15s}
.card:hover{transform:translateY(-2px);border-color:var(--text3)}
.card .th{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--paper2)}
.card .th.px{image-rendering:pixelated}
.card .cb{display:flex;flex-direction:column;gap:8px;padding:14px 16px 16px;flex:1}
.card .cn{display:flex;align-items:center;gap:10px;font-weight:600;font-size:17px;line-height:1.25}
.card .cn span{white-space:nowrap}
.card .ci{width:26px;height:26px;border-radius:6px;image-rendering:pixelated;flex:none}
.tag{margin-inline-start:auto;font:600 10px/1 var(--sans);letter-spacing:.06em;text-transform:uppercase;color:var(--accent);border:1px solid var(--accent);border-radius:99px;padding:5px 8px;white-space:nowrap}
.tag.ph{color:#ff6154;border-color:#ff6154}
.card .cd{color:var(--text2);font-size:14px;line-height:1.5}
.card .cta{margin-top:auto;display:inline-flex;align-items:center;gap:6px;color:var(--accent);font-weight:600;font-size:14px}
.gh{font:600 12px/1 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--text3);margin:22px 4px 8px}
[lang=zh-Hans] .gh,[lang=ja] .gh,[lang=hi] .gh,[lang=ar] .gh{letter-spacing:0;font-size:13px}
.rows{display:flex;flex-direction:column;gap:8px;list-style:none}
.l{display:flex;align-items:center;gap:14px;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding-inline:10px 16px;min-height:56px;transition:background .15s,border-color .15s}
a.l:hover{background:var(--paper2);border-color:var(--text3)}
.l .ib{width:36px;height:36px;border-radius:9px;display:grid;place-items:center;background:var(--ib-bg);color:var(--ib-fg);flex:none}
.l b{font-weight:600;flex:1;white-space:nowrap}
.l small{color:var(--text3);font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%}
.l .chev{color:var(--text3)}
.l-gear{min-height:84px;padding-inline-start:8px;border-color:color-mix(in srgb,var(--accent) 55%,transparent);background:linear-gradient(100deg,color-mix(in srgb,var(--accent) 16%,var(--paper)),var(--paper) 70%)}
a.l-gear:hover{border-color:var(--accent);background:linear-gradient(100deg,color-mix(in srgb,var(--accent) 24%,var(--paper2)),var(--paper2) 70%)}
.l-gear .gt{width:96px;height:68px;border-radius:8px;object-fit:cover;flex:none}
.l-gear b{font-size:17px}
.l-gear .chev{color:var(--accent);margin-inline-start:auto}
@media (max-width:560px){.l-gear small{display:none}.l-gear .gt{width:84px;height:60px}}
.l.off{position:relative;cursor:not-allowed;border-style:dashed}
.l.off .ib,.l.off b,.l.off small{opacity:.55}
.l.off .tip{position:absolute;inset-inline-end:12px;bottom:calc(100% + 8px);box-shadow:0 6px 20px rgba(0,0,0,.3);background:var(--tip-bg);color:var(--tip-fg);font-size:13px;font-weight:500;padding:6px 10px;border-radius:8px;white-space:nowrap;opacity:0;transition:opacity .15s;pointer-events:none}
.l.off:hover .tip,.l.off:focus .tip,.l.off.show .tip{opacity:1}
@media (max-width:560px){main{padding-top:64px}.cards{grid-template-columns:1fr}h1{font-size:30px}}
@media (max-width:360px){.l small{display:none}}
footer{margin-top:40px;font-size:13px;color:var(--text3);display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 14px}
footer a,footer button.lnk{color:inherit;text-decoration:underline;text-underline-offset:3px;background:none;border:0;font:inherit;cursor:pointer;padding:4px 0}
.lang{position:relative}
.lang summary{list-style:none;display:inline-flex;align-items:center;gap:6px;cursor:pointer;padding:4px 0}
.lang summary::-webkit-details-marker{display:none}
.lang ul{position:absolute;bottom:calc(100% + 6px);inset-inline-start:50%;transform:translateX(-50%);list-style:none;background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:6px;min-width:150px;box-shadow:0 12px 32px rgba(0,0,0,.3);z-index:10;text-align:start}
[dir=rtl] .lang ul{transform:translateX(50%)}
.lang li a{display:block;padding:7px 12px;border-radius:8px;text-decoration:none;color:var(--ink)}
.lang li a:hover,.lang li a[aria-current]{background:var(--paper2)}
.cookie{display:none;position:fixed;inset-inline:16px;bottom:16px;z-index:50;max-width:440px;margin-inline-start:auto;padding:16px 18px;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.35);text-align:start}
.cookie p{font-size:14px;color:var(--text2);margin-bottom:12px}
.cookie .acts{display:flex;gap:8px;justify-content:flex-end}
.cookie button{font:600 14px/1 var(--sans);padding:10px 16px;border-radius:99px;cursor:pointer;border:1px solid var(--line);background:transparent;color:var(--ink)}
.cookie button.yes{background:var(--ink);color:var(--bg);border-color:var(--ink)}
@media (max-width:560px){.cookie{inset-inline:10px;bottom:10px;padding:12px 14px}.cookie p{font-size:13px;margin-bottom:10px;line-height:1.45}.cookie button{padding:8px 14px;font-size:13px}}
"""

# ---------- scripts ----------
def head_boot(lang):
    """Runs before paint: theme (dark by default)."""
    return ("<script>(function(){var d=document.documentElement;try{if(localStorage.getItem('" + THEME_KEY + "')==='light')d.setAttribute('data-theme','light');}catch(e){}"
            "})();</script>")


def gtag_head():
    eea = ['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE','IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE','IS','LI','NO','GB','CH']
    return ("<script>"
            "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}"
            "(function(){var s=null;try{s=localStorage.getItem('" + CONSENT_KEY + "');}catch(e){}"
            # Consent Mode v2 by region: UK/EEA/Switzerland off until Allow; elsewhere on unless No thanks. Ads always denied.
            "gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500,region:" + json.dumps(eea) + "});"
            "gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});"
            "if(s==='granted'||s==='denied')gtag('consent','update',{analytics_storage:s});})();"
            "gtag('js',new Date());gtag('config','" + GA + "');"
            # Loaded after the page so a slow or blocked Google (e.g. mainland China) never holds it up.
            "window.addEventListener('load',function(){var g=document.createElement('script');g.async=true;"
            "g.src='https://www.googletagmanager.com/gtag/js?id=" + GA + "';document.head.appendChild(g);});"
            "</script>")


def body_script(t):
    return ("<script>(function(){"
            "var d=document.documentElement;"
            # theme toggle
            "var tb=document.getElementById('theme');"
            "function label(){var l=d.getAttribute('data-theme')==='light';tb.setAttribute('aria-label',l?" + json.dumps(t['to_dark']) + ":" + json.dumps(t['to_light']) + ");"
            "tb.title=tb.getAttribute('aria-label');var m=document.querySelector('meta[name=theme-color]');if(m)m.content=l?'#f5efe4':'#16130f';}"
            "label();tb.addEventListener('click',function(){var l=d.getAttribute('data-theme')!=='light';"
            "if(l)d.setAttribute('data-theme','light');else d.removeAttribute('data-theme');"
            "try{localStorage.setItem('" + THEME_KEY + "',l?'light':'dark');}catch(e){}label();"
            "if(typeof gtag==='function')gtag('event','theme_change',{theme:l?'light':'dark'});});"
            # language links remember the choice
            "document.querySelectorAll('[data-lang]').forEach(function(a){a.addEventListener('click',function(){try{localStorage.setItem('" + LANG_KEY + "',a.getAttribute('data-lang'));}catch(e){}});});"
            # Steam (disabled): tap shows the tooltip on touch screens
            "var pn=Date.now();if(pn>=Date.UTC(2027,0,5,8,1)&&pn<Date.UTC(2027,0,12,8,0))document.querySelectorAll('.tag[data-ph]').forEach(function(g){g.textContent=g.getAttribute('data-ph');g.classList.add('ph');});"
            "document.querySelectorAll('.l.off').forEach(function(r){r.addEventListener('click',function(){r.classList.add('show');setTimeout(function(){r.classList.remove('show');},1800);});});"
            # consent bar
            "var K='" + CONSENT_KEY + "',bar=document.getElementById('cookie');"
            "function choose(v){try{localStorage.setItem(K,v);}catch(e){}if(typeof gtag==='function'){gtag('consent','update',{analytics_storage:v});gtag('event','consent_choice',{choice:v});}bar.style.display='none';}"
            "document.getElementById('cookie-yes').addEventListener('click',function(){choose('granted');});"
            "document.getElementById('cookie-no').addEventListener('click',function(){choose('denied');});"
            "document.getElementById('cookie-open').addEventListener('click',function(){bar.style.display='block';document.getElementById('cookie-yes').focus();});"
            "var s=null;try{s=localStorage.getItem(K);}catch(e){}"
            "if(s!=='granted'&&s!=='denied')setTimeout(function(){bar.style.display='block';},1200);"
            # Click tracking: one delegated listener. Same event names as the old site, plus the section clicked from.
            "function ev(n,p){if(typeof gtag==='function')gtag('event',n,p||{});}"
            "document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a'):null;if(!a)return;"
            "var h=a.getAttribute('href')||'',lb=(a.getAttribute('data-name')||a.textContent||'').trim().slice(0,30),"
            "sc=a.closest('[data-sec]'),sec=sc?sc.getAttribute('data-sec'):'other';"
            "var host=(h.split('/')[2]||'').replace(/^www\\./,'');"
            "var gi=a.closest('[data-gear]');"
            "if(gi){ev('gear_click',{item:gi.getAttribute('data-gear'),store:gi.getAttribute('data-store'),section:sec});if(gi.getAttribute('data-store')!=='rpgst')return;}"
            "if(/^mailto:/.test(h))ev('contact_click',{section:sec});"
            "else if(host==='evenrift.com')ev('click_evenrift',{link_text:lb,section:sec});"
            "else if(host==='rpgstorytoolkit.com')ev('click_rpgst',{link_text:lb,section:sec});"
            "else if(/^https?:/.test(h)&&host!==location.host)ev('social_click',{network:host||'other',link_text:lb,section:sec});"
            "},true);"
            "})();</script>")


# ---------- page parts ----------
def lang_menu(lang, path=''):
    items = ''.join(
        f'<li><a href="/{"" if l == "en" else l + "/"}{path}" hreflang="{HTML_LANG[l]}" lang="{HTML_LANG[l]}" data-lang="{l}"'
        f'{" aria-current=\"page\"" if l == lang else ""}>{esc(LANG_NAMES[l])}</a></li>' for l in LANGS)
    return f'<details class="lang"><summary aria-label="{esc(T[lang]["lang"])}: {esc(LANG_NAMES[lang])}">{GLOBE}<span>{esc(LANG_NAMES[lang])}</span></summary><ul>{items}</ul></details>'


def alternates(path=''):
    out = ''.join(f'<link rel="alternate" hreflang="{HTML_LANG[l]}" href="{page_url(l, path)}">' for l in LANGS)
    return out + f'<link rel="alternate" hreflang="x-default" href="{page_url("en", path)}">'


def json_ld(lang):
    t = T[lang]
    data = {
        '@context': 'https://schema.org',
        '@graph': [
            {'@type': 'Person', '@id': SITE + '/#james', 'name': 'James Xu-Johnson', 'url': SITE + '/',
             'image': SITE + '/assets/img/james.jpg', 'jobTitle': 'Game developer',
             'description': MAG_DESC if lang == 'en' else P[lang]['desc'], 'knowsAbout': ['RPGs', 'game development', 'narrative design', 'animation'], 'sameAs': SAME_AS,
             'email': 'mailto:' + EMAIL},
            {'@type': 'ProfilePage', '@id': page_url(lang) + '#page', 'url': page_url(lang), 'name': MAG_TITLE if lang == 'en' else P[lang]['title'],
             'description': MAG_DESC if lang == 'en' else P[lang]['desc'], 'inLanguage': HTML_LANG[lang], 'mainEntity': {'@id': SITE + '/#james'},
             'dateModified': LASTMOD},
            {'@type': 'VideoGame', 'name': 'Evenrift', 'url': URL['evenrift'], 'author': {'@id': SITE + '/#james'},
             'description': T['en']['ev_desc']},
            {'@type': 'SoftwareApplication', 'name': 'RPG Story Toolkit', 'url': 'https://rpgstorytoolkit.com/',
             'applicationCategory': 'DesignApplication', 'operatingSystem': 'macOS, Windows, Web',
             'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'author': {'@id': SITE + '/#james'}},
        ]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '</script>'


def head(lang, title, desc, canonical, extra_css, robots='index, follow, max-image-preview:large', seo=True, path='', ld=None):
    t = T[lang]
    out = ['<!DOCTYPE html>',
           f'<html lang="{HTML_LANG[lang]}" dir="{"rtl" if lang in RTL else "ltr"}">',
           '<head><meta charset="utf-8">',
           '<meta name="viewport" content="width=device-width, initial-scale=1">',
           # Bing and Baidu read the language from here, not from hreflang
           f'<meta http-equiv="content-language" content="{HTML_LANG[lang]}">',
           head_boot(lang) if seo else head_boot('none'),
           gtag_head(),
           f'<title>{esc(title)}</title>',
           f'<meta name="description" content="{esc(desc)}">',
           f'<meta name="robots" content="{robots}">',
           '<meta name="referrer" content="strict-origin-when-cross-origin">',
           '<meta name="theme-color" content="#16130f">',
           '<meta name="color-scheme" content="dark light">',
           '<link rel="icon" href="/favicon.png" type="image/png">',
           '<link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">',
           '<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>',
           ]
    if seo:
        out += [f'<link rel="canonical" href="{canonical}">', alternates(path),
                '<meta property="og:type" content="profile">',
                '<meta property="profile:first_name" content="James"><meta property="profile:last_name" content="Xu-Johnson">',
                f'<meta property="og:site_name" content="James Xu-Johnson">',
                f'<meta property="og:title" content="{esc(title)}">',
                f'<meta property="og:description" content="{esc(desc)}">',
                f'<meta property="og:url" content="{canonical}">',
                f'<meta property="og:locale" content="{OG_LOCALE[lang]}">',
                ''.join(f'<meta property="og:locale:alternate" content="{OG_LOCALE[l]}">' for l in LANGS if l != lang),
                f'<meta property="og:image" content="{SITE}/assets/img/og.jpg">',
                '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
                '<meta property="og:image:alt" content="James Xu-Johnson: Evenrift and RPG Story Toolkit">',
                '<meta name="twitter:card" content="summary_large_image">',
                '<meta name="twitter:site" content="@jamesxujohnson"><meta name="twitter:creator" content="@jamesxujohnson">',
                f'<meta name="twitter:title" content="{esc(title)}">',
                f'<meta name="twitter:description" content="{esc(desc)}">',
                f'<meta name="twitter:image" content="{SITE}/assets/img/og.jpg">',
                '<link rel="me" href="https://bsky.app/profile/jamesxujohnson.com"><link rel="me" href="https://github.com/jamesxujohnson">',
                ld if ld is not None else json_ld(lang)]
    out.append(f'<style>{BASE_CSS}{extra_css}</style></head>')
    return '\n'.join(out)


def theme_btn(t):
    return f'<button class="theme" id="theme" type="button" aria-label="{esc(t["to_light"])}" title="{esc(t["to_light"])}">{SUN}{MOON}</button>'


def cookie_bar(t):
    return (f'<div class="cookie" id="cookie" role="region" aria-label="{esc(t["cookies"])}"><p>{esc(t["cookie"])} '
            f'<a href="/privacy.html" style="text-decoration:underline">{esc(t["privacy"])}</a></p>'
            f'<div class="acts"><button type="button" id="cookie-no">{esc(t["no"])}</button>'
            f'<button type="button" id="cookie-yes" class="yes">{esc(t["yes"])}</button></div></div>')


def footer(lang, path=''):
    t = T[lang]
    return (f'<footer><span>© {YEAR} James Xu-Johnson</span><a href="/privacy.html">{esc(t["privacy"])}</a>'
            f'<button type="button" class="lnk" id="cookie-open">{esc(t["cookies"])}</button>{lang_menu(lang, path)}</footer>')


# ---------- Gear I use (/gear/) ----------
def line_icon(paths, size=22):
    return (f'<svg class="ico" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{paths}</svg>')


GEAR_ICONS = {
  'laptop': '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M2 19h20"/>',
  'monitor': '<rect x="2.5" y="4" width="19" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>',
  'pen': '<path d="M15.5 4.5l4 4L9 19H5v-4z"/><path d="M13.5 6.5l4 4"/>',
  'keyboard': '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  'switch': '<rect x="5" y="9" width="14" height="10" rx="2"/><path d="M9 9V6h6v3M12 3v3"/>',
  'mouse': '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 7v4"/>',
  'camera': '<rect x="8" y="2" width="8" height="8" rx="4"/><circle cx="12" cy="6" r="1.6"/><rect x="9" y="11" width="6" height="11" rx="1.5"/>',
  'mic': '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',
  'code': '<path d="M8 8l-5 4 5 4M16 8l5 4-5 4M13.5 5l-3 14"/>',
  'grid': '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h4v4H7zM13 13h4v4h-4z"/>',
  'film': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M8 5l-2 4M13 5l-2 4M18 5l-2 4"/>',
  'play': '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 8.5v7l5.5-3.5z"/>',
  'remote': '<rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="14.5" r="3"/><path d="M10 6.5h.01M14 6.5h.01"/>',
  'desk': '<path d="M3 8h18M5 8v12M19 8v12M8 8V5h8v3"/><path d="M9 14h6"/>',
  'usb': '<rect x="7" y="3" width="10" height="7" rx="1.5"/><path d="M12 10v5M7 21v-3a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3M12 15v6"/>',
  'bottle': '<path d="M9 2h6v3H9zM8 5h8l1 3v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V8z"/><path d="M7 11h10"/>',
  'prompter': '<rect x="3" y="4" width="18" height="11" rx="1.5"/><path d="M7 8h10M7 11h6M12 15v3M8 21l4-3 4 3"/>',
  'bag': '<path d="M6 7a6 6 0 0 1 12 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M6 11h12M10 15h4"/>',
  'headphones': '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/>',
}
GEAR_HOME_ICON = line_icon('<rect x="2.5" y="4" width="19" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>', 20)
INFO_ICON = ('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">'
             '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg>')
IN_ARROW = ('<svg class="ico chev flip" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6"/></svg>')

GEAR_CSS = """
.gw{max-width:1000px;margin:0 auto;padding:0 24px;text-align:start}
.top{padding:22px 0 0}
.top a{display:inline-flex;align-items:center;gap:8px;font-weight:600;color:var(--text2)}
.top a:hover{color:var(--ink)}
.hd{padding:30px 0 4px}
.hd h1{margin:0 0 6px;font-size:44px}
.hd p{color:var(--text2);max-width:580px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0 4px}
.chip{border:1px solid var(--line);background:var(--paper);color:var(--text2);border-radius:99px;padding:9px 15px;font:600 14px/1 var(--sans);cursor:pointer}
.chip:hover{border-color:var(--text3)}
.chip[aria-pressed=true]{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.disc{font-size:12.5px;color:var(--text3);margin-top:12px;max-width:640px}
.hero{position:relative;margin:24px 0 0;display:grid;grid-template-columns:minmax(0,1fr) 270px;gap:16px;align-items:start}
.hero .ph{position:relative;border-radius:20px;overflow:hidden;border:1px solid var(--line);aspect-ratio:3/2;background:var(--paper)}
.hero .ph>img{width:100%;height:100%;object-fit:cover;object-position:50% 30%;display:block}
.hero .ph::after{content:"";position:absolute;inset:auto 0 0 0;height:30%;background:linear-gradient(transparent,rgba(10,8,6,.7));pointer-events:none}
.cap{position:absolute;inset-inline:22px;bottom:16px;z-index:2;display:flex;justify-content:space-between;align-items:flex-end;gap:12px;pointer-events:none}
.cap b{font:500 26px/1.15 var(--serif);color:#f3ece0}
.cap span{color:#d6ccbd;font-size:13px}
.dot{position:absolute;z-index:3;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:#f3ece0;color:#16130f;display:grid;place-items:center;font:700 13px/1 var(--sans);box-shadow:0 0 0 6px rgba(243,236,224,.22);transition:transform .15s}
.dot:hover,.dot:focus-visible{transform:scale(1.12)}
.dot .tt{position:absolute;bottom:40px;left:50%;transform:translateX(-50%);white-space:nowrap;background:#f3ece0;color:#16130f;font-weight:600;font-size:13px;padding:6px 10px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .15s}
.dot:hover .tt,.dot:focus-visible .tt{opacity:1}
.hist{position:relative;border-radius:14px;overflow:hidden}
.hist .st{position:relative;aspect-ratio:16/9}
.hist video,.hist .st img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.hist .st img{opacity:0;transition:opacity .8s}
.hist .st img.on{opacity:.72}
.hist .hl{position:absolute;left:0;right:0;bottom:0;padding:22px 12px 9px;background:linear-gradient(transparent,rgba(0,0,0,.6));color:#fff;font-size:13px;font-weight:600;text-shadow:0 1px 3px rgba(0,0,0,.6)}
h2.sh{font:500 26px/1.2 var(--serif);margin:44px 0 4px}
p.ss{color:var(--text3);font-size:14px;margin-bottom:16px}
.feat{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.pc{display:flex;flex-direction:column;background:var(--paper);border:1px solid var(--line);border-radius:16px;overflow:hidden;transition:transform .15s,border-color .15s;scroll-margin-top:20px}
.pc:hover{transform:translateY(-3px);border-color:var(--text3)}
.pc:target{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
.pc .im{position:relative;aspect-ratio:4/3;display:grid;place-items:center;color:var(--ink);background:linear-gradient(160deg,var(--paper2),var(--bg))}
.feat .pc .im{aspect-ratio:16/10}
.pc .im .ico{width:52px;height:52px;opacity:.85}
.feat .pc .im .ico{width:70px;height:70px}
.pc .im .app{width:60px;height:60px;image-rendering:pixelated;border-radius:14px}
.pc .bd{display:flex;flex-direction:column;gap:6px;padding:14px 16px 16px;flex:1}
.pc .k{font:600 11px/1 var(--sans);letter-spacing:.08em;text-transform:uppercase;color:var(--text3)}
[lang=zh-Hans] .pc .k,[lang=ja] .pc .k,[lang=hi] .pc .k,[lang=ar] .pc .k{letter-spacing:0}
.pc b{font-size:16px;line-height:1.3;font-weight:600}
.feat .pc b{font-size:18px}
.pc .nt{color:var(--text2);font-size:14px;line-height:1.45}
.pc .btn{margin-top:auto;display:flex;align-items:center;justify-content:center;gap:8px;padding:10px 12px;border-radius:10px;font-weight:600;font-size:14px;background:var(--ink);color:var(--bg)}
.pc .btn.alt{background:transparent;color:var(--ink);border:1px solid var(--line)}
.pc.mine{border-color:var(--accent)}
.badge{position:absolute;top:12px;inset-inline-start:12px;background:var(--accent);color:#16130f;font:700 11px/1 var(--sans);letter-spacing:.03em;padding:6px 9px;border-radius:99px}
html[data-theme=light] .badge{color:#fffaf1}
.gw[data-f]:not([data-f=all]) .fav-block{display:none}
.gw[data-f=all] .pc.is-fav{display:none}
.grid .pc[hidden]{display:none}
footer{margin-top:56px}
@media (max-width:900px){.hero{grid-template-columns:1fr}.hist{max-width:420px}.grid{grid-template-columns:repeat(3,1fr)}.feat{grid-template-columns:repeat(2,1fr)}}
@media (max-width:720px){.gw{padding:0 16px}.hd h1{font-size:34px}.feat{grid-template-columns:repeat(2,1fr);gap:10px}.feat .pc b{font-size:16px}.grid{grid-template-columns:repeat(2,1fr);gap:10px}
 .hero .ph{aspect-ratio:4/3}.hero .dot{top:var(--y)!important}.dot{width:26px;height:26px;margin:-13px 0 0 -13px}.cap b{font-size:21px}.cap span{display:none}
 .hist{max-width:none}.pc .bd{padding:12px}.pc .nt{font-size:13px}}
@media (prefers-reduced-motion:reduce){.hist .st img{transition:none}}
"""


def amazon_url(words, asin):
    from urllib.parse import quote_plus
    url = f'https://www.amazon.com/dp/{asin}' if asin else 'https://www.amazon.com/s?k=' + quote_plus(words)
    if AMAZON_TAG:
        url += ('&' if '?' in url else '?') + 'tag=' + AMAZON_TAG
    return url


def gear_link(lang, item):
    """href, rel, button text, button is secondary"""
    g, t = G[lang], T[lang]
    s_, key, name, ico, store, target, asin = item
    if store == 'amazon':
        return amazon_url(target, asin), ('sponsored noopener' if AMAZON_TAG else 'noopener'), g['buy'], False
    if store == 'rpgst':
        return rpgst_url(lang) + '?ref=8UVNVJ6F', 'noopener', t['rp_cta'], False
    return target, 'noopener', store, True


def gear_card(lang, item, badge='', fav=False, hidden_fav=False):
    g = G[lang]
    s_, key, name, ico, store, target, asin = item
    href, rel, btn, alt = gear_link(lang, item)
    pic = (f'<img class="app" src="/assets/img/{ico[4:]}" alt="" width="60" height="60">' if ico.startswith('img:')
           else line_icon(GEAR_ICONS[ico], 52))
    cls = 'pc' + (' mine' if store == 'rpgst' else '') + (' is-fav' if hidden_fav else '')
    sec_label = {'soft': g['soft'], 'desk': g['desk'], 'film': g['film']}[s_]
    idattr = '' if fav else f' id="g-{key}"'
    return (f'<a class="{cls}"{idattr} href="{esc(href)}" target="_blank" rel="{rel}" data-gear="{key}" data-store="{esc(store)}" data-s="{s_}" data-name="{esc(name)}">'
            f'<span class="im">{pic}{f"<span class=badge>{esc(badge)}</span>" if badge else ""}</span>'
            f'<span class="bd"><span class="k">{esc(sec_label)}</span><b dir="ltr">{esc(name)}</b><span class="nt">{esc(g["n_" + key])}</span>'
            f'<span class="btn{" alt" if alt else ""}">{esc(btn)} {OUT_ARROW}</span></span></a>')


def gear_script(lang):
    g = G[lang]
    return ("<script>(function(){"
            # filter chips
            "var w=document.querySelector('.gw');document.querySelectorAll('.chip').forEach(function(c){c.addEventListener('click',function(){"
            "var f=c.getAttribute('data-f');w.setAttribute('data-f',f);"
            "document.querySelectorAll('.chip').forEach(function(o){o.setAttribute('aria-pressed',o===c?'true':'false');});"
            "document.querySelectorAll('.grid .pc').forEach(function(p){p.hidden=!(f==='all'||p.getAttribute('data-s')===f);});"
            "if(typeof gtag==='function')gtag('event','gear_filter',{filter:f});});});"
            # desk history: photos fade over the video, one every 2.4 s
            "var h=document.querySelector('.hist');if(!h)return;var ims=h.querySelectorAll('.st img'),v=h.querySelector('video'),"
            "yr=h.querySelector('.hl .yr'),i=-1,tm=null,rm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;"
            "function show(n){ims.forEach(function(m,k){m.classList.toggle('on',k===n);});if(yr&&ims[n])yr.textContent=ims[n].getAttribute('data-y');}"
            "function step(){i=(i+1)%ims.length;show(i);}"
            "function play(){try{v.play();}catch(e){}if(!tm){step();tm=setInterval(step,2400);}}"
            "function stop(){v.pause();clearInterval(tm);tm=null;}"
            "if(rm){i=ims.length-1;show(i);}"
            "else if('IntersectionObserver' in window){new IntersectionObserver(function(es){es.forEach(function(e){e.isIntersecting?play():stop();});}).observe(h);}"
            "else play();"
            "})();</script>")


def gear(lang):
    t, g = T[lang], G[lang]
    by = {it[1]: it for it in GEAR}
    fav_keys = [k for k, _ in FAVOURITES]
    feat = ''.join(gear_card(lang, by[k], g[b], fav=True) for k, b in FAVOURITES)
    grid = ''.join(gear_card(lang, it, hidden_fav=it[1] in fav_keys) for sec in SECTIONS for it in GEAR if it[0] == sec)
    chips = ''.join(f'<button type="button" class="chip" data-f="{f}" aria-pressed="{"true" if f == "all" else "false"}">{esc(lab)}</button>'
                    for f, lab in (('all', g['all_']), ('soft', g['soft']), ('desk', g['desk']), ('film', g['film'])))
    disc = (f'<p class="disc">{esc(g["disc"])} {esc(g["disc_amazon"])}</p>' if AMAZON_TAG else '')
    def dot_attrs(k):
        href, rel, _, _ = gear_link(lang, by[k])
        return f'href="{esc(href)}" target="_blank" rel="{rel}" data-gear="{k}" data-store="{esc(by[k][4])}"'
    dots = ''.join(f'<a class="dot" {dot_attrs(k)} style="left:{x}%;--y:{y}%;top:calc(var(--y) * 1.125 - 3.75%)" aria-label="{esc(by[k][2])}">{n}<span class="tt" dir="ltr">{esc(by[k][2])}</span></a>'
                   for n, (k, x, y) in enumerate(HOTSPOTS, 1))
    hist_imgs = ''.join(f'<img src="/assets/img/gear/h-{f}.webp" data-y="{y}" alt="" width="640" height="360" loading="lazy" decoding="async">' for f, y in HISTORY)
    hist = (f'<div class="hist" role="group" aria-label="{esc(g["history"])}"><div class="st">'
            f'<video src="/assets/img/gear/desk-history.mp4" poster="/assets/img/gear/desk-history.webp" muted loop playsinline preload="metadata" aria-hidden="true"></video>{hist_imgs}<span class="hl">{esc(g["history"])} · <span class="yr">{HISTORY[-1][1]}</span></span></div>'
            '</div>')
    home_href = '/' + ('' if lang == 'en' else lang + '/')
    url = page_url(lang, GEAR_PATH)
    ld = '<script type="application/ld+json">' + json.dumps({
        '@context': 'https://schema.org', '@type': 'CollectionPage', 'url': url, 'name': g['h1'],
        'description': g['desc'], 'inLanguage': HTML_LANG[lang], 'dateModified': GEAR_LASTMOD,
        'image': SITE + '/assets/img/gear/desk-2026.webp',
        'author': {'@type': 'Person', '@id': SITE + '/#james', 'name': 'James Xu-Johnson', 'url': SITE + '/'},
        'mainEntity': {'@type': 'ItemList', 'itemListElement': [
            {'@type': 'ListItem', 'position': i + 1, 'name': it[2]} for i, it in enumerate(GEAR)]},
    }, ensure_ascii=False, separators=(',', ':')) + '</script>'
    back = ('<svg class="flip" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" '
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>')
    body = (f'<body><a class="skip" href="#links">{esc(t["skip"])}</a>{theme_btn(t)}'
            f'<div class="gw" data-f="all"><div class="top"><a href="{home_href}">{back}{esc(g["back"])}</a></div>'
            f'<header class="hd"><h1>{esc(g["h1"])}</h1><p>{esc(g["intro"])}</p>'
            f'<div class="chips" role="group" aria-label="{esc(g["h1"])}">{chips}</div>{disc}</header>'
            f'<div class="fav-block"><div class="hero"><div class="ph"><img src="/assets/img/gear/desk-2026.webp" alt="{esc(g["my_desk"])}" width="1600" height="1200" fetchpriority="high">'
            f'{dots}<div class="cap"><b>{esc(g["my_desk"])}</b><span>{esc(g["desk_hint"])}</span></div></div>{hist}</div>'
            f'<section data-sec="gear-fav"><h2 class="sh">{esc(g["fav"])}</h2><p class="ss">{esc(g["fav_sub"])}</p><div class="feat">{feat}</div></section>'
            f'<h2 class="sh">{esc(g["more"])}</h2><p class="ss">{esc(g["more_sub"])}</p></div>'
            f'<section data-sec="gear-all" id="links" tabindex="-1"><div class="grid">{grid}</div></section>'
            f'{footer(lang, GEAR_PATH)}</div>{cookie_bar(t)}{body_script(t)}{gear_script(lang)}</body></html>')
    return head(lang, g['title'], g['desc'], url, HOME_CSS + GEAR_CSS, path=GEAR_PATH, ld=ld) + body


# ---------- the magazine (English home, since 23 Dec 2026) ----------
# mag/ holds the pages and scripts, mag/art/ the pictures. They are served from one folder whose name
# carries a hash of its contents, so browsers can keep them for a month and still get every update.
MAG = os.path.join(HERE, 'mag')
MAG_TITLE = 'James Xu-Johnson · solo game developer and RPG reviews'
MAG_DESC = ('James Xu-Johnson is a solo game developer making Evenrift, a hand-animated pixel RPG, and RPG Story Toolkit. '
            'Read his RPG reviews in a 3D magazine.')
PLACES = {  # path: (source, place, title, description)
  '': ('world.html', '', MAG_TITLE, MAG_DESC),
  'map/': ('map.html', 'map', 'My influences · James Xu-Johnson', 'The games and films behind Evenrift, on one map: Shadow of the Colossus, ICO, Final Fantasy VII, Monster Hunter and the reasons they connect.'),
}


def mag_script(name):
    s = open(os.path.join(MAG, name), encoding='utf-8').read()
    if name == 'ui.js':
        s = s.replace('/*HINTS*/', json.dumps({l: P[l]['hint'] for l in LANGS if l != 'en'}, ensure_ascii=False)[1:-1])
        links = {**URL, 'rpgst': 'https://rpgstorytoolkit.com/?ref=8UVNVJ6F', 'email': 'mailto:' + EMAIL}
        s = s.replace('/*LINKS*/', json.dumps(links)[1:-1]).replace('/*LANGS*/', json.dumps([[l, LANG_NAMES[l]] for l in LANGS if l != 'en'], ensure_ascii=False)[1:-1])
    return s


def mag_files():
    out = {n: mag_script(n).encode() for n in sorted(os.listdir(MAG)) if n.endswith(('.js', '.css'))}
    for n in sorted(os.listdir(os.path.join(MAG, 'art'))):
        out[n] = open(os.path.join(MAG, 'art', n), 'rb').read()
    return out


def mag_dir():
    h = hashlib.sha256()
    for n, b in mag_files().items():
        h.update(n.encode() + b)
    return 'assets/mag-' + h.hexdigest()[:8] + '/'


# Runs first on the home page: visitors on a slow connection, saving data, or on a device that can't draw 3D quickly
# get the plain pages at once, before any of the 3D is downloaded. Someone who picked a place, or follows a link to
# one, always gets it. Search engines get the page they asked for. PLAIN() is also called when loading drags on (world.html).
PLAIN_FIRST = """<script>(function(){try{var w=window,n=navigator,L=localStorage,q=new URLSearchParams(location.search),s=L.getItem('jxj_place'),c=n.connection||{},why='';
if(q.get('place')||(s&&s!=='read')||/bot|crawl|spider|slurp|preview|lighthouse/i.test(n.userAgent))return;
w.PLAIN=function(y){var g=L.getItem('jxj_lang')||(n.languages||[n.language]).map(function(l){return l.slice(0,2)}).filter(function(l){return LANGS.indexOf(l)>=0})[0];
try{if(y)sessionStorage.setItem('jxj_auto',y);if(document.referrer)sessionStorage.setItem('jxj_ref',document.referrer)}catch(e){}
location.replace((g&&g!=='en'&&LANGS.indexOf(g)>=0?'/'+g+'/':'/read/')+location.search)};
if(s==='read')return w.PLAIN('');
if(c.saveData)why='save_data';else if(/2g|3g/.test(c.effectiveType||'')||(c.downlink&&c.downlink<1.5))why='slow_connection';else if(n.deviceMemory&&n.deviceMemory<=2||n.hardwareConcurrency&&n.hardwareConcurrency<=2)why='weak_device';
else{var x=document.createElement('canvas').getContext('webgl',{failIfMajorPerformanceCaveat:true});if(!x)why='no_3d';else{x=x.getExtension('WEBGL_lose_context');x&&x.loseContext()}}
if(why)w.PLAIN(why)}catch(e){}})()</script>""".replace('LANGS', json.dumps(LANGS))


def mag_head(lang, title, desc, canonical, ld=None):
    top = head(lang, title, desc, canonical, '', seo=True, ld=ld).replace(head_boot(lang), '', 1)
    top = top.replace('/assets/img/og.jpg', '/assets/img/og-rpg-picks.jpg').replace('James Xu-Johnson: Evenrift and RPG Story Toolkit', 'A magazine called RPG Picks on the seat of an empty train crossing the sea at dusk')
    top = re.sub(r'<style>.*?</style></head>$', '', top, flags=re.S)  # these pages have their own look
    return top.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1">' + f'<base href="/{mag_dir()}">', 1)


def mag_source(name):
    style, body = open(os.path.join(MAG, name), encoding='utf-8').read().split('</style>', 1)
    return style + '</style></head>', body.replace('<body>', '').replace('</body></html>', '').strip()


def mag_page(path):
    """A 3D or drawn place."""
    src, place, title, desc = PLACES[path]
    t = P['en']
    own = path == 'map/'  # the influences map is a page of its own
    top = mag_head('en', title, desc, SITE + '/' + (path if own else ''))
    if own:
        top = top.replace(alternates(''), '', 1)
    if path == '':
        top = top.replace('<base ', PLAIN_FIRST + '<base ', 1)
    top += '<link rel="preload" href="/assets/fonts/fraunces-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="ui.css">'
    style, body = mag_source(src)
    known = f'<script>window.PLACE={json.dumps(place)}</script>' if place else ''
    # The same words as text, for screen readers, search engines, AI assistants and browsers without scripts
    words = (f'<h1>{esc(MAG_TITLE)}</h1><p>{esc(t["me1"])} {esc(t["me2"])} {esc(t["me3"])}</p>'
             f'<h2>Game reviews</h2><ul><li><a href="/read/#shadow-of-the-colossus">{esc(t["sotc_h"])}</a></li>'
             f'<li><a href="/read/#final-fantasy-vii">{esc(t["ff7_h"])}</a></li>'
             f'<li><a href="/read/#play-next">{esc(t["three"])}: Monster Hunter, Final Fantasy XII and Crisis Core</a></li><li><a href="/map/">{esc(t["influences"])}: the games and films behind Evenrift</a></li></ul>'
             f'<h2>What I make</h2><p><a href="https://evenrift.com/">Evenrift</a>: {esc(T["en"]["ev_desc"])} <a href="https://rpgstorytoolkit.com/?ref=8UVNVJ6F">RPG Story Toolkit</a>: {esc(T["en"]["rp_desc"])}</p>')
    if own:  # the visible heading is the h1 here, and the map itself is a drawing: write out what is on it
        stars = re.findall(r"\{t:'(.*?)',i:.*?q:'(.*?)'\}", body)
        words = '<h2>On the map</h2><ul>' + ''.join(f'<li>{esc(n)}: {esc(q)}</li>' for n, q in stars) + '</ul>' + words.replace('<h1>', '<h2>').replace('</h1>', '</h2>')
    extra = (f'<a class="skip" href="/read/">Read it as an ordinary page</a><div class="sr">{words}</div>'
             f'<noscript><style>#ld{{display:none}}.sr{{position:relative;z-index:50;width:auto;height:auto;max-width:560px;margin:15vh auto;padding:0 24px;clip-path:none;white-space:normal;font-size:19px}}</style></noscript>')
    return top + style + '<body>' + known + extra + '\n' + body + '\n</body></html>\n'


def reviews_ld(lang, url):
    """The plain magazine for search engines and AI assistants: who wrote it, and each review with its game."""
    t, me = P[lang], {'@id': SITE + '/#james'}
    base = json.loads(json_ld(lang)[len('<script type="application/ld+json">'):-len('</script>')])
    page = {'@type': 'CollectionPage', '@id': url + '#page', 'url': url, 'name': t['title'], 'description': t['desc'], 'inLanguage': HTML_LANG[lang],
            'author': me, 'publisher': me, 'about': me, 'datePublished': '2026-12-23', 'dateModified': LASTMOD, 'image': SITE + '/assets/img/og-rpg-picks.jpg', 'hasPart': []}
    for anchor, name, wiki, head_, words in (('shadow-of-the-colossus', 'Shadow of the Colossus', 'Shadow_of_the_Colossus', t['sotc_h'], t['sotc1'] + ' ' + t['sotc2']),
                                             ('final-fantasy-vii', 'Final Fantasy VII', 'Final_Fantasy_VII', t['ff7_h'], t['ff7_p'])):
        page['hasPart'].append({'@type': 'Review', '@id': url + '#' + anchor, 'url': url + '#' + anchor, 'name': head_, 'reviewBody': words, 'inLanguage': HTML_LANG[lang],
                                'author': me, 'publisher': me, 'datePublished': '2026-12-23',
                                'itemReviewed': {'@type': 'VideoGame', 'name': name, 'sameAs': 'https://en.wikipedia.org/wiki/' + wiki}})
    base['@graph'] = [g for g in base['@graph'] if g['@type'] != 'ProfilePage'] + [page]
    return '<script type="application/ld+json">' + json.dumps(base, ensure_ascii=False, separators=(',', ':')) + '</script>'


def plain_page(lang):
    """The magazine as one fast page: /read/ in English, the home page of every other language."""
    t = P[lang]
    url = page_url(lang, 'read/' if lang == 'en' else '')
    top = mag_head(lang, t['title'], t['desc'], url, reviews_ld(lang, url)).replace('og:type" content="profile"', 'og:type" content="website"', 1)
    top = re.sub(r'<meta property="profile:first_name".*?\n', '', top)
    if lang == 'en':
        top = top.replace(alternates(''), '', 1)  # the 3D home page is the English one the other languages point to
    top = top.replace('<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>', '<link rel="preload" href="display.woff2" as="font" type="font/woff2" crossorigin>', 1)
    top = top.replace('name="theme-color" content="#16130f"', 'name="theme-color" content="#c9c39b"').replace('name="color-scheme" content="dark light"', 'name="color-scheme" content="light"')
    # sent here by PLAIN_FIRST: count the site the visitor really came from
    top = top.replace("gtag('config'", "try{var r=sessionStorage.getItem('jxj_ref');if(r){gtag('set',{page_referrer:r});sessionStorage.removeItem('jxj_ref')}}catch(e){}gtag('config'", 1)
    style, body = mag_source('read.html')
    body = re.sub(r'\{\{(\w+)\}\}', lambda m: esc(t[m[1]].replace('Xu-Johnson', 'Xu\u2011Johnson') if m[1] == 'by' else t[m[1]]), body)
    gear = '/' + ('' if lang == 'en' else lang + '/') + GEAR_PATH
    link = lambda n, u: f'<a href="{esc(u)}"{" target=" + chr(34) + "_blank" + chr(34) + " rel=" + chr(34) + "me noopener" + chr(34) if u.startswith("https") else ""} data-sec="read">{esc(n)}</a>'
    links = ''.join(f'<div><h3>{esc(h)}</h3>{"".join(link(*x) for x in xs)}</div>' for h, xs in [
        ('James', [('YouTube', URL['youtube']), ('Bluesky', URL['bluesky']), ('X', URL['x']), ('Threads', URL['threads']), ('Twitch', URL['twitch']), ('LinkedIn', URL['linkedin'])]),
        ('Evenrift', [('evenrift.com', URL['evenrift']), (t['news'], URL['substack']), ('Instagram', URL['instagram']), ('TikTok', URL['tiktok']), ('Discord', URL['discord']), ('Reddit', URL['reddit'])]),
        (T[lang]['elsewhere'], [('RPG Story Toolkit', rpgst_url(lang) + '?ref=8UVNVJ6F'), ('itch.io', URL['itch']), ('GitHub', URL['github']), (t['influences'], '/map/'), (t['gear'], gear), (t['mail'], 'mailto:' + EMAIL)])])
    langs = ''.join(f'<a href="/{"read" if l == "en" else l}/" hreflang="{HTML_LANG[l]}" lang="{HTML_LANG[l]}" data-lang="{l}"{" aria-current=" + chr(34) + "page" + chr(34) if l == lang else ""}>{esc(LANG_NAMES[l])}</a>' for l in LANGS)
    body = body.replace('<!--LINKS-->', f'<nav class="fl" aria-label="{esc(t["links"])}">{links}</nav><div class="lg">{langs}<a href="/privacy.html">{esc(T[lang]["privacy"])}</a><button data-cookies>{esc(T[lang]["cookies"])}</button></div>')
    if lang != 'en':
        tx = {**{k: t[k] for k in ('bad', 'wait', 'done', 'more', 'finish')}, 'ck': T[lang]['cookie'], 'privacy': T[lang]['privacy'], 'yes': T[lang]['yes'], 'no': T[lang]['no'], 'cookies': T[lang]['cookies']}
        body = body.replace("<script>const here='read'", f"<script>window.TX={json.dumps(tx, ensure_ascii=False)};const here='read'", 1)
    return top + style + '<body>' + body + '\n</body></html>\n'


def not_found():
    t = T['en']
    css = HOME_CSS + ".nf{padding-top:16vh}.nf p{color:var(--text2);margin:0 auto 24px;max-width:380px}.btn{display:inline-block;background:var(--ink);color:var(--bg);padding:12px 20px;border-radius:99px;font-weight:600}"
    body = (f'<body>{theme_btn(t)}<main class="nf"><div class="photo"><img class="me" src="/assets/img/james.jpg" alt="" width="104" height="104">'
            f'<img class="sil" src="/assets/img/sil.png" alt="" width="38" height="38"></div>'
            f'<h1>{esc(t["nf_title"])}</h1><p>{esc(t["nf_text"])}</p><a class="btn" href="/">{esc(t["nf_btn"])}</a>'
            f'{footer("en")}</main>{cookie_bar(t)}{body_script(t)}</body></html>')
    return head('en', t['nf_title'] + ' · James Xu-Johnson', t['nf_text'], SITE + '/404.html', css, robots='noindex', seo=False) + body


def privacy():
    t = T['en']
    css = """
.top{border-bottom:1px solid var(--line);padding:18px 20px}.top div,.doc{max-width:680px;margin:0 auto}
.top a{font-weight:600}.doc{padding:48px 20px 72px;color:var(--text2);line-height:1.7}
.doc h1{font:500 36px/1.15 var(--serif);color:var(--ink);margin-bottom:6px}.doc h2{font:600 19px/1.3 var(--sans);color:var(--ink);margin:30px 0 8px}
.doc p,.doc li{margin-bottom:12px}.doc ul{padding-inline-start:22px}.doc a{color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.doc code{font-size:.9em;background:var(--paper);border:1px solid var(--line);border-radius:5px;padding:1px 5px;color:var(--ink)}
.upd{color:var(--text3);font-size:14px;margin-bottom:24px}
.doc button{background:none;border:1px solid var(--accent);color:var(--accent);padding:8px 14px;border-radius:99px;font:600 14px/1 var(--sans);cursor:pointer;margin:4px 8px 4px 0}
.doc button:hover{background:var(--accent);color:var(--bg)}#choice{color:var(--text3);font-size:14px}
.pf{border-top:1px solid var(--line);padding:24px 20px;text-align:center;color:var(--text3);font-size:13px}.pf a{text-decoration:underline}
"""
    e = f'<a href="mailto:{EMAIL}">{EMAIL}</a>'
    body = f"""<body>{theme_btn(t)}<header class="top"><div><a href="/">&larr; James Xu-Johnson</a></div></header>
<main class="doc">
<h1>Privacy</h1>
<p class="upd">Last updated: 23 December 2026</p>
<p>jamesxujohnson.com is the personal site of James Xu-Johnson, a solo game developer. It's a magazine of RPG reviews, in eight languages. This page explains what it collects. Questions: {e}.</p>
<h2>Analytics</h2>
<p>We use Google Analytics 4 to count visits and see which links get clicked. If you're in the UK, the EU/EEA or Switzerland, it runs in a cookieless mode until you accept: it still receives a basic page view, but no cookie is stored and you aren't recognised next time. Everywhere else it sets its usual cookies (<code>_ga</code> and <code>_ga_*</code>) by default so repeat visits can be counted, and you can switch them off with No thanks in the banner or Decline below. Google keeps this data for 14 months. Advertising features are always off, and nothing you type or any personal detail is sent to analytics.</p>
<h2>The newsletter</h2>
<p>If you subscribe, your email address goes through our sign-up function (hosted by Supabase) to Substack, which sends the Evenrift newsletter and keeps the list. We don't store the address anywhere else or use it for anything else. Every email has an unsubscribe link.</p>
<h2>Saved in your browser</h2>
<p>The site saves a few small settings in your browser's local storage. They never leave your device:</p>
<ul><li><code>{CONSENT_KEY}</code>: your analytics choice, so the banner doesn't keep asking.</li>
<li><code>{THEME_KEY}</code>: light or dark mode, if you switch.</li>
<li><code>{LANG_KEY}</code>: the language you picked.</li>
<li><code>jxj_auto</code> and <code>jxj_ref</code>: only while the tab is open, why you were shown the light version and the page you came from.</li>
<li><code>jxj_place</code> and <code>jxj_sound</code>: the place you last read in, and whether sound is on.</li>
<li>An email address you've started typing is kept until you close the tab, so you don't have to type it twice.</li></ul>
<h2>Other services</h2>
<ul><li>SiteGround hosts the site and keeps standard server logs.</li>
<li>The fonts and images are served from this site itself, so no font service sees your visit.</li></ul>
<p>The links to social networks, Substack, itch.io and the two project sites only take you there if you click them. Those sites have their own privacy policies.</p>
<p>The light in the magazine follows your time of day. It's worked out on your own device from its clock and time zone; your location is never asked for or sent.</p>
<h2>Your cookie choice</h2>
<p>You can change it here:</p>
<p><button type="button" id="accept">Accept analytics cookies</button><button type="button" id="decline">Decline</button><br><span id="choice" aria-live="polite"></span></p>
<h2>Your rights</h2>
<p>Under UK and EU data protection law you can ask what we hold about you and ask for it to be corrected or deleted. Apart from the newsletter list, if you join it, the site holds nothing that identifies you; the analytics described above aren't tied to your name. Email {e} with any request. You can also complain to the UK Information Commissioner's Office.</p>
<h2>Changes</h2>
<p>If this changes, the date at the top will change with it.</p>
</main>
<footer class="pf">James Xu-Johnson &middot; <a href="/">Home</a> &middot; <a href="https://evenrift.com/">evenrift.com</a> &middot; <a href="https://rpgstorytoolkit.com/">rpgstorytoolkit.com</a></footer>
<script>(function(){{var d=document.documentElement,tb=document.getElementById('theme');
function label(){{var l=d.getAttribute('data-theme')==='light';tb.setAttribute('aria-label',l?{json.dumps(t['to_dark'])}:{json.dumps(t['to_light'])});tb.title=tb.getAttribute('aria-label');}}
label();tb.addEventListener('click',function(){{var l=d.getAttribute('data-theme')!=='light';if(l)d.setAttribute('data-theme','light');else d.removeAttribute('data-theme');try{{localStorage.setItem('{THEME_KEY}',l?'light':'dark');}}catch(e){{}}label();}});
var K='{CONSENT_KEY}',out=document.getElementById('choice');
function show(){{var v=null;try{{v=localStorage.getItem(K);}}catch(e){{}}out.textContent=v==='granted'?'Current choice: accepted.':v==='denied'?'Current choice: declined.':"You haven't chosen yet.";}}
function set(v){{try{{localStorage.setItem(K,v);}}catch(e){{}}if(typeof gtag==='function'){{gtag('consent','update',{{analytics_storage:v}});gtag('event','consent_choice',{{choice:v}});}}show();}}
document.getElementById('accept').addEventListener('click',function(){{set('granted');}});document.getElementById('decline').addEventListener('click',function(){{set('denied');}});show();}})();</script>
</body></html>"""
    return head('en', 'Privacy · James Xu-Johnson', 'How jamesxujohnson.com handles analytics, cookies and your data.',
                SITE + '/privacy.html', css, robots='index, follow', seo=False).replace(
        '<meta name="robots"', f'<link rel="canonical" href="{SITE}/privacy.html"><meta name="robots"') + body


HTACCESS = """# jamesxujohnson.com (generated by rpgst_main scripts/jamesxujohnson-site/build.py)
ErrorDocument 404 /404.html

RewriteEngine On
# One version of the site for search engines: www -> bare domain
RewriteCond %{HTTP_HOST} ^www\\.jamesxujohnson\\.com$ [NC]
RewriteRule ^(.*)$ https://jamesxujohnson.com/$1 [R=301,L]
# The quiet room and the road were taken out on 23 Dec 2026
RewriteRule ^road(/.*)?$ https://evenrift.com/ [R=301,L]
RewriteRule ^room(/.*)?$ https://jamesxujohnson.com/ [R=301,L]

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  # Only this site's own code, Google Analytics, and the newsletter sign-up function
  Header always set Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.google-analytics.com https://www.googletagmanager.com; font-src 'self'; media-src 'self'; connect-src 'self' https://pkhqngaovzxvphtrpvdp.supabase.co https://*.google-analytics.com https://*.analytics.google.com https://analytics.google.com https://www.googletagmanager.com; object-src 'none'; base-uri 'self'; form-action 'self' https://evenrift.substack.com; frame-ancestors 'self'"
  Header always set Strict-Transport-Security "max-age=31536000"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  <FilesMatch "\\.(woff2|webp|png|jpg|svg|js|css)$">
    Header set Cache-Control "public, max-age=2592000"
  </FilesMatch>
  <FilesMatch "\\.(html|txt|xml)$">
    Header set Cache-Control "public, max-age=600"
  </FilesMatch>
</IfModule>

<IfModule mod_mime.c>
  AddType font/woff2 .woff2
  AddType image/webp .webp
  AddCharset utf-8 .html .txt .xml
</IfModule>
"""

# Same list as rpgstorytoolkit.com: search engines beyond Google, and AI search, named so it's explicit.
ROBOTS = """User-agent: *
Allow: /

User-agent: Bingbot
User-agent: YandexBot
User-agent: Baiduspider
User-agent: Yeti
User-agent: SeznamBot
User-agent: DuckDuckBot
User-agent: DuckAssistBot
User-agent: Applebot
User-agent: Applebot-Extended
User-agent: PetalBot
User-agent: Sogou web spider
User-agent: 360Spider
User-agent: Qwantify
User-agent: MojeekBot
User-agent: coccocbot-web
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: GPTBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: ClaudeBot
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: MistralAI-User
User-agent: CCBot
Allow: /

Sitemap: https://jamesxujohnson.com/sitemap.xml
"""


def sitemap():
    alt = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{HTML_LANG[l]}" href="{page_url(l)}"/>' for l in LANGS)
    alt += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{page_url("en")}"/>'
    urls = ''.join(f"""
  <url>
    <loc>{page_url(l)}</loc>
    <lastmod>{LASTMOD}</lastmod>{alt}
  </url>""" for l in LANGS)
    galt = ''.join(f'\n    <xhtml:link rel="alternate" hreflang="{HTML_LANG[l]}" href="{page_url(l, GEAR_PATH)}"/>' for l in LANGS)
    galt += f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{page_url("en", GEAR_PATH)}"/>'
    urls += ''.join(f"""
  <url>
    <loc>{page_url(l, GEAR_PATH)}</loc>
    <lastmod>{GEAR_LASTMOD}</lastmod>{galt}
  </url>""" for l in LANGS)
    urls += f"""
  <url>
    <loc>{SITE}/read/</loc>
    <lastmod>{LASTMOD}</lastmod>
  </url>
  <url>
    <loc>{SITE}/map/</loc>
    <lastmod>{LASTMOD}</lastmod>
  </url>
  <url>
    <loc>{SITE}/privacy.html</loc>
    <lastmod>{LASTMOD}</lastmod>
  </url>"""
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">{urls}\n</urlset>\n'


def llms():
    return f"""# James Xu-Johnson

> James Xu-Johnson is a solo game developer. He is making Evenrift, a hand-animated narrative pixel RPG for PC, and RPG Story Toolkit, the worldbuilding and narrative-design tool he built to make it. He spent about ten years in product management before making games full-time. This site is RPG Picks, his 3D magazine of RPG reviews: his own picks, no paid placement and no voting. It is also available in Chinese (/zh/), Spanish (/es/), German (/de/), Portuguese (/pt/), Hindi (/hi/), Arabic (/ar/) and Japanese (/ja/).

## The magazine

- [RPG Picks, issue one]({SITE}/read/): the whole issue as an ordinary page.
- [Shadow of the Colossus review]({SITE}/read/#shadow-of-the-colossus): {P['en']['sotc1']} If you liked it, he suggests ICO.
- [Final Fantasy VII review]({SITE}/read/#final-fantasy-vii): {P['en']['ff7_p']}
- [Three to play next]({SITE}/read/#play-next): Monster Hunter, Final Fantasy XII and Crisis Core.
- [My influences]({SITE}/map/): the games and films behind Evenrift, and how they connect.

## Projects

- [Evenrift](https://evenrift.com/): narrative pixel RPG, in development, no AI art, story or music. Steam page coming soon.
- [RPG Story Toolkit](https://rpgstorytoolkit.com/): worldbuilding toolkit for game developers; free desktop app for macOS and Windows that saves plain files a game engine can read; source at https://github.com/jamesxujohnson/rpgstorytoolkit

## James

- YouTube: {URL['youtube']}
- Bluesky: {URL['bluesky']}
- X: {URL['x']}
- Threads: {URL['threads']}
- Twitch: {URL['twitch']}

## Evenrift

- Instagram: {URL['instagram']}
- TikTok: {URL['tiktok']}
- Discord: {URL['discord']}
- Reddit: {URL['reddit']}
- Newsletter: {URL['substack']}

## Elsewhere

- LinkedIn: {URL['linkedin']}
- GitHub: {URL['github']}
- itch.io: {URL['itch']}
- Email: {EMAIL}

## Gear

- [Gear I use]({page_url('en', GEAR_PATH)}): the computer, desk setup, camera and microphones James uses to make Evenrift and his videos.
"""


def write(rel, text):
    p = os.path.join(OUT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def main():
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)
    for l in LANGS:
        write(('read' if l == 'en' else l) + '/index.html', plain_page(l))
        write(('' if l == 'en' else l + '/') + GEAR_PATH + 'index.html', gear(l))
    for path in PLACES:
        write(path + 'index.html', mag_page(path))
    os.makedirs(os.path.join(OUT, mag_dir()))
    for name, data in mag_files().items():
        open(os.path.join(OUT, mag_dir(), name), 'wb').write(data)
    write('404.html', not_found())
    write('privacy.html', privacy())
    write('.htaccess', HTACCESS)
    write('robots.txt', ROBOTS)
    write('sitemap.xml', sitemap())
    write('llms.txt', llms())
    for sub in ('fonts', 'img'):
        shutil.copytree(os.path.join(HERE, 'assets', sub), os.path.join(OUT, 'assets', sub))
    if '--check' in sys.argv:
        for root, _, files in os.walk(OUT):
            for f in sorted(files):
                p = os.path.join(root, f)
                print(f'{os.path.getsize(p):>8}  {os.path.relpath(p, OUT)}')


if __name__ == '__main__':
    main()
