// Renders assets/img/og.jpg (1200x630 share image). Run: node tools/og.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // global install is fine (NODE_PATH)
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
const H = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const A = 'file://' + path.join(H, 'assets');
const HTML = `<!DOCTYPE html><html><head><style>
@font-face{font-family:F;src:url(${A}/fonts/fraunces-latin.woff2)}@font-face{font-family:I;src:url(${A}/fonts/inter-latin.woff2)}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#16130f;color:#f3ece0;font-family:I;display:flex;align-items:center;padding:0 80px;gap:64px}
.l{flex:1}.ph{position:relative;width:150px;height:150px}.ph img.me{width:150px;height:150px;border-radius:50%}
.ph .sil{position:absolute;right:-8px;bottom:-4px;width:54px;height:54px;border-radius:14px;border:4px solid #16130f;image-rendering:pixelated;background:#211d18}
h1{font:500 64px/1.05 F;letter-spacing:-.02em;margin:32px 0 14px}p{font-size:26px;color:#c9beae;line-height:1.4}
.u{margin-top:28px;font-size:22px;color:#e8844c;font-weight:600}
.r{display:flex;flex-direction:column;gap:22px;width:420px}.c{border-radius:18px;overflow:hidden;border:1px solid rgba(255,255,255,.12);background:#211d18}
.c img{display:block;width:100%;height:190px;object-fit:cover}.c.px img{image-rendering:pixelated}.c b{display:block;padding:12px 18px;font-size:22px}
</style></head><body><div class="l"><div class="ph"><img class="me" src="${A}/img/james.jpg"><img class="sil" src="${A}/img/sil.png"></div>
<h1>James Xu-Johnson</h1><p>Solo game developer. Making Evenrift and RPG Story Toolkit.</p><div class="u">jamesxujohnson.com</div></div>
<div class="r"><div class="c px"><img src="${A}/img/evenrift.webp"><b>Evenrift</b></div><div class="c"><img src="${A}/img/rpgst.webp"><b>RPG Story Toolkit</b></div></div></body></html>`;
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 630 } });
const tmp = path.join(H, 'tools', '_og.html'); fs.writeFileSync(tmp, HTML); await pg.goto('file://' + tmp); await pg.waitForTimeout(500);
await pg.screenshot({ path: path.join(H, 'assets', 'img', 'og.jpg'), type: 'jpeg', quality: 88 }); await b.close(); fs.unlinkSync(tmp);
