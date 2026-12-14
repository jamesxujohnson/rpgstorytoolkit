#!/usr/bin/env python3
"""Makes the record pictures for the landing-page wiki screenshots from the
Evenrift art in brand/ (no spoilers: only what's already in public banners).
Writes PNGs into the folder given as the first argument (default /tmp/wiki-shot-images)."""
import os, sys
from PIL import Image, ImageDraw

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'brand'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/wiki-shot-images'
os.makedirs(OUT, exist_ok=True)
G = lambda p: Image.open(os.path.join(ROOT, p)).convert('RGBA')


def cover():
    sky = G('game_assets/scenes/day_sky.png')
    lake = G('game_assets/scenes/lake_background.png')
    lake = lake.crop((0, 142, 1000, 335))
    lake = lake.resize((1920, int(lake.height * 1.92)), Image.NEAREST)
    cum = G('game_assets/props/cumulus.png')
    c = sky.copy()
    c.alpha_composite(cum.resize((1500, int(263 * 1.5)), Image.NEAREST), (300, 40))
    ImageDraw.Draw(c).rectangle((0, 620, 1920, 720), fill=(51, 72, 58, 255))
    c.alpha_composite(lake, (0, 720 - lake.height + 30))
    return c.convert('RGB')


def portrait(sheet, frame_w, bg_top, bg_bottom, size=320):
    s = G(sheet)
    f = s.crop((0, 0, frame_w, s.height))
    f = f.crop(f.getbbox())
    scale = max(1, int(size * 0.72 / max(f.size)))
    f = f.resize((f.width * scale, f.height * scale), Image.NEAREST)
    bg = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(bg)
    for y in range(size):
        t = y / (size - 1)
        d.line((0, y, size, y), fill=tuple(int(a + (b - a) * t) for a, b in zip(bg_top, bg_bottom)) + (255,))
    bg.alpha_composite(f, ((size - f.width) // 2, size - f.height - size // 12))
    return bg.convert('RGB')


def scene(path, box=None, width=960):
    im = G(path)
    if box:
        im = im.crop(box)
    h = int(im.height * width / im.width)
    return im.resize((width, h), Image.NEAREST).convert('RGB')


cover().save(os.path.join(OUT, 'cover.png'))
portrait('game_assets/characters/sil_idle.png', 32, (244, 196, 180), (150, 110, 150)).save(os.path.join(OUT, 'aria.png'))
portrait('game_assets/characters/brother_idle.png', 32, (170, 200, 170), (60, 90, 80)).save(os.path.join(OUT, 'theron.png'))
portrait('game_assets/props/crow_landed.png', 40, (70, 60, 100), (25, 20, 40)).save(os.path.join(OUT, 'vesk.png'))
scene('desert_campsite_night.png', (0, 160, 1120, 720)).save(os.path.join(OUT, 'emberfall.png'))
scene('game_assets/scenes/lake_background.png', (0, 142, 1000, 335)).save(os.path.join(OUT, 'gloomwood.png'))
portrait('game_assets/props/metal_firepit_fire_loop.png', 20, (90, 50, 40), (30, 18, 20)).save(os.path.join(OUT, 'blade.png'))
print('wrote', OUT)
