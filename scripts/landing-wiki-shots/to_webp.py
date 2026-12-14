#!/usr/bin/env python3
"""Turns the wiki screenshots (default /tmp/wiki-shots/*.png) into the landing
page's images, landing/img/wiki/<lang>-<layout>.webp (840x560)."""
import glob, os, sys
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/wiki-shots'
OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'landing', 'img', 'wiki'))
os.makedirs(OUT, exist_ok=True)
for f in sorted(glob.glob(os.path.join(SRC, '*.png'))):
    name = os.path.basename(f)[:-4]
    Image.open(f).convert('RGB').resize((840, 560), Image.LANCZOS).save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82, method=6)
    print('wrote', name + '.webp')
