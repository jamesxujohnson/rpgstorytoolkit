// Every sound is made here in code, so there is nothing to download and nothing to license.
// Browsers stay silent until the first click or key press. The mute choice is remembered.
const Snd = { ctx: null, on: true, loops: {} };
try { Snd.on = localStorage.getItem('jxj_sound') !== 'off'; } catch { }
const soundOn = () => Snd.on;
const soundToggle = () => { Snd.on = !Snd.on; try { localStorage.setItem('jxj_sound', Snd.on ? 'on' : 'off'); } catch { } wake(); if (Snd.ctx) Snd.out.gain.setTargetAtTime(Snd.on ? .8 : 0, Snd.ctx.currentTime, .06); return Snd.on; };

const noise = () => { const c = Snd.ctx, b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
const node = (type, props = {}, to = Snd.out) => { const n = Snd.ctx['create' + type](); for (const k in props) n[k] instanceof AudioParam ? n[k].value = props[k] : n[k] = props[k]; if (to) n.connect(to); return n; };

// one-shot building blocks
const hiss = ({ t = 0, len = .3, f0 = 1500, f1 = f0, q = .8, g = .2, type = 'bandpass', rise = .02 }) => { const c = Snd.ctx, s = c.currentTime + t, a = node('Gain', { gain: 0 }), f = node('BiquadFilter', { type, Q: q }, a), n = node('BufferSource', { buffer: Snd.noise }, f); f.frequency.setValueAtTime(f0, s); f.frequency.exponentialRampToValueAtTime(f1, s + len); a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(g, s + rise); a.gain.exponentialRampToValueAtTime(.0004, s + len); n.start(s, Math.random() * 3); n.stop(s + len + .05); };
const tone = ({ t = 0, f = 440, f1 = f, len = 1, g = .1, type = 'sine', rise = .005, wet = 1 }) => { const c = Snd.ctx, s = c.currentTime + t, a = node('Gain', { gain: 0 }), o = node('Oscillator', { type }, a); if (wet) a.connect(Snd.echo); o.frequency.setValueAtTime(f, s); if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, s + len); a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(g, s + rise); a.gain.exponentialRampToValueAtTime(.0002, s + len); o.start(s); o.stop(s + len + .05); };
const bell = (f, g = .05, t = 0) => { tone({ f, g, t, len: 2.6 }); tone({ f: f * 2.76, g: g * .35, t, len: 1.1 }); tone({ f: f * 5.4, g: g * .12, t, len: .4 }); };
const NOTES = [293.7, 329.6, 392, 440, 493.9, 587.3, 659.3, 784, 880, 987.8, 1174.7, 1318.5]; // D major pentatonic

