// The room around the magazine: a low table in a quiet, empty room, a tall opening to the sky and long linen curtains.
// Axes: x right, y away from you, z up. The table top is z = 0.
function buildRoom(S, R) {
  const col = h => new THREE.Color(h).convertSRGBToLinear();
  const mat = (h, r = .8, m = 0, more = {}) => new THREE.MeshStandardMaterial({ color: col(h), roughness: r, metalness: m, ...more });
  const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = (w, h, f) => { const t = new THREE.CanvasTexture(canvas(w, h, f)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t; };
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const add = (geo, m, x, y, z, parent = S, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o; };
  const box = (w, d, h) => new THREE.BoxGeometry(w, d, h);
  const upright = (geo) => geo.rotateX(Math.PI / 2); // cylinders and lathes stand on the table

  // --- wood -------------------------------------------------------------
  const grain = (g, x, y, w, h, base) => {
    g.fillStyle = base; g.fillRect(x, y, w, h);
    for (let i = 0; i < h * .55; i++) {
      let yy = y + rnd() * h; g.strokeStyle = `rgba(${rnd() < .6 ? '22,10,4' : '168,112,66'},${(.03 + rnd() * .1)})`; g.lineWidth = .6 + rnd() * 2;
      g.beginPath(); g.moveTo(x, yy); for (let q = x; q <= x + w; q += 64) { yy += (rnd() - .5) * 7; g.lineTo(q, Math.max(y + 2, Math.min(y + h - 2, yy))); } g.stroke();
    }
  };

  // --- low table: one thin dark top, four slim legs --------------------------------
  const FLOOR = -3.4, CEIL = 6.6, TW = 11.8, TD = 6.2, iron = mat('#4a3d33', .5, .15), brass = mat('#9c7a48', .45, .25);
  const table = new THREE.Group(); S.add(table);
  const top = tex(2048, 1024, (g, w, h) => ['#745a45', '#795f49', '#705641'].forEach((c, i) => grain(g, 0, i * h / 3, w, h / 3, c)));
  add(box(TW, TD, .2), [0, 0, 0, 0, 1, 0].map(k => k ? new THREE.MeshStandardMaterial({ map: top, roughness: .62 }) : mat('#634a38')), 0, 0, -.1, table);
  for (const x of [-1, 1]) for (const y of [-1, 1]) add(box(.24, .24, -FLOOR - .2), mat('#5a4331'), x * (TW / 2 - .5), y * (TD / 2 - .5), (FLOOR - .2) / 2, table);

  // --- the room turns as one piece. Its origin is on the floor, in the middle of the opening ---
  const room = new THREE.Group(); S.add(room);
  const HW = 4.5, TOP = 8.8, HIGH = CEIL - FLOOR, wallMat = new THREE.MeshStandardMaterial({ color: col('#b9b0a0'), roughness: 1, shadowSide: THREE.DoubleSide });
  const ws = new THREE.Shape(); ws.moveTo(-60, -1); ws.lineTo(30, -1); ws.lineTo(30, HIGH + 1); ws.lineTo(-60, HIGH + 1); ws.closePath();
  const hole = new THREE.Path(); hole.moveTo(-HW, 0); hole.lineTo(-HW, TOP); hole.lineTo(HW, TOP); hole.lineTo(HW, 0); hole.closePath(); ws.holes.push(hole);
  const wall = add(new THREE.ExtrudeGeometry(ws, { depth: 1.2, bevelEnabled: false }), wallMat, 0, 1.2, 0, room); wall.rotation.x = Math.PI / 2;
  add(box(1, 90, HIGH), wallMat, -17, -40, HIGH / 2, room, false);
  const boards = tex(1024, 1024, (g, w, h) => { for (let i = 0; i < 8; i++) { const y = i * h / 8, k = 150 + (i * 37 % 5) * 3; g.fillStyle = `rgb(${k + 8},${k - 12},${k - 38})`; g.fillRect(0, y, w, h / 8); for (let n = 0; n < 34; n++) { let yy = y + rnd() * h / 8; g.strokeStyle = `rgba(${rnd() < .5 ? '96,70,46' : '196,172,140'},.09)`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); g.moveTo(0, yy); for (let x = 64; x <= w; x += 64) { yy += (rnd() - .5) * 2.4; g.lineTo(x, yy); } g.stroke(); } g.fillStyle = 'rgba(62,42,26,.42)'; g.fillRect(0, y, w, 2); } });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping; boards.repeat.set(4, 8); boards.anisotropy = 8;
  const floorGeo = new THREE.PlaneGeometry(90, 90); { const uv = floorGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i)); } // boards run towards the light
  add(floorGeo, new THREE.MeshStandardMaterial({ map: boards, roughness: .6 }), 0, -43, 0, room, false);
  add(box(140, 90, 1), new THREE.MeshStandardMaterial({ color: col('#b5ada0'), roughness: 1, shadowSide: THREE.DoubleSide }), 0, -43, HIGH + .5, room);
  const skyC = canvas(512, 256, () => {}), skyT = new THREE.CanvasTexture(skyC); skyT.encoding = THREE.sRGBEncoding; const sky = new THREE.Mesh(new THREE.PlaneGeometry(70, 50), new THREE.MeshBasicMaterial({ toneMapped: false, map: skyT })); sky.rotation.x = Math.PI / 2; sky.position.set(0, 14, 5); room.add(sky);

  // --- curtains: each strip is a hanging chain, so the cloth keeps its length as the wind lifts it ---
  const NX = 54, NY = 30, LEN = 9.7, linen = new THREE.MeshStandardMaterial({ color: col('#f1ece2'), roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .9 });
  linen.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse = diffuseColor.rgb * directionalLights[0].color * (.19 + .25 * abs(dot(geometry.normal, directionalLights[0].direction))); // sun through the weave, the same from either side
    #endif`); };
  const curtains = [{ s: -1, w: 5.2, power: 1.45, ph: 0 }, { s: 1, w: 3, power: .85, ph: 1.9 }].map(c => { c.m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, NX, NY), linen); c.m.frustumCulled = false; c.m.castShadow = c.s < 0; // one moving edge in the patch of light is enough
    c.m.receiveShadow = false; room.add(c.m); return c; });
  const blow = t => curtains.forEach(({ m, s, w, power, ph }) => {
    const p = m.geometry.attributes.position, ds = LEN / NY, gust = power * (.74 + .2 * Math.sin(t * .5 + ph) + .12 * Math.sin(t * 1.13 + ph * 2));
    for (let i = 0; i <= NX; i++) { const u = i / NX, free = .35 + .65 * Math.sin(Math.min(1, u * 1.1) * Math.PI * .62); // the wall side holds on, the middle flies
      let y = -.25, z = TOP + .75, spread = 0; const pleat = Math.sin(u * w * 6.4 + ph + .5 * Math.sin(u * 9));
      for (let j = 0; j <= NY; j++) { const v = j / NY; if (j) { const a = gust * free * (.16 + 1.5 * Math.pow(v, 1.25)) + Math.sin(v * 4.6 - t * 1.75 + u * 2.1 + ph) * .3 * v * (.4 + gust); y -= Math.sin(a) * ds; z -= Math.cos(a) * ds; spread += Math.sin(Math.max(0, a)) * ds; }
        const k = pleat * (.2 - .08 * v) + Math.sin(u * 5 - t * .9 + v * 2) * .16 * v;
        p.setXYZ(j * (NX + 1) + i, s * (HW + .55 - u * (w + spread * .16)) - spread * .22, y + k, Math.max(.04, z)); } }
    p.needsUpdate = true; m.geometry.computeVertexNormals();
  });

  // --- the lantern: a carrying handle, four posts, glass and one flame ------------
  const lamp = new THREE.Group(); S.add(lamp);
  const turn = (pts, m) => add(upright(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 32)), m, 0, 0, 0, lamp);
  turn([[0, 0], [.72, 0], [.74, .1], [.6, .2], [.56, .3], [0, .3]], iron); turn([[.6, 1.72], [.66, 1.76], [.62, 1.86], [.34, 2.08], [.26, 2.12], [.26, 2.26], [.32, 2.3], [.1, 2.42], [0, 2.44]], iron);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; add(upright(new THREE.CylinderGeometry(.04, .04, 1.5, 8)), iron, Math.cos(a) * .55, Math.sin(a) * .55, 1.02, lamp); }
  const glass = turn([[.44, .3], [.5, .7], [.5, 1.35], [.44, 1.74]], new THREE.MeshStandardMaterial({ color: col('#ffd9a0'), transparent: true, opacity: .16, roughness: .1, emissive: col('#ff9a3c'), emissiveIntensity: .5, side: THREE.DoubleSide, depthWrite: false })); glass.castShadow = false;
  turn([[0, .3], [.17, .3], [.16, .72], [0, .74]], mat('#efe2c4', .6, 0, { emissive: col('#e08a3a'), emissiveIntensity: .5 }));
  const handle = add(new THREE.TorusGeometry(.62, .035, 8, 40, Math.PI), iron, 0, 0, 2.0, lamp); handle.rotation.set(Math.PI / 2 - .22, 0, 0); handle.scale.set(1, 1.25, 1);
  const sprite = (w, h, z, add2, f) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(128, 128, f), transparent: true, depthWrite: false, blending: add2 ? THREE.AdditiveBlending : THREE.NormalBlending })); o.scale.set(w, h, 1); o.position.z = z; lamp.add(o); return o; };
  const halo = sprite(5.2, 5.2, 1.1, true, g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,170,80,.6)'); q.addColorStop(.3, 'rgba(255,130,50,.2)'); q.addColorStop(1, 'rgba(255,110,30,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const flame = sprite(.44, .8, 1.06, false, g => { const q = g.createRadialGradient(64, 86, 4, 64, 78, 52); q.addColorStop(0, '#fffbe6'); q.addColorStop(.45, 'rgba(255,204,96,.97)'); q.addColorStop(1, 'rgba(255,124,34,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(64, 4); g.bezierCurveTo(108, 66, 102, 118, 64, 122); g.bezierCurveTo(26, 118, 20, 66, 64, 4); g.fill(); });

  // --- the camera: videos play on its screen -------------------------------------
  const cam = new THREE.Group(); S.add(cam);
  const vc = canvas(960, 540, () => {}), vt = new THREE.CanvasTexture(vc); vt.encoding = THREE.sRGBEncoding; vt.anisotropy = 4;
  const hide = new THREE.MeshStandardMaterial({ roughness: .9, map: tex(256, 256, (g, w, h) => { g.fillStyle = '#5d3020'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '20,8,4' : '170,100,64'},${rnd() * .22})`; g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 2.6, 0, 7); g.fill(); } }) });
  add(box(2.9, .62, 1.72), hide, 0, .35, .95, cam); add(box(2.94, .66, .16), brass, 0, .35, 1.83, cam); add(box(2.94, .66, .12), brass, 0, .35, .07, cam);
  add(box(.9, .56, .42), brass, -.1, .35, 2.08, cam); add(box(.5, .06, .24), mat('#15110d', .3), -.1, .05, 2.09, cam);
  add(upright(new THREE.CylinderGeometry(.24, .24, .18, 20)), brass, .95, .35, 2, cam); add(upright(new THREE.CylinderGeometry(.16, .16, .16, 20)), mat('#a8291c', .4), -1.05, .35, 1.98, cam);
  add(new THREE.CylinderGeometry(.68, .74, 1, 28), brass, -.1, 1.1, .95, cam);
  add(box(2.42, .1, 1.44), mat('#1a1410', .5), -.15, 0, .96, cam);
  const screen = add(new THREE.PlaneGeometry(2.22, 1.25), new THREE.MeshBasicMaterial({ map: vt, toneMapped: false }), -.15, -.06, .96, cam, false); screen.rotation.x = Math.PI / 2;
  for (const z of [.55, .95, 1.35]) { const b = add(new THREE.CylinderGeometry(.11, .11, .1, 16), brass, 1.24, .02, z, cam); }
  cam.traverse(o => o.userData.id = 'video');

  // --- light: a low sun through the opening, soft shade everywhere else, one small warm flame ---
  S.background = col('#3a3a38');
  const hemi = new THREE.HemisphereLight('#a9b9ca', '#7d6a58', .25); S.add(hemi);
  const sun = new THREE.DirectionalLight('#ffe3ba', 2.7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0008; sun.shadow.normalBias = .04; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -30, right: 26, top: 14, bottom: -14, near: 1, far: 90 }); sun.shadow.camera.up.set(0, 0, 1); S.add(sun, sun.target);
  const day2 = new THREE.PointLight('#d8e6f0', .5, 30, 1.4); day2.position.set(-1.5, -5, 6); room.add(day2);
  const lampLight = new THREE.SpotLight('#ffcf98', 1.6, 22, .62, 1, 1); lampLight.position.set(-3.4, -5.5, 8.5); lampLight.target.position.set(0, -.8, 0); S.add(lampLight, lampLight.target);
  const near = new THREE.PointLight('#ff9a45', 1.3, 11, 1.6); lamp.add(near); near.position.set(0, -.5, 1.5);

  // The same room at every hour: the patch of light on the floor is sun, dusk or moon, and the lantern carries the night
  let glowK = 1; const stars = Array.from({ length: 70 }, () => [rnd() * 512, rnd() * 170, .5 + rnd() * .8]);
  const light = s => { const o = lookAt(s.alt), { moon, day } = paintSky(null, s, o), g = skyC.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256), up = ease3(4, 24, s.alt), css = (c, h) => '#' + c.clone().lerp(new THREE.Color(h), up).getHexString();
    l.addColorStop(.2, css(o.sky[1], '#93bdd8')); l.addColorStop(.46, css(o.sky[2], '#bcd8e4')); l.addColorStop(.66, css(o.sky[3], '#dde8e6')); g.fillStyle = l; g.fillRect(0, 0, 512, 256); if (o.stars > .05) for (const [x, y, r] of stars) { g.fillStyle = `rgba(255,255,255,${o.stars * .8})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } skyT.needsUpdate = true;
    toLin(sun.color, o.dir); sun.intensity = moon ? .95 : s.alt < 0 ? .6 : 1.3 + 1.4 * ease3(0, 12, s.alt); toLin(hemi.color, o.hs); hemi.intensity = .13 + .14 * day; toLin(day2.color, o.sky[2]); day2.intensity = .16 + .36 * day; glowK = .75 + .75 * o.lamp; lampLight.intensity = 1.25 + .5 * day + .1 * o.lamp; };
  return { light, add, box, mat, tex, canvas, rnd, grain, brass, table, room, lamp, sun, FLOOR, cam, screen, vc, vt,
    move(t) { blow(t); const f = .04 * Math.sin(t * 7.3) + .03 * Math.sin(t * 12.1 + 1) + .02 * Math.sin(t * 19); near.intensity = 1.3 * glowK * (1 + f * 2); halo.material.opacity = (.55 + f * 2) * Math.min(1.15, glowK); flame.scale.set(.44 + f * .3, .8 + f * 1.6, 1); } };
}
