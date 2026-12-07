#!/usr/bin/env python3
"""jamesxujohnson.com index.html: accessibility + metadata (7 Dec 2026 site audit).

Usage: python3 patch_jamesxujohnson.py <live index.html> <output file>
Strict + idempotent like patch_evenrift.py.
"""
import sys
src, dst = sys.argv[1], sys.argv[2]
s = open(src, encoding='utf-8').read()
MARK = '<!-- a11y-2026-12-07 -->'
if MARK in s: sys.exit('already patched')

def rep(old, new):
    global s
    n = s.count(old)
    if n != 1: sys.exit('anchor matched %d times: %r' % (n, old[:70]))
    s = s.replace(old, new)

# Old handles are retired and must not be presented as his name (brand rule, 22 Nov 2026)
rep('    "alternateName": ["eveningado", "jayxujo"],\n', '')
rep('<meta property="og:image:alt" content="James Xu-Johnson">',
    '<meta property="og:image:width" content="192">\n  <meta property="og:image:height" content="192">\n  <meta property="og:image:alt" content="James Xu-Johnson">')
rep('<meta name="twitter:card" content="summary">',
    '<meta name="twitter:card" content="summary">\n  <meta name="twitter:creator" content="@jamesxujohnson">')
rep('</head>', MARK + '''
  <style>
    /* 7 Dec 2026 accessibility pass: --faint was 3.1:1 on the background, now 5.4:1 (WCAG AA) */
    :root { --faint: rgba(240,235,224,0.55); }
    a:focus-visible, button:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px; border-radius: 4px; }
    .skip-link { position: absolute; left: 12px; top: -60px; z-index: 1000; padding: 10px 16px; border-radius: 8px; background: var(--gold); color: var(--ink); font-weight: 500; text-decoration: none; }
    .skip-link:focus { top: 12px; }
  </style>
</head>''')
rep('<body>\n', '<body>\n  <a class="skip-link" href="#main">Skip to content</a>\n')
rep('</header>', '</header>\n\n    <main id="main">')
rep('<footer>', '</main>\n\n    <footer>')

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s), 'bytes ->', dst)
