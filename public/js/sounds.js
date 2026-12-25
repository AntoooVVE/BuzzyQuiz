// Tous les bruitages sont fabriqués avec Web Audio, sans fichier.
// Trois voies (musique, ambiance, effets), chacune avec son volume, puis un limiteur commun.
let ctx; let out; let duck;
const bus = {};
const levels = { musique: 100, ambiance: 100, effets: 100 };
export const audioContext = () => ctx;
export const musicBus = () => bus.musique;
/** Le volume se règle à l'oreille : 50 % s'entend à peu près moitié moins fort. */
export const gainOf = (name) => (levels[name] / 100) ** 1.7;

export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -5, knee: 4, ratio: 16, attack: 0.002, release: 0.18 });
    limiter.connect(ctx.destination);
    for (const k of Object.keys(levels)) { bus[k] = new GainNode(ctx, { gain: gainOf(k) }); bus[k].connect(limiter); }
    duck = new GainNode(ctx);
    duck.connect(bus.ambiance);
    out = bus.effets;
  }
  return ctx.resume();
}

export function setLevels(wanted) {
  for (const [k, v] of Object.entries(wanted)) {
    if (levels[k] === v || !(k in levels)) continue;
    levels[k] = v;
    bus[k]?.gain.setTargetAtTime(gainOf(k), ctx.currentTime, 0.06);
  }
}

function note(freq, at, dur, { type = 'sine', vol = 0.25, to, attack = 0.005 } = {}) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Clochette : une fondamentale et deux partiels légèrement faux. */
function bell(freq, at, dur = 0.9, vol = 0.2) {
  note(freq, at, dur, { vol });
  note(freq * 2.01, at, dur * 0.6, { vol: vol * 0.45 });
  note(freq * 3.9, at, dur * 0.25, { vol: vol * 0.25 });
}

function noise(at, dur, { vol = 0.2, freq = 2000, q = 1, to } = {}) {
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t);
}

const run = (freqs, gap, dur, vol) => freqs.forEach((f, i) => bell(f, i * gap, dur, vol));

const SOUNDS = {
  join: () => bell(880 + Math.random() * 500, 0, 0.5, 0.12),
  answer: () => note(740, 0, 0.12, { type: 'triangle', vol: 0.16 }),
  tick: () => note(1150, 0, 0.09, { type: 'square', vol: 0.12 }),
  buzz: () => { note(196, 0, 0.55, { type: 'sawtooth', vol: 0.34 }); note(147, 0, 0.55, { type: 'square', vol: 0.22 }); },
  good: () => run([523, 659, 784, 1047, 1319], 0.09, 0.9, 0.24),
  bad: () => { note(233, 0, 0.32, { type: 'sawtooth', vol: 0.4 }); note(165, 0.28, 0.7, { type: 'sawtooth', vol: 0.45, to: 110 }); },
  timeup: () => { for (let i = 0; i < 3; i++) { bell(622, i * 0.22, 0.7, 0.28); note(311, i * 0.22, 0.3, { type: 'triangle', vol: 0.2 }); } },
  reveal: () => run([659, 988, 1319], 0.1, 0.8, 0.2),
  intro: () => { noise(0, 0.6, { freq: 500, to: 5000, vol: 0.14 }); run([392, 523, 659, 784], 0.13, 1, 0.22); bell(1047, 0.56, 1.6, 0.26); },
  board: () => noise(0, 0.5, { freq: 900, to: 3500, vol: 0.3 }),
  roundwin: () => fanfare(),
  drum: () => { for (let i = 0; i < 34; i++) noise(i * 0.055, 0.07, { freq: 220 + i * 4, q: 0.7, vol: 0.26 + i * 0.03 }); },
  step: () => { noise(0, 0.25, { freq: 300, vol: 0.4 }); run([523, 784], 0.08, 0.8, 0.22); },
  final: () => { fanfare(); run([1047, 1319, 1568, 2093], 0.12, 1.6, 0.14); },
  podium: () => {},
  sting: () => { noise(0, 0.55, { freq: 260, to: 6200, vol: 0.3, q: 0.8 }); note(70, 0.34, 0.6, { type: 'sine', vol: 0.5, to: 38 }); bell(1175, 0.42, 1, 0.13); },
  gold: () => { noise(0, 0.6, { freq: 400, to: 8000, vol: 0.28 }); run([784, 988, 1175, 1568, 1976, 2349], 0.07, 1.4, 0.12); note(98, 0.3, 0.9, { type: 'triangle', vol: 0.4 }); },
  iris: () => { note(60, 0, 1, { type: 'sine', vol: 0.55, to: 34 }); noise(0, 0.7, { freq: 5000, to: 300, vol: 0.2 }); },
  splat: () => { noise(0, 0.12, { freq: 900, to: 260, vol: 0.2, q: 0.6 }); },
  finish: () => { [0, 0.16, 0.32].forEach((t) => noise(t, 0.14, { freq: 2900, q: 14, vol: 0.9 })); fanfare(); },
  swap: () => { noise(0, 0.25, { freq: 500, to: 3500, vol: 0.2 }); note(500, 0, 0.25, { vol: 0.15, to: 1000 }); },
  roll: () => note(620 + Math.random() * 300, 0, 0.05, { type: 'square', vol: 0.06 }),
  star: () => { note(80, 0, 0.7, { vol: 0.32, to: 36 }); run([523, 784, 1047, 1568], 0.07, 1.2, 0.15); },
  count: () => { note(440, 0, 0.2, { type: 'square', vol: 0.15 }); note(110, 0, 0.2, { vol: 0.4, to: 60 }); },
  go: () => { note(880, 0, 0.55, { type: 'square', vol: 0.18 }); noise(0, 0.5, { freq: 600, to: 7000, vol: 0.2 }); },
  slide: () => { noise(0, 0.16, { freq: 700, to: 2200, vol: 0.2, q: 0.9 }); note(210, 0, 0.1, { type: 'triangle', vol: 0.12, to: 150 }); },
  letter: () => bell(1320, 0, 0.35, 0.09),
  pop: () => note(500 + Math.random() * 500, 0, 0.09, { vol: 0.09, to: 1400 }),
  drop: () => note(320, 0, 0.35, { type: 'triangle', vol: 0.12, to: 80 }),
};

