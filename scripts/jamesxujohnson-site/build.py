#!/usr/bin/env python3
"""Builds jamesxujohnson.com into ./site/ (static files for the SiteGround web root).

  python3 build.py            # writes site/
  python3 build.py --check    # build, then list the output with sizes

Source of truth for the site since 13 Dec 2026 (before that it lived only on the server).
English is at /, the other languages at /<lang>/ (strings in i18n.py). Never hand-edit site/.
Upload with upload.sh (see README.md); it never deletes server files.
"""
import html, json, os, re, shutil, sys
from i18n import LANGS, LANG_NAMES, HTML_LANG, OG_LOCALE, RTL, T

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'site')
SITE = 'https://jamesxujohnson.com'
GA = 'G-8HWTVBXMNC'
CONSENT_KEY = 'jamesxujohnson_consent'   # same key as the old site, so earlier choices carry over
THEME_KEY = 'jxj_theme'
LANG_KEY = 'jxj_lang'
EMAIL = 'hello@evenrift.com'
YEAR = 2026
LASTMOD = '2026-12-13'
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
  'tiktok': 'https://www.tiktok.com/@eveningado',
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


def page_url(lang):
    return SITE + '/' + ('' if lang == 'en' else lang + '/')


def esc(s):
    return html.escape(s, quote=True)


# ---------- icons ----------
def icon(name, size=18):
    s = open(os.path.join(HERE, 'assets', 'icons', name + '.svg')).read()
    s = re.sub(r'<title>.*?</title>', '', s)
    s = s.replace(' role="img"', '')
    return s.replace('<svg ', f'<svg class="ico" width="{size}" height="{size}" fill="currentColor" aria-hidden="true" focusable="false" ', 1)


def linkedin(size=18):
    return (f'<svg class="ico" width="{size}" height="{size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
            '<rect x="2" y="2" width="20" height="20" rx="3" fill="currentColor"/>'
            '<path d="M7 10v7M7 7v.01M11 17v-4.5a2.5 2.5 0 0 1 5 0V17M11 10v7" style="stroke:var(--ib-bg)" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>')


def mail(size=18):
    return (f'<svg class="ico" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">'
            '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>')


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
    """Runs before paint: theme (dark by default) and, on the English home only, a one-time language redirect."""
    redirect = ''
    if lang == 'en':
        others = [l for l in LANGS if l != 'en']
        redirect = (
            "try{if(location.pathname==='/'&&!localStorage.getItem('" + LANG_KEY + "')){"
            "var L=" + json.dumps(others) + ";var n=(navigator.languages&&navigator.languages[0])||navigator.language||'';"
            "n=n.toLowerCase().split('-')[0];"
            "if(L.indexOf(n)>-1){localStorage.setItem('" + LANG_KEY + "',n);location.replace('/'+n+'/');}}}catch(e){}"
        )
    return ("<script>(function(){var d=document.documentElement;try{if(localStorage.getItem('" + THEME_KEY + "')==='light')d.setAttribute('data-theme','light');}catch(e){}"
            "})();" + redirect + "</script>")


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
            "if(/^mailto:/.test(h))ev('contact_click',{section:sec});"
            "else if(host==='evenrift.com')ev('click_evenrift',{link_text:lb,section:sec});"
            "else if(host==='rpgstorytoolkit.com')ev('click_rpgst',{link_text:lb,section:sec});"
            "else if(/^https?:/.test(h)&&host!==location.host)ev('social_click',{network:host||'other',link_text:lb,section:sec});"
            "},true);"
            "})();</script>")


# ---------- page parts ----------
def row(sec, key, name, sub, ico, href):
    ext = '' if href.startswith('mailto:') else ' target="_blank" rel="noopener"'
    return (f'<li><a class="l" href="{esc(href)}"{ext} data-name="{esc(name)}"><span class="ib">{ico}</span>'
            f'<b>{esc(name)}</b><small dir="auto">{esc(sub)}</small>{OUT_ARROW}</a></li>')


def steam_row(t):
    return (f'<li><div class="l off" tabindex="0" aria-disabled="true" aria-label="Steam. {esc(t["soon_tip"])}">'
            f'<span class="ib">{icon("steam")}</span><b>Steam</b><small>{esc(t["soon"])}</small>'
            f'<span class="tip" aria-hidden="true">{esc(t["soon_tip"])}</span></div></li>')


def card(href, img, px, ico, name, tag, desc, cta, w, h):
    return (f'<a class="card" href="{esc(href)}" data-name="{esc(name)}">'
            f'<img class="th{" px" if px else ""}" src="/assets/img/{img}" alt="" width="{w}" height="{h}" decoding="async">'
            f'<span class="cb"><span class="cn"><img class="ci" src="/assets/img/{ico}" alt="" width="26" height="26"><span>{esc(name)}</span>'
            f'<span class="tag">{esc(tag)}</span></span><span class="cd">{esc(desc)}</span>'
            f'<span class="cta">{esc(cta)} {CTA_ARROW}</span></span></a>')


