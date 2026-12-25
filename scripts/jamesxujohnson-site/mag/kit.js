// Shared pieces for the five worlds. y is up. Shader colours are written as final screen colours.
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h), L = h => C(h).convertSRGBToLinear();
var seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
const mat = (c, r = .85, o = {}) => new THREE.MeshStandardMaterial({ color: L(c), roughness: r, ...o });
const glow = c => new THREE.MeshBasicMaterial({ color: L(c), toneMapped: false });
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const tex = (w, h, f) => { const t = new THREE.CanvasTexture(canvas(w, h, f)); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
const load = u => { const t = new THREE.TextureLoader().load(u); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
const put = (g, geo, m, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=p*2.03+vec2(17.,9.);a*=.5;}return s;}`;

// Sky: a dome with four colour stops, a sun or moon, and optional stars or tall summer clouds
function sky(S, o) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: C(o.stops[0]) }, b: { value: C(o.stops[1]) }, c: { value: C(o.stops[2]) }, d: { value: C(o.stops[3]) }, sun: { value: V(...o.sun).normalize() }, sc: { value: C(o.sunCol) }, disc: { value: o.disc || 0 }, stars: { value: o.stars || 0 }, clouds: { value: o.clouds || 0 }, t: { value: 0 }, ca: { value: C('#a8c2db') }, cb: { value: C('#fffbf2') }, glow: { value: 1 } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: NOISE + `varying vec3 p; uniform vec3 a,b,c,d,sun,sc; uniform vec3 ca,cb; uniform float disc,stars,clouds,t,glow;
    void main(){ vec3 n=normalize(p); float y=max(n.y,0.); vec3 k=mix(d,c,smoothstep(0.,.1,y)); k=mix(k,b,smoothstep(.06,.3,y)); k=mix(k,a,smoothstep(.22,.75,y));
      float s=max(dot(n,sun),0.); k+=sc*glow*(pow(s,6.)*.16+pow(s,40.)*.2); 
      if(stars>0.){ vec2 q=vec2(atan(n.x,-n.z)*70.,n.y*80.); vec2 i=floor(q); float r=h2(i); vec2 o2=fract(q)-.5-(vec2(h2(i+3.),h2(i+7.))-.5)*.7; k+=stars*step(.93,r)*smoothstep(.1,.0,length(o2))*smoothstep(.08,.4,y)*(.5+.5*sin(t*1.5+r*400.)); }
      if(clouds>0.){ vec2 q=vec2(atan(n.x,-n.z)*3.6+t*.004,n.y*4.6); float bank=smoothstep(.02,.1,n.y)*.0+1.; float f=fbm(q*1.6+vec2(2.3,0.)); float shape=f+.42-abs(q.y-.55-.7*ns(vec2(q.x*.8,4.)))*.62; float al=smoothstep(.55,.66,shape)*clouds; float lit=fbm(q*1.6+vec2(2.3,0.)+vec2(sun.x,.55)*.16); vec3 cc=mix(ca,cb,smoothstep(-.08,.13,f-lit+.03)); k=mix(k,mix(cc,d,.35*(1.-smoothstep(.0,.16,y))),al); }
      k=mix(k,sc,disc*smoothstep(.9990,.9993,s)); gl_FragColor=vec4(k,1.); }` });
  const o3 = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), m); o3.frustumCulled = false; o3.renderOrder = -10; S.add(o3); return m.uniforms;
}

// A field of grass: every blade is one instance, bent by the same travelling wind
function grass(S, n, place, o) {
  const g = new THREE.InstancedBufferGeometry(), v = [], ix = [], R = 3; for (let i = 0; i <= R; i++) { const y = i / R, w = .5 * (1 - y * y * .92); v.push(-w, y, 0, w, y, 0); if (i < R) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
  const off = [], ex = []; let c = 0, guard = 0; while (c < n && guard++ < n * 6) { const p = place(); if (!p) continue; off.push(p[0], p[1], p[2]); ex.push(rnd() * 6.283, p[3], rnd()); c++; }
  g.setAttribute('off', new THREE.InstancedBufferAttribute(new Float32Array(off), 3)); g.setAttribute('ex', new THREE.InstancedBufferAttribute(new Float32Array(ex), 3)); g.instanceCount = c;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, lo: { value: C(o.lo) }, hi: { value: C(o.hi) }, lit: { value: C(o.lit) }, haze: { value: C(o.haze) }, far: { value: o.far || 60 }, wd: { value: o.w || .05 }, wind: { value: o.wind === undefined ? 1 : o.wind }, lampAt: { value: V(0, 0, 0) }, lampC: { value: C('#ffa552') }, lampI: { value: 0 } },
    vertexShader: NOISE + `attribute vec3 off,ex; uniform float t,wd,wind; varying float y,g,di,r,lp; uniform vec3 lampAt; 
    void main(){ y=position.y; vec3 ld=off-lampAt; lp=exp(-dot(ld,ld)*.16); r=ex.z; float a=ex.x; vec3 p=vec3(position.x*wd*cos(a),0.,position.x*wd*sin(a)); float gu=ns(off.xz*.16-vec2(t*1.25,t*.35)); g=gu; float bend=(.18+gu*.85*wind+.07*sin(t*3.+ex.x*3.))*ex.y; vec2 lean=vec2(cos(a),sin(a))*.16*ex.y;
      p.x+=(bend+lean.x)*y*y; p.z+=(bend*.25+lean.y)*y*y; p.y=y*ex.y*(1.-.28*gu*y*wind); vec4 q=viewMatrix*vec4(p+off,1.); di=-q.z; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform vec3 lo,hi,lit,haze; uniform vec3 lampC; uniform float far,lampI; varying float y,g,di,r,lp; void main(){ vec3 c=mix(lo,hi,y*(.75+.35*r)); c=mix(c,lit,smoothstep(.45,.85,g)*y*.75); c=mix(c,haze,smoothstep(far*.15,far,di)*.85); c+=lampC*lampI*lp*(.12+.5*y)*(.7+.3*r); gl_FragColor=vec4(c,1.); }` });
  const o3 = new THREE.Mesh(g, m); o3.frustumCulled = false; S.add(o3); m.uniforms.geo = g; return m.uniforms;
}

// Leaves on soft round clumps, shaded as one mass so the tree reads like a painting
function leaves(S, blobs, per, o) {
  const g = new THREE.InstancedBufferGeometry(), s = o.size || .2; g.setAttribute('position', new THREE.Float32BufferAttribute([0, -s, 0, s * .55, 0, 0, 0, s, 0, -s * .55, 0, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const off = [], nn = [], ex = []; let c = 0; for (const [x, y, z, r, sy = .75] of blobs) { const k = Math.round(per * r * r); for (let i = 0; i < k; i++) { const u = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - u * u), d = r * (.72 + .34 * Math.pow(rnd(), .6)); off.push(x + q * Math.cos(a) * d, y + u * d * sy, z + q * Math.sin(a) * d); nn.push(q * Math.cos(a), u, q * Math.sin(a)); ex.push(rnd() * 6.283, rnd() * 6.283, rnd()); c++; } }
  for (const [k, a] of [['off', off], ['nn', nn], ['ex', ex]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), 3)); g.instanceCount = c;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, sun: { value: V(...o.sun).normalize() }, a: { value: C(o.dark) }, b: { value: C(o.mid) }, c: { value: C(o.light) } },
    vertexShader: `attribute vec3 off,nn,ex; uniform float t; uniform vec3 sun; varying float l; void main(){ float a=ex.x+.25*sin(t*2.+off.x*1.3+ex.y),b=ex.y; vec3 p=position; p=vec3(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a),0.); p=vec3(p.x*cos(b),p.y,p.x*sin(b)); vec3 o=off+vec3(.09*sin(t*1.1+off.y*.7),.03*sin(t*1.7+off.x),0.); l=dot(nn,sun)*.5+.5+(ex.z-.5)*.34; gl_Position=projectionMatrix*viewMatrix*vec4(p+o,1.); }`,
    fragmentShader: 'uniform vec3 a,b,c; varying float l; void main(){ gl_FragColor=vec4(l<.5?mix(a,b,smoothstep(.2,.5,l)):mix(b,c,smoothstep(.55,.95,l)),1.); }' });
  const o3 = new THREE.Mesh(g, m); o3.frustumCulled = false; S.add(o3); return m.uniforms;
}

// Distant ridges as flat washes of colour
function ridge(S, z, h, base, colour, k, fade) {
  const s = new THREE.Shape(), W = 260; s.moveTo(-W, -6); for (let i = 0; i <= 130; i++) { const x = -W + i * 4; s.lineTo(x, base + h * (.5 + .5 * Math.sin(x * .021 * k + z)) * (.6 + .4 * Math.sin(x * .053 * k + z * 2)) + h * .1 * Math.sin(x * .19 * k)); } s.lineTo(W, -6);
  const m = new THREE.ShaderMaterial({ uniforms: { a: { value: C(colour) }, b: { value: C(fade || colour) }, h: { value: h + base } }, vertexShader: 'varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 a,b; uniform float h; varying float y; void main(){ gl_FragColor=vec4(mix(b,a,smoothstep(0.,h*.8,y)),1.); }' });
  const o = new THREE.Mesh(new THREE.ShapeGeometry(s), m); o.position.z = z; o.frustumCulled = false; S.add(o); return o;
}


const screenC = canvas(960, 540, () => {}), screenTex = new THREE.CanvasTexture(screenC); screenTex.encoding = THREE.sRGBEncoding; screenTex.anisotropy = 4;
// The things that carry the site: magazine, letter, camera, lantern
// only marks the place: the real, opening magazine is laid over it by world.html
function magazine(w = 1.5, dim = 1) { const g = new THREE.Group(); g.userData = { w, dim }; return g; }
const letterTex = () => tex(900, 630, (g, w, h) => { g.fillStyle = '#f3e8cd'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(120,90,50,.3)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(w / 2, h * .3); g.lineTo(w, 0); g.stroke(); g.fillStyle = '#a5281c'; g.beginPath(); g.arc(w / 2, h * .28, 52, 0, 7); g.fill(); g.fillStyle = '#33231a'; g.textAlign = 'center'; g.font = '500 158px Fr,serif'; g.fillText('Newsletter', w / 2, h * .74); });
function letter(w = .9) { const p = mat('#e9dcbf'); const m = new THREE.Mesh(box(w, .015, w * .7), [p, p, new THREE.MeshStandardMaterial({ map: letterTex(), roughness: .9 }), p, p, p]); m.castShadow = m.receiveShadow = true; return m; }
function camera(s = .5) { const g = new THREE.Group(), b = mat('#2b2724', .6), a = mat('#b9b1a2', .35, { metalness: .4 }); put(g, box(1.5, .82, .42), b, 0, .5, 0); put(g, box(1.52, .16, .44), a, 0, .98, 0); put(g, box(.42, .2, .34), a, 0, 1.12, 0); put(g, cyl(.09, .09, .1), mat('#c23b28', .5), .52, 1.1, 0); put(g, box(1.2, .7, .02), mat('#0d0c0b', .4), 0, .5, .22);
  const sc = put(g, new THREE.PlaneGeometry(1.1, .62), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }), 0, .5, .235, false); g.scale.setScalar(s); return g; }
// Evenrift, the game James is making, in a game case of the PS2 years. No console logos: it is a PC game.
// Hidden since 25 Dec 2026, while the magazine itself is about Evenrift (James). Set to true to bring it and its name label back.
const GAME_CASE = false;
const coverArt = new Image(); if (GAME_CASE) coverArt.src = 'evenrift.webp';
const caseTex = () => { const t = tex(640, 910, () => {}), paint = () => { const g = t.image.getContext('2d'); g.fillStyle = '#17181d'; g.fillRect(0, 0, 640, 910); g.fillStyle = '#f3ead6'; g.font = '600 46px In,sans-serif'; g.fillText('PC', 36, 67);
  if (coverArt.naturalWidth) { g.imageSmoothingEnabled = false; g.drawImage(coverArt, 24, 0, 353, 450, 0, 96, 640, 814); } const q = g.createLinearGradient(0, 96, 0, 460); q.addColorStop(0, 'rgba(26,34,70,.82)'); q.addColorStop(1, 'rgba(26,34,70,0)'); g.fillStyle = q; g.fillRect(0, 96, 640, 370);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '600 158px Fr,serif'; g.fillText('Evenrift', 320, 268); g.textAlign = 'start'; t.needsUpdate = true; }; coverArt.addEventListener('load', paint); paint(); return t; };
const spineTex = () => tex(96, 910, (g, w, h) => { g.fillStyle = '#17181d'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); g.rotate(Math.PI / 2); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 66px Fr,serif'; g.fillText('Evenrift', 0, 4); });
function gameCase(h = .95) { const g = new THREE.Group(), w = h * .71, d = h * .085, p = mat('#121317', .35); put(g, box(w, h, d), p, 0, h / 2, 0); put(g, new THREE.PlaneGeometry(w * .965, h * .975), new THREE.MeshStandardMaterial({ map: caseTex(), roughness: .38 }), .004, h / 2, d / 2 + .003, false); const s = put(g, new THREE.PlaneGeometry(d * .86, h * .975), new THREE.MeshStandardMaterial({ map: spineTex(), roughness: .38 }), -w / 2 - .003, h / 2, 0, false); s.rotation.y = -Math.PI / 2; return g; }
const softDot = tex(128, 128, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,196,110,.75)'); q.addColorStop(.3, 'rgba(255,160,70,.25)'); q.addColorStop(1, 'rgba(255,140,50,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
function lantern(power = 1.6, reach = 9) { const g = new THREE.Group(), w = mat('#2c211a', .7); put(g, box(.5, .05, .5), w, 0, .03, 0); put(g, box(.56, .05, .56), w, 0, .78, 0); put(g, box(.3, .06, .3), w, 0, .84, 0); for (const x of [-.22, .22]) for (const z of [-.22, .22]) put(g, box(.035, .72, .035), w, x, .4, z); 
  const paper = new THREE.Mesh(box(.4, .7, .4), new THREE.MeshBasicMaterial({ toneMapped: false, map: tex(64, 128, (c, W, H) => { const q = c.createRadialGradient(32, 82, 4, 32, 74, 84); q.addColorStop(0, '#fff3cf'); q.addColorStop(.35, '#ffd68a'); q.addColorStop(1, '#d98a3c'); c.fillStyle = q; c.fillRect(0, 0, W, H); }) })); paper.position.y = .4; g.add(paper); const r = new THREE.Mesh(new THREE.TorusGeometry(.2, .014, 8, 28, Math.PI), w); r.position.y = .86; g.add(r);
  const l = new THREE.PointLight('#ffa552', power, reach, 1.7); l.position.set(0, .55, 0); g.add(l); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: .55 })); s.scale.setScalar(2.6); s.position.y = .42; g.add(s); g.on = 1; const lit = C('#ffffff'), out = C('#a8a397'); g.flick = t => { const f = g.on * (1 + .05 * Math.sin(t * 7) + .04 * Math.sin(t * 12.7)); l.intensity = power * f; s.material.opacity = .5 * f; paper.material.color.copy(out).lerp(lit, Math.min(1, g.on * 2)); }; return g; }
function shade(S, light, r = 6, size = 1024) { light.castShadow = true; light.shadow.mapSize.set(size, size); light.shadow.bias = -.0006; light.shadow.normalBias = .02; light.shadow.radius = 4; Object.assign(light.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: .5, far: 60 }); S.add(light, light.target); return light; }