const FX = {
  page() { hiss({ len: .42, f0: 900, f1: 3800, g: .3, q: .7, rise: .13 }); hiss({ t: .3, len: .3, f0: 3200, f1: 700, g: .2, q: .6, rise: .03 }); for (let i = 0; i < 5; i++) hiss({ t: .06 + i * .07 + Math.random() * .03, len: .04, f0: 4200 + Math.random() * 2500, g: .1, q: 2, rise: .003 }); tone({ t: .52, f: 120, f1: 70, len: .1, g: .1, wet: 0 }); },
  paper() { for (let i = 0; i < 8; i++) hiss({ t: i * .035 + Math.random() * .03, len: .07, f0: 2200 + Math.random() * 4000, g: .1 + Math.random() * .08, q: 1.4, rise: .004 }); },
  shutter() { hiss({ len: .035, f0: 3600, g: .4, q: 1.2, rise: .002 }); tone({ f: 230, f1: 110, len: .05, g: .18, type: 'square', wet: 0 }); hiss({ t: .1, len: .05, f0: 2100, g: .32, q: 1.2, rise: .002 }); },
  tap() { tone({ f: 520, f1: 330, len: .09, g: .13, type: 'triangle', wet: 0 }); },
  sent() { [5, 7, 8, 10].forEach((n, i) => bell(NOTES[n], .07, i * .11)); },
  chime() { const n = 7 + Math.floor(Math.random() * 5); bell(NOTES[n] * 2, .022); if (Math.random() < .6) bell(NOTES[Math.max(0, n - 2)] * 2, .015, .22 + Math.random() * .3); },
  star(i) { tone({ f: NOTES[i % 12], len: .9, g: .045, type: 'triangle' }); },
  chord(i) { [0, 2, 4].forEach((d, k) => tone({ t: k * .06, f: NOTES[(i + d) % 12], len: 1.8, g: .08, type: 'triangle' })); hiss({ len: .5, f0: 400, f1: 1500, g: .05, rise: .2 }); },
  thread(i) { for (let k = 0; k < 5; k++) tone({ t: k * .09, f: NOTES[(i + k * 2) % 12], len: 1.3, g: .055, type: 'triangle' }); },
  crackle() { hiss({ len: .012 + Math.random() * .03, f0: 1200 + Math.random() * 3600, g: .05 + Math.random() * .13, q: 2.5, rise: .001 }); },
  bird() { const b = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) tone({ t: i * (.11 + Math.random() * .05), f: b * (1 + Math.random() * .25), f1: b * (.85 + Math.random() * .5), len: .09, g: .022, rise: .02 }); },
  gull() { for (let i = 0; i < 3; i++) tone({ t: i * .34, f: 1250, f1: 820, len: .28, g: .02, type: 'triangle', rise: .06 }); },
  wave() { hiss({ len: 5.2, f0: 300, f1: 900, g: .2, q: .3, type: 'lowpass', rise: 2.1 }); hiss({ t: 1.7, len: 3.4, f0: 1800, f1: 3200, g: .045, q: .4, rise: .8 }); },
  lap() { hiss({ len: .9, f0: 420, f1: 260, g: .1, q: .8, rise: .35 }); },
  rail() { [0, .16, .92, 1.08].forEach(t => { tone({ t, f: 92, f1: 58, len: .1, g: .13, wet: 0 }); hiss({ t, len: .05, f0: 900, g: .07, q: 1, rise: .003 }); }); },
  drip() { tone({ f: 900 + Math.random() * 900, f1: 500, len: .07, g: .03 }); },
  fold() { FX.paper(); hiss({ len: .5, f0: 500, f1: 1800, g: .09, rise: .2 }); },
  chirp() { const f = 4100 + Math.random() * 500; for (let i = 0; i < 4; i++) tone({ t: i * .055, f, len: .045, g: .02, rise: .012, wet: 0 }); }
};
const snd = (name, arg) => { if (Snd.ctx && Snd.on && Snd.ctx.state === 'running' && !document.hidden) FX[name](arg); };

// continuous sounds
const loop = (name, v) => { const l = Snd.loops[name]; if (l) l.gain.setTargetAtTime(v, Snd.ctx.currentTime, .25); };
const addLoop = (name, type, freq, q) => { const g = Snd.loops[name] = node('Gain', { gain: 0 }), f = node('BiquadFilter', { type, frequency: freq, Q: q }, g); node('BufferSource', { buffer: Snd.noise, loop: true }, f).start(0, Math.random() * 3); return f; };
const every = (lo, hi, f) => { const go = () => setTimeout(() => { f(); go(); }, lo + Math.random() * (hi - lo)); go(); };
let camp = 0, night = 0;

