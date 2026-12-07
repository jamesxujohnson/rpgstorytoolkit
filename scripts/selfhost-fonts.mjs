// Self-hosts the Google Fonts used by one HTML page (Node 18+).
//   node selfhost-fonts.mjs /path/to/site/index.html            # dry run: shows what would change
//   node selfhost-fonts.mjs /path/to/site/index.html --write    # downloads fonts, patches the page
// Touches ONLY the fonts.googleapis.com / fonts.gstatic.com <link> lines. Aborts if the page
// doesn't look as expected. Writes woff2 files (latin + latin-ext subsets) to <site>/fonts/gf-*.woff2,
// replaces the links with an inline <style> of @font-face rules pointing at /fonts/, and keeps a
// backup at index.html.bak-fonts. Upload the patched page and the fonts/ folder.
import fs from 'node:fs'; import path from 'node:path';
const [file, flag] = process.argv.slice(2);
const write = flag === '--write';
const die = (m) => { console.error('ABORT: ' + m); process.exit(1); };
if (!file || !fs.existsSync(file)) die('give the path to the page');
const html = fs.readFileSync(file, 'utf8');
const lines = html.split('\n');
const sheetIdx = lines.map((l, i) => [l, i]).filter(([l]) => /<link[^>]+href="https:\/\/fonts\.googleapis\.com\/css2?\?[^"]+"[^>]*>/.test(l) && /rel="stylesheet"/.test(l));
if (sheetIdx.length !== 1) die(`expected 1 Google Fonts stylesheet line, found ${sheetIdx.length}`);
const [sheetLine, si] = sheetIdx[0];
if ((sheetLine.match(/<link/g) || []).length !== 1) die('stylesheet line holds more than one tag');
const cssUrl = sheetLine.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
const pre = lines.map((l, i) => [l, i]).filter(([l]) => /^\s*<link[^>]+rel="preconnect"[^>]+href="https:\/\/fonts\.(googleapis|gstatic)\.com\/?"[^>]*>\s*$/.test(l)).map(([, i]) => i);
const others = lines.filter((l, i) => /fonts\.(googleapis|gstatic)\.com/.test(l) && i !== si && !pre.includes(i));
if (others.length) die('other Google Fonts references found, handle by hand:\n' + others.join('\n'));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA } })).text();
const blocks = [...css.matchAll(/\/\* ([a-z-]+) \*\/\s*(@font-face \{[\s\S]*?\})/g)].filter((m) => m[1] === 'latin' || m[1] === 'latin-ext');
if (!blocks.length) die('Google returned no latin font faces');
const groups = new Map();
for (const [, subset, b] of blocks) {
  const fam = b.match(/font-family: '([^']+)'/)[1], sty = b.match(/font-style: (\w+)/)[1];
  const w = +b.match(/font-weight: (\d+)/)[1], url = b.match(/url\((\S+?)\)/)[1], rng = b.match(/unicode-range: ([^;]+);/)[1];
  const k = [fam, sty, url, rng, subset].join('|');
  if (!groups.has(k)) groups.set(k, { fam, sty, url, rng, subset, ws: [] });
  groups.get(k).ws.push(w);
}
const fontsDir = path.join(path.dirname(file), 'fonts');
const faces = [];
for (const g of groups.values()) {
  const name = 'gf-' + g.fam.toLowerCase().replace(/ /g, '-') + (g.sty === 'italic' ? '-italic' : '') + '-' + g.subset + (groups.size && [...groups.values()].filter((x) => x.fam === g.fam && x.sty === g.sty && x.subset === g.subset).length > 1 ? '-' + Math.min(...g.ws) : '') + '.woff2';
  const lo = Math.min(...g.ws), hi = Math.max(...g.ws);
  faces.push(`@font-face{font-family:'${g.fam}';font-style:${g.sty};font-weight:${lo === hi ? lo : lo + ' ' + hi};font-display:swap;src:url(/fonts/${name}) format('woff2');unicode-range:${g.rng.replace(/, /g, ',')}}`);
  if (write) {
    fs.mkdirSync(fontsDir, { recursive: true });
    const buf = Buffer.from(await (await fetch(g.url)).arrayBuffer());
    if (buf.length < 1000 || buf.toString('latin1', 0, 4) !== 'wOF2') die('bad download ' + g.url);
    fs.writeFileSync(path.join(fontsDir, name), buf);
    console.log('font ', name, buf.length, 'bytes');
  } else console.log('would write fonts/' + name);
}
const indent = sheetLine.match(/^\s*/)[0];
const style = `${indent}<!-- Self-hosted fonts (were Google Fonts, which is blocked in mainland China). -->\n${indent}<style>\n${faces.join('\n')}\n${indent}</style>`;
const out = lines.map((l, i) => (i === si ? style : l)).filter((_, i) => !pre.includes(i)).join('\n');
console.log(`replace line ${si + 1}: ${sheetLine.trim()}`);
pre.forEach((i) => console.log(`remove line ${i + 1}: ${lines[i].trim()}`));
if (write) {
  fs.writeFileSync(file + '.bak-fonts', html);
  fs.writeFileSync(file, out);
  console.log('patched', file, '(backup at', file + '.bak-fonts)');
} else console.log('dry run only; add --write to apply');
