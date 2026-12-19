#!/usr/bin/env python3
"""Builds the translated landing pages for rpgstorytoolkit.com.

landing/index.html (English) is the source. Every visible string in it carries a
data-i18n key; translations live beside this script as <code>.json. This writes
one static page per language (landing/<code>/index.html) so search engines can
index each one, plus hreflang links and the sitemap.

  python3 scripts/landing-i18n/build.py tag     # add data-i18n keys to new/changed English strings
  python3 scripts/landing-i18n/build.py check   # list strings a language is missing
  python3 scripts/landing-i18n/build.py build   # write landing/<code>/index.html, hreflang, sitemap

After editing English copy: run `tag`, add the new keys (printed by `check`) to
every <code>.json, then `build`, and upload landing/ (incl. the language folders).
A key a language is missing falls back to English on that page.
"""
import hashlib, json, os, re, sys
from datetime import date
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
LANDING = os.path.join(ROOT, 'landing')
SRC = os.path.join(LANDING, 'index.html')
SITE = 'https://rpgstorytoolkit.com'
# code -> (Open Graph locale, uses Latin script so the Latin web fonts are worth preloading)
LANGS = {'zh': ('zh_CN', False), 'es': ('es_ES', True), 'de': ('de_DE', True), 'pt': ('pt_BR', True),
         'hi': ('hi_IN', False), 'ar': ('ar_AR', False), 'ja': ('ja_JP', False)}
RTL = {'ar'}
# Strings that are names and stay English everywhere (no translation needed).
SAME = {'GitHub', 'Godot', 'Unity', 'Unreal', 'GameMaker', 'Evenrift', 'RPG Story Toolkit',
        '© 2026 RPG Story Toolkit', 'Pro', 'FAQ'}
PERSONA_IDS = {'features-desc': 'desc', 'f-write': 'write', 'f-db': 'db', 'f-map': 'map', 'f-wiki': 'wiki',
               'f-dialogue-title': 'dialogueTitle', 'f-dialogue': 'dialogue', 'f-desktop': 'desktop'}

VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'area', 'col', 'base', 'embed', 'param', 'track'}
INLINE = {'a', 'b', 'strong', 'em', 'i', 'span', 'br', 'code', 'small', 'sup', 'sub', 'kbd', 'u', 's', 'abbr', 'mark'}
BLOCKISH = INLINE | {'p', 'h1', 'h2', 'h3', 'h4', 'div', 'li', 'button', 'label', 'td', 'th', 'dt', 'dd',
                     'summary', 'figcaption', 'blockquote'}
# File/folder trees and file-name bars stay English (they are real paths). The app mock-ups
# are translated like the rest of the page; inside code samples (<pre class="aw-code">) only
# comments and human-readable string values are, by tag_code() below.
EXCL_TAGS = {'script', 'style', 'pre', 'code', 'svg', 'select', 'head', 'noscript', 'template'}
EXCL_CLASS = {'er-bar', 'ef-tree', 'ef-tl', 'aw-code', 'nav-logo', 'divider', 'ornament',
              'feature-icon', 'usecase-icon'}
WORD = re.compile(r'[A-Za-z]{2,}')
# Mock-up text that stays as it is: character/place names, record IDs, abbreviations.
KEEP = {'Aria', 'Theron', 'Vesk', 'Emberfall', 'Gloomwood', 'ARIA', 'THERON', 'VESK', 'HP', 'ID',
        'conditions', 'assets'}  # (vault folder names)
# Single-word string values in code samples that are user data shown translated in the mock-ups.
CODE_WORDS = {'Protagonist', 'Guardian', 'Stage', 'Interaction'}


def keep_text(t):
    """Names, file names, paths and addresses: never translated."""
    return t in KEEP or (' ' not in t and bool(re.search(r'/|\.(json|md|png|gd|cs|cpp|com)$', t)))