function fanfare() {
  const brass = (f, at, d) => { note(f, at, d, { type: 'sawtooth', vol: 0.2, attack: 0.03 }); note(f * 1.005, at, d, { type: 'square', vol: 0.09, attack: 0.03 }); };
  [[392, 0, 0.18], [392, 0.18, 0.18], [392, 0.36, 0.18], [523, 0.54, 0.5], [415, 1.02, 0.45], [466, 1.46, 0.4], [523, 1.86, 0.3], [466, 2.12, 0.18], [523, 2.3, 1.3]].forEach(([f, a, d]) => { brass(f, a, d); brass(f * 1.5, a, d); });
}

/** Pendant un son important, l'ambiance s'efface puis revient en douceur (durée en secondes). */
const DUCK = { sting: 1.2, gold: 1.6, good: 1.1, bad: 1, timeup: 1.1, reveal: 0.9, intro: 1.5, roundwin: 3.2, finish: 3, final: 3.4, star: 1, buzz: 0.6, drum: 1.9 };
export function play(name) {
  if (ctx?.state !== 'running' || !SOUNDS[name]) return;
  SOUNDS[name]();
  if (!DUCK[name]) return;
  const now = ctx.currentTime;
  duck.gain.cancelScheduledValues(now);
  duck.gain.setTargetAtTime(0.3, now, 0.05);
  duck.gain.setTargetAtTime(1, now + DUCK[name], 0.4);
}