def lang_menu(lang):
    items = ''.join(
        f'<li><a href="/{"" if l == "en" else l + "/"}" hreflang="{HTML_LANG[l]}" lang="{HTML_LANG[l]}" data-lang="{l}"'
        f'{" aria-current=\"page\"" if l == lang else ""}>{esc(LANG_NAMES[l])}</a></li>' for l in LANGS)
    return f'<details class="lang"><summary aria-label="{esc(T[lang]["lang"])}: {esc(LANG_NAMES[lang])}">{GLOBE}<span>{esc(LANG_NAMES[lang])}</span></summary><ul>{items}</ul></details>'


def alternates():
    out = ''.join(f'<link rel="alternate" hreflang="{HTML_LANG[l]}" href="{page_url(l)}">' for l in LANGS)
    return out + f'<link rel="alternate" hreflang="x-default" href="{page_url("en")}">'


def json_ld(lang):
    t = T[lang]
    data = {
        '@context': 'https://schema.org',
        '@graph': [
            {'@type': 'Person', '@id': SITE + '/#james', 'name': 'James Xu-Johnson', 'url': SITE + '/',
             'image': SITE + '/assets/img/james.jpg', 'jobTitle': 'Game developer',
             'description': t['tagline'], 'sameAs': SAME_AS,
             'email': 'mailto:' + EMAIL},
            {'@type': 'ProfilePage', '@id': page_url(lang) + '#page', 'url': page_url(lang), 'name': t['title'],
             'description': t['desc'], 'inLanguage': HTML_LANG[lang], 'mainEntity': {'@id': SITE + '/#james'},
             'dateModified': LASTMOD},
            {'@type': 'VideoGame', 'name': 'Evenrift', 'url': URL['evenrift'], 'author': {'@id': SITE + '/#james'},
             'description': T['en']['ev_desc']},
            {'@type': 'SoftwareApplication', 'name': 'RPG Story Toolkit', 'url': 'https://rpgstorytoolkit.com/',
             'applicationCategory': 'DesignApplication', 'operatingSystem': 'macOS, Windows, Web',
             'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'author': {'@id': SITE + '/#james'}},
        ]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '</script>'


def head(lang, title, desc, canonical, extra_css, robots='index, follow, max-image-preview:large', seo=True):
    t = T[lang]
    out = ['<!DOCTYPE html>',
           f'<html lang="{HTML_LANG[lang]}" dir="{"rtl" if lang in RTL else "ltr"}">',
           '<head><meta charset="utf-8">',
           '<meta name="viewport" content="width=device-width, initial-scale=1">',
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
        out += [f'<link rel="canonical" href="{canonical}">', alternates(),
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
                json_ld(lang)]
    out.append(f'<style>{BASE_CSS}{extra_css}</style></head>')
    return '\n'.join(out)


def theme_btn(t):
    return f'<button class="theme" id="theme" type="button" aria-label="{esc(t["to_light"])}" title="{esc(t["to_light"])}">{SUN}{MOON}</button>'


def cookie_bar(t):
    return (f'<div class="cookie" id="cookie" role="region" aria-label="{esc(t["cookies"])}"><p>{esc(t["cookie"])} '
            f'<a href="/privacy.html" style="text-decoration:underline">{esc(t["privacy"])}</a></p>'
            f'<div class="acts"><button type="button" id="cookie-no">{esc(t["no"])}</button>'
            f'<button type="button" id="cookie-yes" class="yes">{esc(t["yes"])}</button></div></div>')


def footer(lang):
    t = T[lang]
    return (f'<footer><span>© {YEAR} James Xu-Johnson</span><a href="/privacy.html">{esc(t["privacy"])}</a>'
            f'<button type="button" class="lnk" id="cookie-open">{esc(t["cookies"])}</button>{lang_menu(lang)}</footer>')


def home(lang):
    t = T[lang]
    groups = [
        ('me', t['me'], [
            ('youtube', 'YouTube', 'James Xu-Johnson', icon('youtube')),
            ('bluesky', 'Bluesky', '@jamesxujohnson.com', icon('bluesky')),
            ('x', 'X', '@jamesxujohnson', icon('x')),
            ('threads', 'Threads', '@jamesxujohnson', icon('threads')),
            ('twitch', 'Twitch', t['live'], icon('twitch')),
        ]),
        ('evenrift', 'Evenrift', [
            ('instagram', 'Instagram', '@evenrift', icon('instagram')),
            ('tiktok', 'TikTok', 'Evenrift', icon('tiktok')),
            ('discord', 'Discord', t['server'], icon('discord')),
            ('reddit', 'Reddit', 'r/evenrift', icon('reddit')),
            ('substack', t['newsletter'], 'evenrift.substack.com', icon('substack')),
            'STEAM',
        ]),
        ('elsewhere', t['elsewhere'], [
            ('linkedin', 'LinkedIn', 'jamesxujohnson', linkedin()),
            ('github', 'GitHub', 'jamesxujohnson', icon('github')),
            ('itch', 'itch.io', 'jamesxujohnson', icon('itchdotio')),
            ('email', t['email'], EMAIL, mail()),
        ]),
    ]
    cards = ('<div class="cards" data-sec="projects">'
             + card(URL['evenrift'], 'evenrift.webp', True, 'evenrift-icon.png', 'Evenrift', t['in_dev'], t['ev_desc'], t['ev_cta'], 800, 450)
             + card(rpgst_url(lang), 'rpgst.webp', False, 'rpgst-icon.png', 'RPG Story Toolkit', t['free'], t['rp_desc'], t['rp_cta'], 800, 450)
             + '</div>')
    secs = ''
    for sec, title, rows in groups:
        hid = 'h-' + sec
        items = ''
        for r in rows:
            if r == 'STEAM':
                items += steam_row(t)
            else:
                key, name, sub, ico = r
                href = 'mailto:' + EMAIL if key == 'email' else URL[key]
                items += row(sec, key, name, sub, ico, href)
        secs += f'<section data-sec="{sec}" aria-labelledby="{hid}"><h2 class="gh" id="{hid}">{esc(title)}</h2><ul class="rows">{items}</ul></section>'
    body = (f'<body><a class="skip" href="#links">{esc(t["skip"])}</a>{theme_btn(t)}<main>'
            f'<div class="photo"><img class="me" src="/assets/img/james.jpg" alt="James Xu-Johnson" width="104" height="104">'
            f'<img class="sil" src="/assets/img/sil.png" alt="{esc(t["sil"])}" title="{esc(t["sil"])}" width="38" height="38"></div>'
            f'<h1>James Xu-Johnson</h1><p class="line">{esc(t["tagline"])}</p>'
            f'<div class="links" id="links" tabindex="-1">{cards}{secs}</div>'
            f'{footer(lang)}</main>{cookie_bar(t)}{body_script(t)}</body></html>')
    return head(lang, t['title'], t['desc'], page_url(lang), HOME_CSS) + body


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
<p class="upd">Last updated: 13 December 2026</p>
<p>jamesxujohnson.com is the personal site of James Xu-Johnson, a solo game developer. It's a single page of links, in eight languages. This page explains what it collects. Questions: {e}.</p>
<h2>Analytics</h2>
<p>We use Google Analytics 4 to count visits and see which links get clicked. If you're in the UK, the EU/EEA or Switzerland, it runs in a cookieless mode until you accept: it still receives a basic page view, but no cookie is stored and you aren't recognised next time. Everywhere else it sets its usual cookies (<code>_ga</code> and <code>_ga_*</code>) by default so repeat visits can be counted, and you can switch them off with No thanks in the banner or Decline below. Google keeps this data for 14 months. Advertising features are always off, and nothing you type or any personal detail is sent to analytics.</p>
<h2>Saved in your browser</h2>
<p>The site saves three small settings in your browser's local storage. They never leave your device:</p>
<ul><li><code>{CONSENT_KEY}</code>: your analytics choice, so the banner doesn't keep asking.</li>
<li><code>{THEME_KEY}</code>: light or dark mode, if you switch.</li>
<li><code>{LANG_KEY}</code>: the language you picked.</li></ul>
<h2>Other services</h2>
<ul><li>SiteGround hosts the site and keeps standard server logs.</li>
<li>The fonts and images are served from this site itself, so no font service sees your visit.</li></ul>
<p>The links to social networks, Substack, itch.io and the two project sites only take you there if you click them. Those sites have their own privacy policies.</p>
<h2>Your cookie choice</h2>
<p>You can change it here:</p>
<p><button type="button" id="accept">Accept analytics cookies</button><button type="button" id="decline">Decline</button><br><span id="choice" aria-live="polite"></span></p>
<h2>Your rights</h2>
<p>Under UK and EU data protection law you can ask what we hold about you and ask for it to be corrected or deleted. The site holds nothing that identifies you; the only data is the analytics described above, which isn't tied to your name. Email {e} with any request. You can also complain to the UK Information Commissioner's Office.</p>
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

<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
  <FilesMatch "\\.(woff2|webp|png|jpg|svg)$">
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

ROBOTS = """User-agent: *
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
    urls += f"""
  <url>
    <loc>{SITE}/privacy.html</loc>
    <lastmod>{LASTMOD}</lastmod>
  </url>"""
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">{urls}\n</urlset>\n'


def llms():
    return f"""# James Xu-Johnson

> James Xu-Johnson is a solo game developer. He is making Evenrift, a hand-animated narrative pixel RPG for PC, and RPG Story Toolkit, the worldbuilding and narrative-design tool he built to make it. He spent about ten years in product management before making games full-time. This site is his link page, in English, Chinese, Spanish, German, Portuguese, Hindi, Arabic and Japanese.

## Projects

- [Evenrift](https://evenrift.com/): narrative pixel RPG, in development, no AI art, story or music. Steam page coming soon.
- [RPG Story Toolkit](https://rpgstorytoolkit.com/): worldbuilding toolkit for game developers, game masters and writers; free desktop app for macOS and Windows that saves plain files a game engine can read; source at https://github.com/jamesxujohnson/rpgstorytoolkit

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
        write(('' if l == 'en' else l + '/') + 'index.html', home(l))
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