def tag_code(src):
    """Wrap comments and readable string values inside code samples in data-i18n spans."""
    def qualifies(x):
        return (' ' in x and WORD.search(x) and not re.search(r'[/%{}$]', x)) or x in CODE_WORDS

    def span(cls_attr, body):
        if 'data-i18n' in body or '<' in body:
            return None
        m = re.fullmatch(r'(//+|#)( *)(.*)', body, re.S)
        if m and WORD.search(m.group(3)):
            return m.group(1) + m.group(2) + '<span data-i18n="%s">%s</span>' % (key_for(m.group(3)), m.group(3))
        m = re.fullmatch(r'"(.*)"', body, re.S)
        if m and re.search(r'\b(s|out)\b', cls_attr) and qualifies(m.group(1)):
            return '"<span data-i18n="%s">%s</span>"' % (key_for(m.group(1)), m.group(1))
        return None

    def block(bm):
        def one(sm):
            r = span(sm.group(1), sm.group(2))
            return sm.group(0) if r is None else '<span class="%s">%s</span>' % (sm.group(1), r)
        return re.sub(r'<span class="([^"]*)">([^<]*)</span>', one, bm.group(0))

    return re.sub(r'<pre class="aw-code"[^>]*>.*?</pre>', block, src, flags=re.S)


class Node:
    def __init__(self, tag, attrs, start, stend, parent):
        self.tag, self.attrs, self.start, self.stend, self.parent = tag, dict(attrs), start, stend, parent
        self.kids, self.text, self.texts, self.end = [], '', [], None


class Parser(HTMLParser):
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.lines = [0]
        for l in src.split('\n'):
            self.lines.append(self.lines[-1] + len(l) + 1)
        self.root = Node('root', [], 0, 0, None)
        self.cur = self.root
        self.feed(src)

    def off(self):
        l, c = self.getpos()
        return self.lines[l - 1] + c

    def handle_starttag(self, tag, attrs):
        st = self.off()
        n = Node(tag, attrs, st, st + len(self.get_starttag_text()), self.cur)
        self.cur.kids.append(n)
        if tag in VOID:
            n.end = n.stend
        else:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        st = self.off()
        n = Node(tag, attrs, st, st + len(self.get_starttag_text()), self.cur)
        n.end = n.stend
        self.cur.kids.append(n)

    def handle_endtag(self, tag):
        c = self.cur
        while c is not self.root and c.tag != tag:
            c = c.parent
        if c is self.root:
            return
        c.end = self.off()
        self.cur = c.parent

    def handle_data(self, d):
        self.cur.text += d
        self.cur.texts.append((self.off(), d))

    def handle_entityref(self, name):
        self.cur.text += ' '

    def handle_charref(self, name):
        self.cur.text += ' '


def walk_all(n):
    for k in n.kids:
        yield k
        yield from walk_all(k)


def norm(s):
    return re.sub(r'\s+', ' ', s).strip()


def key_for(text):
    return 't' + hashlib.sha1(norm(text).encode()).hexdigest()[:7]


def read(p):
    with open(p, encoding='utf-8') as f:
        return f.read()


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(s)