// ---------- Bande-son continue ----------
// Une boîte à rythmes générée en direct : chaque moment du jeu a son ambiance, et tout accélère avec le chrono.
const E = 659; const G = 784; const C = 523; const D = 587; const F = 698;
// « Vive le vent », mélodie de 1857 (domaine public).
const TUNE = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 4]];
const MELODY = TUNE.flatMap(([f, beats]) => [f, ...Array(beats * 2 - 1).fill(0)]);
const M = [0, 4, 7, 12]; const m = [0, 3, 7, 12];
// prog : accords par mesure. Les motifs font 8 pas : x joue, tout autre signe se tait.
const BEDS = {
  lobby: { step: 0.15, vol: 0.4, melody: MELODY, prog: [[0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [2, M], [7, M], [0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [7, M], [0, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.x.x.x.', bass: 'x...x...', arp: '..x...x.' },
  party: { step: 0.215, vol: 0.6, prog: [[0, M], [9, m], [5, M], [7, M]], kick: 'x.x.x.x.', snare: '..x...x.', bell: 'xxxxxxxx', bass: 'x.xx.xx.', arp: 'x.xx.x.x' },
  think: { step: 0.25, vol: 0.5, prog: [[9, m], [5, M], [2, m], [4, M]], kick: 'x...x.x.', snare: '....x...', bell: '..x...x.', bass: 'x..x..x.', arp: 'x.x.x.xx' },
  funny: { step: 0.22, vol: 0.6, prog: [[0, M], [7, M], [0, M], [5, M]], kick: 'x...x...', snare: '..x...x.', bell: '........', bass: 'x...x...', arp: '..xx..x.', short: true },
  race: { step: 0.165, vol: 0.62, prog: [[9, m], [9, m], [5, M], [7, M]], kick: 'x.x.x.x.', snare: '..x...x.', bell: 'xxxxxxxx', bass: 'xxxxxxxx', arp: 'xxxxxxxx' },
  tense: { step: 0.3, vol: 0.7, prog: [[9, m], [8, M]], kick: 'xx......', snare: '........', bell: '........', bass: 'x.......', arp: '........' },
};
const hz = (n) => 130.81 * 2 ** (n / 12);
let layer = null; let bedRate = 1; let lastKick = -9;
export const setBedRate = (r) => { bedRate = r; };
/** Battement de la grosse caisse, pour que le décor bouge en rythme. */
export const beat = () => (layer ? 0.45 * Math.exp(-Math.max(0, ctx.currentTime - lastKick) * 7) : 0);

/** Change d'ambiance en fondu enchaîné : l'ancienne continue de jouer pendant qu'elle s'éteint. */
export function bed(name) {
  if (!ctx || name === (layer?.name ?? null)) return;
  const now = ctx.currentTime;
  if (layer) {
    const old = layer;
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(0, now, 0.28);
    setTimeout(() => { clearInterval(old.timer); old.gain.disconnect(); }, 1500);
    layer = null;
  }
  if (!name) return;
  const me = { name, at: now + 0.08, step: 0, gain: new GainNode(ctx, { gain: 0 }) };
  me.gain.gain.setTargetAtTime(1, now, 0.35);
  me.gain.connect(duck);
  me.timer = setInterval(() => schedule(me), 40);
  layer = me;
}
function schedule(me) {
  const b = BEDS[me.name];
  const now = ctx.currentTime;
  if (ctx.state !== 'running') return;
  if (me.at < now - 0.3) me.at = now + 0.05; // onglet resté en arrière-plan
  out = me.gain;
  while (me.at < now + 0.16) {
    const at = Math.max(0, me.at - now);
    const k = me.step % 8;
    const [root, chord] = b.prog[Math.floor(me.step / 8) % b.prog.length];
    const v = b.vol;
    if (b.kick[k] === 'x') { note(125, at, 0.16, { vol: 0.34 * v, to: 42 }); if (me === layer) lastKick = me.at; }
    if (b.snare[k] === 'x') noise(at, 0.09, { freq: 1800, q: 0.6, vol: 0.13 * v });
    if (b.bell[k] === 'x') noise(at, 0.045, { freq: 7800, q: 2.5, vol: (k % 2 ? 0.05 : 0.09) * v });
    if (b.bass[k] === 'x') note(hz(root - (root > 6 ? 24 : 12)), at, b.step * 1.3, { type: 'triangle', vol: 0.2 * v });
    if (b.arp[k] === 'x') note(hz(root + 12 + chord[(me.step * 3) % 4]), at, b.short ? 0.09 : 0.22, { type: b.short ? 'square' : 'triangle', vol: (b.short ? 0.035 : 0.06) * v });
    const f = b.melody?.[me.step % b.melody.length];
    if (f) bell(f, at, 0.8, 0.07);
    me.step++;
    me.at += b.step / bedRate;
  }
  out = bus.effets;
}

// ---------- Air d'une chanson à compléter ----------
const TONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const BEAT = 0.46;
/** « G,:.5 A' C:2 » : note, « , » pour l'octave du dessous, « ' » pour celle du dessus, et durée en temps. */
const readTune = (text) => text.split(' ').map((n) => {
  const [, l, oct, len] = n.match(/^([A-G])([,']?)(?::([\d.]+))?$/);
  return [hz(TONES[l] + 24 + (oct === ',' ? -12 : oct ? 12 : 0)), Number(len ?? 1) * BEAT];
});
let air = null;
/** Joue l'air, en boucle si demandé ; un texte vide l'arrête en fondu. */
export function tune(text, loop = false) {
  if (!ctx) return;
  if (air) {
    const old = air;
    clearTimeout(old.timer);
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    setTimeout(() => old.gain.disconnect(), 700);
    air = null;
  }
  if (!text) return;
  const notes = readTune(text);
  const total = notes.reduce((a, [, d]) => a + d, 0);
  const me = { gain: new GainNode(ctx), from: ctx.currentTime + 0.5, total };
  me.gain.connect(bus.musique);
  air = me;
  const once = (delay) => {
    let at = delay;
    out = me.gain;
    for (const [f, d] of notes) {
      bell(f, at, Math.max(0.5, d * 1.5), 0.2);
      note(f / 2, at, d * 1.1, { type: 'triangle', vol: 0.14, attack: 0.02 });
      at += d;
    }
    out = bus.effets;
    if (loop) me.timer = setTimeout(() => once(0.05), (at + 1.2) * 1000);
  };
  once(0.5);
}
/** Avancement de l'air, de 0 à 1 ; il reste à 1 une fois la phrase chantée. */
export const tuneAt = () => (air ? Math.max(0, (ctx.currentTime - air.from) / air.total) : 0);

/** Petit clic du téléphone pendant la course : il monte avec le nombre d'appuis. */
export function tapSound(n) {
  if (ctx?.state === 'running') note(280 + Math.min(900, n * 7), 0, 0.06, { type: 'triangle', vol: 0.16 });
}
