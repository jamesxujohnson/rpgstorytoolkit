#!/usr/bin/env python3
"""Pixel fonts for the Chinese and Japanese headings: cuts Fusion Pixel down to the characters the headings use (a few KB each).
Needs fonttools + brotli and the full fonts: npm pack @fontsource/fusion-pixel-12px-proportional-sc (and -jp), unpacked.
Usage: python3 make_fonts.py <sc.woff2> <jp.woff2>, then python3 build.py --road. Run it again when a heading in lang.py changes."""
import glob, hashlib, io, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
import lang
from build import HEADINGS, HERE

for code, src in zip(('zh', 'ja'), sys.argv[1:3]):
    text = ''.join(lang.S[h][lang.ORDER.index(code)] for h in HEADINGS)
    f = TTFont(src); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = []
    s = subset.Subsetter(o); s.populate(text=text); s.subset(f)
    for r in f['name'].names:   # the licence keeps the name "Fusion Pixel" for the unmodified font
        if r.nameID in (1, 3, 4, 6, 16): r.string = 'EvenriftPixel'
    b = io.BytesIO(); f.flavor = 'woff2'; f.save(b); b = b.getvalue()
    for old in glob.glob(os.path.join(HERE, f'assets/fonts/pixel-{code}-*.woff2')): os.remove(old)
    name = f'pixel-{code}-{hashlib.sha256(text.encode()).hexdigest()[:8]}.woff2'
    open(os.path.join(HERE, 'assets/fonts', name), 'wb').write(b); print(name, len(b), 'bytes')