def cmd_tag():
    """Give every visible English string without a key a data-i18n key."""
    src = read(SRC)
    p = Parser(src)

    def excluded(n):
        cls = set((n.attrs.get('class') or '').split())
        return (n.tag in EXCL_TAGS or cls & EXCL_CLASS or n.attrs.get('id') in PERSONA_IDS
                or 'data-noi18n' in n.attrs)

    def alltext(n):
        return n.text + ''.join(alltext(k) for k in n.kids)

    def inline_only(n):
        return all(k.tag in INLINE and not excluded(k) and inline_only(k) for k in n.kids)

    def splittable(n):  # e.g. a row of links: tag each link, not the row
        kids = [k for k in n.kids if k.tag != 'br']
        return not WORD.search(n.text) and len(kids) >= 2 and all(k.tag in INLINE for k in kids)

    ins = []
    # A hashed key whose English has changed gets a new key, so the old translation
    # stops showing and `check` lists the string as missing.
    for n in walk_all(p.root):
        k = n.attrs.get('data-i18n')
        if k and re.fullmatch(r't[0-9a-f]{7}', k) and k != key_for(src[n.stend:n.end]):
            at = src.index('data-i18n="%s"' % k, n.start)
            ins.append((at, None, len('data-i18n="%s"' % k), 'data-i18n="%s"' % key_for(src[n.stend:n.end])))

    def walk(n, inside_key):
        for k in n.kids:
            if excluded(k):
                continue
            has_key = 'data-i18n' in k.attrs
            # A row of icons + a label, e.g. "<span class=ic>📁</span>Story": key just the label.
            icons_only = k.kids and not any(WORD.search(alltext(c)) for c in k.kids)
            if (not k.kids or icons_only) and keep_text(norm(alltext(k))):
                continue
            # A wrapper with no text of its own around one element: key the element instead.
            wrapper = len(k.kids) == 1 and not k.text.strip()
            if not inside_key and k.tag in BLOCKISH and WORD.search(alltext(k)) and inline_only(k) and not splittable(k) and not icons_only and not wrapper:
                if not has_key:
                    ins.append((k.stend - (2 if src[k.stend - 2] == '/' else 1), ' data-i18n="%s"' % key_for(src[k.stend:k.end])))
                continue
            if not inside_key and not has_key and WORD.search(k.text):
                for off, d in k.texts:  # loose text beside an icon, e.g. "Download for Mac"
                    if WORD.search(d) and not keep_text(norm(d)):
                        t = d.strip()
                        a = off + d.index(t)
                        ins.append((a, '<span data-i18n="%s">' % key_for(t)))
                        ins.append((a + len(t), '</span>'))
            walk(k, inside_key or has_key)

    body = next(n for n in walk_all(p.root) if n.tag == 'body')
    walk(body, False)
    for item in sorted(ins, key=lambda x: x[0], reverse=True):
        if len(item) == 4:  # re-key
            pos, _, ln, txt = item
            src = src[:pos] + txt + src[pos + ln:]
        else:
            pos, txt = item
            src = src[:pos] + txt + src[pos:]
    src = tag_code(src)
    write(SRC, src)
    print('tagged or re-keyed %d strings' % len([i for i in ins if not (len(i) == 2 and i[1] == '</span>')]))


def english():
    """Every translatable key -> English HTML, from landing/index.html."""
    src = read(SRC)
    p = Parser(src)
    en = {'meta.title': re.search(r'<title>(.*?)</title>', src).group(1),
          'meta.description': re.search(r'<meta name="description" content="(.*?)"', src).group(1)}
    elems = [n for n in walk_all(p.root) if 'data-i18n' in n.attrs]
    for n in elems:
        en[n.attrs['data-i18n']] = norm(src[n.stend:n.end])
    for persona, fields in persona_copy(src).items():
        for f, v in fields.items():
            en['persona.%s.%s' % (persona, f)] = v
    return src, elems, en


def persona_copy(src):
    m = re.search(r'const PERSONA_COPY = (\{.*?\n    \});', src, re.S)
    if not m:  # the persona-specific Features copy was removed on 16 Dec 2026
        return {}
    body = m.group(1)
    out = {}
    for pm in re.finditer(r'\n      (\w+): \{(.*?)\n      \}', body, re.S):
        fields = {}
        for fm in re.finditer(r"\n        (\w+): '((?:[^'\\]|\\.)*)'", pm.group(2)):
            fields[fm.group(1)] = fm.group(2).replace("\\'", "'")
        out[pm.group(1)] = fields
    return out


def needed(en):
    return {k: v for k, v in en.items() if norm(re.sub(r'<[^>]+>', '', v)) not in SAME}


def load(code):
    return json.loads(read(os.path.join(HERE, code + '.json')))


def cmd_check():
    _, _, en = english()
    need = needed(en)
    ok = True
    for code in LANGS:
        d = load(code)
        missing = [k for k in need if k not in d]
        tagdiff = [k for k in d if k in en and sorted(re.findall(r'<[^>]+>', en[k])) != sorted(re.findall(r'<[^>]+>', d[k]))]
        if missing or tagdiff:
            ok = False
        print('%s: %d missing%s%s' % (code, len(missing), (' ' + ', '.join(missing)) if missing else '',
                                     ('; markup differs in ' + ', '.join(tagdiff)) if tagdiff else ''))
    return ok


