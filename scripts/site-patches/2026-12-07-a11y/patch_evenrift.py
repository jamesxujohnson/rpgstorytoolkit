#!/usr/bin/env python3
"""evenrift.com index.html: accessibility + AI/social metadata (7 Dec 2026 site audit).

Usage: python3 patch_evenrift.py <live index.html> <output file>
Strict: every anchor must match exactly once, else it stops without writing.
Idempotent: refuses to run twice (marker a11y-2026-12-07).
"""
import json, sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
MARK = '<!-- a11y-2026-12-07 -->'
if MARK in s: sys.exit('already patched')

def rep(old, new):
    global s
    n = s.count(old)
    if n != 1: sys.exit('anchor matched %d times: %r' % (n, old[:70]))
    s = s.replace(old, new)

faq = [
 ("Release date?", "No release date yet. It'll be announced on the newsletter first, so sign up above to hear the moment it's set."),
 ("Is any of it made with AI?", "Not the art, story or music. Every sprite, animation and background is drawn and animated by hand, the story and dialogue are written by me, and the music is human-made too. For transparency: I do use AI as a coding assistant. I was programming long before AI tools existed, and I use them to help with the code, like a lot of devs do now."),
 ("How much will it cost?", "I'm a solo indie dev funding this out of pocket, but I don't plan to price it too high. Expect something in the $9–$15 USD range."),
 ("What platforms will it be available on?", "Development is currently focused on PC. I'd love to bring it to consoles later, and even mobile, but it will depend on how development goes and whether I can get the right support."),
 ("Have you developed games before?", "No, Evenrift is my first full game. I've wanted to make a story-driven RPG for a long time alongside content sharing my development journey. You can follow updates via my socials at jamesxujohnson.com."),
 ("Still have a question?", "Reach out directly at hello@evenrift.com - or drop into the Discord and ask there."),
]
faq_ld = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
    {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faq]}

# Head: creator handle, richer game schema, FAQ schema, CSS overrides
rep('<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:card" content="summary_large_image">\n  <meta name="twitter:creator" content="@jamesxujohnson">')
rep('"sameAs": ["https://jamesxujohnson.com/"]',
    '"publisher": { "@type": "Person", "name": "James Xu-Johnson", "url": "https://jamesxujohnson.com/" },\n'
    '    "inLanguage": "en",\n'
    '    "sameAs": ["https://www.youtube.com/channel/UCiTKd2lKdDePRSkCI5q7zmA", "https://www.instagram.com/evenrift", '
    '"https://reddit.com/r/evenrift", "https://evenrift.substack.com/", "https://discord.gg/hb7t4BkZm9"]')
rep('</head>', MARK + '''
  <script type="application/ld+json">
''' + json.dumps(faq_ld, ensure_ascii=False, indent=2) + '''
  </script>
  <style>
    /* 7 Dec 2026 accessibility pass: WCAG AA contrast, visible focus, skip link */
    footer { color: rgba(240,235,224,0.6); }
    footer a { color: var(--gold); text-decoration: underline; text-underline-offset: 2px; }
    #cookie-reopen { min-height: 24px; padding: 2px 4px; }
    a:focus-visible, button:focus-visible, input:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; }
    .skip-link { position: absolute; left: 12px; top: -60px; z-index: 10000; padding: 10px 16px; background: var(--gold); color: var(--ink); font-family: 'Press Start 2P', monospace; font-size: 10px; text-decoration: none; }
    .skip-link:focus { top: 12px; }
  </style>
</head>''')

# Body: skip link, main landmark, logo alt (the word Evenrift is already beside it)
rep('<body>\n', '<body>\n  <a class="skip-link" href="#main">Skip to content</a>\n')
rep('<img src="/favicon.png" alt="Evenrift">', '<img src="/favicon.png" alt="">')
rep('<section class="hero" id="top">', '<main id="main">\n  <section class="hero" id="top">')
rep('<footer>', '</main>\n\n  <footer>')

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s), 'bytes ->', dst)
