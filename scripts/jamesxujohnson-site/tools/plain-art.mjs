// Draws the pictures of the plain magazine (/read/ and the other languages) from tools/art/*.svg:
// mag/art/r_<name>-<width>.webp. They are soft drawings, so even the widest is a few KB.
// Run: node tools/plain-art.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const here = path.dirname(new URL(import.meta.url).pathname), out = path.join(here, '../mag/art'), WIDE = ['ff7', 'boku'];
const b = await chromium.launch();
for (const n of ['ico', 'ff7', 'mh', 'ff12', 'cc', 'boku']) {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 }), png = `/tmp/plain-${n}.png`;
  await p.setContent('<body style="margin:0">' + fs.readFileSync(path.join(here, 'art', n + '.svg'), 'utf8')); await p.screenshot({ path: png }); await p.close();
  execFileSync('python3', ['-I', '-c', `
from PIL import Image
i=Image.open('${png}').convert('RGB')
for w in ${JSON.stringify(WIDE.includes(n) ? [800, 1600, 2400] : [480, 960])}: i.resize((w,w*9//16),3).save('${out}/r_${n}-%d.webp'%w,quality=80,method=6)`]);
}
await b.close();
// Shadow of the Colossus is the game's own key art (PlayStation, 2018), not a drawing.
execFileSync('python3', ['-I', '-c', `
from PIL import Image
i=Image.open('${here}/art/sotc-key-art.jpg').convert('RGB')
for w in [800, 1600, 2400]: i.resize((w,w*9//16),3).save('${out}/r_sotc-%d.webp'%w,quality=72,method=6)`]);