def hreflang_block(indent='  '):
    lines = ['<!-- hreflang (scripts/landing-i18n/build.py) -->',
             '<link rel="alternate" hreflang="en" href="%s/" />' % SITE]
    for code in LANGS:
        lines.append('<link rel="alternate" hreflang="%s" href="%s/%s/" />' % (code, SITE, code))
    lines.append('<link rel="alternate" hreflang="x-default" href="%s/" />' % SITE)
    lines.append('<!-- /hreflang -->')
    return '\n'.join(indent + l for l in lines)


def set_hreflang(src):
    block = hreflang_block()
    if '<!-- hreflang' in src:
        return re.sub(r'  <!-- hreflang.*?<!-- /hreflang -->', lambda m: block, src, flags=re.S)
    return src.replace('  <link rel="canonical"', block + '\n  <link rel="canonical"', 1)


FAQ_LD = re.compile(r'  <!-- faq-jsonld -->.*?<!-- /faq-jsonld -->\n', re.S)


def faq_jsonld(html_src):
    """FAQPage structured data built from the page's own visible FAQ, so it is always in step
    with the text (and in the page's language). Search engines and AI answer engines read it."""
    import html as H
    def plain(frag):
        frag = re.sub(r'<span class="qmark"></span>', '', frag)
        return re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', '', frag))).strip()
    sec = re.search(r'<section class="faq" id="faq">(.*?)</section>', html_src, re.S)
    items = []
    if sec:
        for chunk in sec.group(1).split('<div class="faq-item')[1:]:
            q = re.search(r'<button class="faq-q"[^>]*>(.*?)</button>', chunk, re.S)
            a = (re.search(r'<div class="faq-text"[^>]*>(.*?)</div>', chunk, re.S)
                 or re.search(r'<div class="faq-a-inner[^"]*"[^>]*>(.*?)</div>', chunk, re.S))
            if q and a:
                items.append({'@type': 'Question', 'name': plain(q.group(1)),
                              'acceptedAnswer': {'@type': 'Answer', 'text': plain(a.group(1))}})
    lang = (re.search(r'<html lang="([^"]+)"', html_src) or [None, 'en'])[1]
    data = {'@context': 'https://schema.org', '@type': 'FAQPage', 'inLanguage': lang, 'mainEntity': items}
    body = json.dumps(data, ensure_ascii=False, indent=1).replace('</', '<\\/')
    block = '  <!-- faq-jsonld -->\n  <script type="application/ld+json">\n%s\n  </script>\n  <!-- /faq-jsonld -->\n' % body
    if FAQ_LD.search(html_src):
        return FAQ_LD.sub(lambda m: block, html_src, count=1)
    return html_src.replace('</head>', block + '</head>', 1)


