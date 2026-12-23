#!/usr/bin/env python3
"""Cuts every game picture on the site from the official art in tools/art/.
Writes mag/art/<name>.jpg (960x540: influences map, magazine pages) and mag/art/r_<name>-<width>.webp
(the plain page). Run: python3 tools/game_art.py, then node tools/pages.mjs for the magazine's pages.

Where each picture comes from (all belong to their owners and are credited on the site):
  sotc, ff7, ff12, ff15, ffx, cc, mh  the games' own art on PlayStation Store (image.api.playstation.com)
  ico     Fumito Ueda's cover painting (candb.com, the licensed print)
  boku, boku2  Sony's press screenshots of the PSP remake (inside-games.jp), 480x272: keep them small
  mono    still from Studio Ghibli's own gallery (ghibli.jp/works/mononoke), free to use within reason
"""
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'mag', 'art')
# name: (part of the picture to use as fractions left, top, width (height follows from 16:9), plain-page widths)
CUTS = {
    'sotc': (0, 0, 1, (800, 1600, 2400)), 'ico': (0, .345, 1, (480, 960)), 'ff7': (0, 0, 1, (800, 1600)),
    'mh': (.39, .16, .61, (480, 960)), 'ff12': (.2, .02, .72, (480, 960)), 'cc': (.33, .06, .6, (480, 960)),
    'boku': (.105, .03, .82, (480, 800)), 'boku2': (.09, .06, .8, ()), 'ff15': (0, 0, 1, ()), 'ffx': (0, .06, .47, ()), 'mono': (0, 0, 1, ()),
}
for name, (l, t, w, widths) in CUTS.items():
    im = Image.open(os.path.join(HERE, 'art', name + '-key-art.jpg')).convert('RGB')
    x, y, cw = round(l * im.width), round(t * im.height), round(w * im.width); ch = round(cw * 9 / 16)
    if y + ch > im.height: y = max(0, im.height - ch)
    im = im.crop((x, y, x + cw, min(im.height, y + ch)))
    size = (1200, 675) if name == 'sotc' else (960, 540)  # sotc.jpg is also the camera's screen
    im.resize(size, Image.LANCZOS).save(os.path.join(OUT, name + '.jpg'), quality=82, progressive=True)
    for px in widths: im.resize((px, px * 9 // 16), Image.LANCZOS).save(os.path.join(OUT, f'r_{name}-{px}.webp'), quality=72, method=6)