const PAGE = (location.pathname.match(/(room|road|map)/) || [])[0];
const start = () => {
  const c = Snd.ctx; Snd.noise = noise(); Snd.out = node('Gain', { gain: Snd.on ? .8 : 0 }, null); const comp = node('DynamicsCompressor', { threshold: -14, ratio: 6 }, c.destination); Snd.out.connect(comp); Snd.meter = node('Analyser', { fftSize: 2048 }, null); comp.connect(Snd.meter);
  Snd.echo = node('Gain', { gain: .35 }, null); const d = node('Delay', { delayTime: .31 }, null), fb = node('Gain', { gain: .38 }, d), lp = node('BiquadFilter', { type: 'lowpass', frequency: 2200 }, fb); Snd.echo.connect(d); d.connect(lp); d.connect(Snd.out);
  const wind = addLoop('wind', 'bandpass', 420, .7), gust = node('Oscillator', { frequency: .09 }, null), depth = node('Gain', { gain: 170 }, wind.frequency); gust.connect(depth); gust.start();
  if (PAGE === 'road') {
    addLoop('tyres', 'lowpass', 260, .4); const g = Snd.loops.engine = node('Gain', { gain: 0 }), f = Snd.engF = node('BiquadFilter', { type: 'lowpass', frequency: 190, Q: 1 }, g); Snd.eng = [node('Oscillator', { type: 'sawtooth', frequency: 38 }, f), node('Oscillator', { type: 'square', frequency: 57.4 }, f)]; Snd.eng.forEach(o => o.start());
    addLoop('fire', 'lowpass', 420, .5); every(40, 260, () => Math.random() < camp && snd('crackle')); every(700, 2400, () => Math.random() < night && snd('chirp'));
  } else if (PAGE === 'map') {
    loop('wind', .018); const g = Snd.loops.pad = node('Gain', { gain: 0 }), f = node('BiquadFilter', { type: 'lowpass', frequency: 620 }, g); [146.8, 147.3, 220, 293.1].forEach(q => node('Oscillator', { type: 'triangle', frequency: q }, f).start()); loop('pad', .028); every(5000, 11000, () => snd('star', Math.floor(Math.random() * 12)));
  } else if (typeof WORLD === 'string' && WORLD) {
    if (WORLD === 'hill') { loop('wind', .2); every(1600, 6500, () => Snd.dark ? snd('chirp') : snd('bird')); every(700, 2600, () => Snd.dark && snd('chirp')); }
    if (WORLD === 'island') { loop('wind', .04); snd('wave'); every(4300, 5600, () => snd('wave')); every(9000, 21000, () => snd('gull')); }
    if (WORLD === 'water') { loop('wind', .035); every(1500, 4200, () => snd('lap')); every(8000, 17000, () => snd('chime')); }
    if (WORLD === 'train') { addLoop('rumble', 'lowpass', 130, .5); loop('rumble', .3); loop('wind', .05); every(2300, 2300, () => snd('rail')); }
    if (WORLD === 'rain') { addLoop('rain', 'highpass', 1400, .3); loop('rain', .045); addLoop('roof', 'lowpass', 480, .4); loop('roof', .1); every(500, 1700, () => snd('drip')); }
    if (WORLD === 'popup') loop('wind', .015);
  } else { if (!window.PLAIN) { loop('wind', .17); every(180, 1100, () => snd('crackle')); every(7000, 15000, () => snd('chime')); } }
};
const wake = () => { if (!Snd.ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; Snd.ctx = new A(); start(); } if (Snd.ctx.state !== 'running') Snd.ctx.resume(); };
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => Snd.on && wake(), true);
document.addEventListener('visibilitychange', () => { if (Snd.ctx) document.hidden ? Snd.ctx.suspend() : Snd.on && Snd.ctx.resume(); });

// The road: v = which stop we are near, speed = how fast the jeep is moving
let lastStop = 0;
const roadSound = (v, speed) => { const s = Math.min(1, speed / 9); if (!Snd.ctx) { lastStop = Math.round(v); return; } const near = k => Math.max(0, 1 - Math.abs(v - k) * 1.6);
  loop('tyres', s * .3); loop('engine', .035 + s * .075); Snd.eng.forEach((o, i) => o.frequency.setTargetAtTime([38, 57.4][i] * (1 + s * 1.3), Snd.ctx.currentTime, .15)); Snd.engF.frequency.setTargetAtTime(190 + s * 340, Snd.ctx.currentTime, .2);
  camp = near(6); night = Math.max(near(2), near(5), near(6) * .7); loop('fire', camp * .07); loop('wind', .03 + near(1) * .09 + near(4) * .08);
  const n = Math.round(v); if (n !== lastStop && Math.abs(v - n) < .12 && speed < 14) { lastStop = n; bell(NOTES[[5, 0, 7, 3, 8, 2, 6][n]], .06); } };