def js_str(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"


def build_lang(code, src, elems, en):
    d = load(code)
    t = lambda k: d.get(k) or en[k]
    reps = []
    for n in elems:
        k = n.attrs['data-i18n']
        if k in d:
            reps.append((n.stend, n.end, d[k]))
    # Features copy starts out as the Game Developer persona's.
    p = Parser(src)
    for n in walk_all(p.root):
        f = PERSONA_IDS.get(n.attrs.get('id'))
        if f:
            reps.append((n.stend, n.end, t('persona.gamedev.' + f)))
    out = src
    for a, b, html in sorted(reps, key=lambda r: r[0], reverse=True):
        out = out[:a] + html + out[b:]
    # Persona copy used when switching tabs.
    def persona_js(m):
        body = m.group(1)
        def field(fm, persona):
            return "\n        %s: %s" % (fm.group(1), js_str(t('persona.%s.%s' % (persona, fm.group(1)))))
        def block(pm):
            return '\n      %s: {%s\n      }' % (pm.group(1), re.sub(
                r"\n        (\w+): '((?:[^'\\]|\\.)*)'", lambda fm: field(fm, pm.group(1)), pm.group(2)))
        return 'const PERSONA_COPY = ' + re.sub(r'\n      (\w+): \{(.*?)\n      \}', block, body, flags=re.S) + ';'
    out = re.sub(r'const PERSONA_COPY = (\{.*?\n    \});', persona_js, out, count=1, flags=re.S)
    # <head>
    url = '%s/%s/' % (SITE, code)
    title = t('meta.title')
    desc = t('meta.description').replace('"', '&quot;')
    out = out.replace('<html lang="en">', '<html lang="%s"%s>' % (code, ' dir="rtl"' if code in RTL else ''), 1)
    out = re.sub(r'<title>.*?</title>', lambda m: '<title>%s</title>' % title, out, count=1)
    for attr in ('name="description"', 'property="og:description"', 'name="twitter:description"'):
        out = re.sub(r'(<meta %s content=")[^"]*(")' % attr, lambda m: m.group(1) + desc + m.group(2), out, count=1)
    for attr in ('property="og:title"', 'name="twitter:title"', 'property="og:image:alt"'):
        out = re.sub(r'(<meta %s content=")[^"]*(")' % attr, lambda m: m.group(1) + title + m.group(2), out, count=1)
    out = out.replace('<link rel="canonical" href="%s/" />' % SITE, '<link rel="canonical" href="%s" />' % url, 1)
    out = out.replace('<meta property="og:url" content="%s/" />' % SITE, '<meta property="og:url" content="%s" />' % url, 1)
    out = out.replace('<meta property="og:type" content="website" />',
                      '<meta property="og:type" content="website" />\n  <meta property="og:locale" content="%s" />' % LANGS[code][0], 1)
    if not LANGS[code][1]:  # the Latin display fonts barely appear on this page: don't preload them
        out = re.sub(r'  <link rel="preload" as="font"[^\n]*\n', '', out)
    out = out.replace('<!-- hreflang (scripts/landing-i18n/build.py) -->',
                      '<!-- GENERATED from landing/index.html by scripts/landing-i18n/build.py; do not edit -->', 1)
    # Screenshots of the app in this language (landing/img/wiki/<code>-<layout>.webp).
    out = out.replace('src="/img/wiki/en-', 'src="/img/wiki/%s-' % code)
    out = faq_jsonld(out)
    write(os.path.join(LANDING, code, 'index.html'), out)
    return len(out.encode('utf-8'))


def write_sitemap():
    p = os.path.join(LANDING, 'sitemap.xml')
    old = read(p)
    today = date.today().isoformat()
    alts = ''.join('\n    <xhtml:link rel="alternate" hreflang="%s" href="%s/%s" />' % (c, SITE, (c + '/') if c != 'en' else '')
                   for c in ['en'] + list(LANGS)) + '\n    <xhtml:link rel="alternate" hreflang="x-default" href="%s/" />' % SITE
    urls = []
    for c in ['en'] + list(LANGS):
        urls.append('  <url>\n    <loc>%s/%s</loc>\n    <lastmod>%s</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>%s</priority>%s\n  </url>'
                    % (SITE, (c + '/') if c != 'en' else '', today, '1.0' if c == 'en' else '0.8', alts))
    # Keep every other page (privacy, terms, ai, and the engine pages from scripts/landing-pages) as it is.
    rest = re.findall(r'  <url>\s*<loc>%s/(?!(?:%s)/</loc>)[^<]+</loc>.*?</url>' % (SITE, '|'.join(LANGS)), old, re.S)
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
           + '\n'.join(urls + rest) + '\n</urlset>\n')
    write(p, xml)


def cmd_build():
    src = read(SRC)
    src2 = faq_jsonld(set_hreflang(src))
    if src2 != src:
        write(SRC, src2)
    src, elems, en = english()
    for code in LANGS:
        size = build_lang(code, src, elems, en)
        print('wrote landing/%s/index.html (%d KB)' % (code, size // 1024))
    write_sitemap()
    print('wrote landing/sitemap.xml')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'build'
    if cmd == 'tag':
        cmd_tag()
    elif cmd == 'check':
        sys.exit(0 if cmd_check() else 1)
    elif cmd == 'build':
        cmd_build()
    else:
        print(__doc__)
        sys.exit(2)
