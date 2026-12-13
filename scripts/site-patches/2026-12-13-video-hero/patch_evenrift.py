#!/usr/bin/env python3
"""evenrift.com index.html: looping video hero + quick fixes (13 Dec 2026, James asked in the audit thread).

Usage: python3 patch_evenrift.py <live index.html> <output file> [--preview]
Strict: every anchor must match exactly once, else it stops without writing.
Idempotent: refuses to run twice (marker video-hero-2026-12-13).
--preview adds <meta name="robots" content="noindex"> for a temporary preview copy.
"""
import re, sys
src, dst = sys.argv[1], sys.argv[2]
preview = '--preview' in sys.argv
s = open(src, encoding='utf-8').read()
MARK = '<!-- video-hero-2026-12-13 -->'
if MARK in s: sys.exit('already patched')

def rep(old, new, regex=False):
    global s
    pat = old if regex else re.escape(old)
    n = len(re.findall(pat, s))
    if n != 1: sys.exit('anchor matched %d times: %r' % (n, old[:80]))
    s = re.sub(pat, lambda m: new, s)

# 1. Hero background: the You're Safe Now clip (from 0:21, loops), poster first.
rep(r'<div class="hero-bg" aria-hidden="true"[^>]*></div>',
    '<div class="hero-bg" aria-hidden="true"><video class="hero-video" muted loop playsinline preload="none" '
    'data-wide="/hero-loop-wide.mp4" data-tall="/hero-loop-tall.mp4" '
    'data-wide-poster="/hero-loop-wide.jpg" data-tall-poster="/hero-loop-tall.jpg" tabindex="-1"></video></div>', regex=True)

# 2. Safari 17 and older need the prefixed blur.
rep('backdrop-filter: blur(2px);', '-webkit-backdrop-filter: blur(2px);\n      backdrop-filter: blur(2px);')
rep('backdrop-filter: blur(10px);', '-webkit-backdrop-filter: blur(10px);\n      backdrop-filter: blur(10px);')

# 3. Copy: solo-dev voice, no early-access promise.
rep('Early access drops</div>', 'Steam launch alert</div>')
rep(r"We haven't launched on Steam yet, so for now we're collecting emails to\s+ping you the moment we do\.",
    "Evenrift isn't on Steam yet, so for now I'm collecting emails to\n            ping you the moment it is.", regex=True)
rep(r"We haven't yet set up a Steam page but we're collecting emails now so we can\s+ping you on launch\.",
    "There's no Steam page yet, but I'm collecting emails now so I can\n        ping you on launch.", regex=True)

# 4. Styles: video layer + cookie bar as a slim bottom strip that never covers the form.
css = MARK + '''
  <style>
    .hero-bg.has-video { background: none; opacity: 0.62; }
    .hero-video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: 50% 80%; image-rendering: pixelated; }
    .hero-bg.has-video::after { content: ''; position: absolute; inset: 0;
      background: linear-gradient(to bottom, rgba(10,9,8,0.55) 0%, rgba(10,9,8,0.2) 42%, rgba(10,9,8,0.45) 75%, rgba(10,9,8,0.8) 100%); }
    .cookie-bar { left: 0; right: 0; bottom: 0; max-width: none; padding: 10px 16px; text-align: center; border-width: 1px 0 0; }
    .cookie-bar p { display: inline; margin: 0 14px 0 0; font-size: 0.85rem; }
    .cookie-actions { display: inline-flex; vertical-align: middle; margin-top: 4px; }
  </style>
'''
rep('</head>', css + '</head>')

# 5. Script: pick the wide or tall clip, skip it for reduced motion / data saver, pause when hidden.
js = '''
  <script>
    (function () {
      var v = document.querySelector('.hero-video');
      if (!v) return;
      var tall = window.matchMedia('(max-aspect-ratio: 4/5)').matches;
      v.poster = tall ? v.dataset.tallPoster : v.dataset.widePoster;
      v.parentNode.classList.add('has-video');
      var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
                  (navigator.connection && navigator.connection.saveData);
      if (still) return;
      v.muted = true;
      v.src = tall ? v.dataset.tall : v.dataset.wide;
      var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
      play();
      document.addEventListener('visibilitychange', function () { if (document.hidden) v.pause(); else play(); });
    })();
  </script>
</body>'''
rep('</body>', js)

if preview:
    rep('<meta name="viewport"', '<meta name="robots" content="noindex">\n<meta name="viewport"')

open(dst, 'w', encoding='utf-8').write(s)
print('ok', len(s.encode('utf-8')), 'bytes')
