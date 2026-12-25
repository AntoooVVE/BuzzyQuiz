// Tous les bruitages sont fabriqués avec Web Audio, sans fichier.
// Trois voies (musique, ambiance, effets), chacune avec son volume, puis un limiteur commun.
import { barOf, harmony, introOf, readTune, vamp } from './chant.js';

let ctx; let out; let duck; let soft;
const BED_LEVEL = 1.35;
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
    soft = new GainNode(ctx);
    soft.connect(limiter);
    for (const k of Object.keys(levels)) { bus[k] = new GainNode(ctx, { gain: gainOf(k) }); bus[k].connect(k === 'effets' ? limiter : soft); }
    duck = new GainNode(ctx, { gain: BED_LEVEL });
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

/** Fin du chrono : musique et ambiance s'effacent sous les bips, puis reviennent. */
let calmed = false;
export function calm(on) {
  if (!ctx || on === calmed) return;
  calmed = on;
  soft.gain.setTargetAtTime(on ? 0.32 : 1, ctx.currentTime, on ? 0.25 : 0.2);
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
  tick: () => { note(1150, 0, 0.16, { type: 'square', vol: 0.3 }); note(2300, 0, 0.1, { vol: 0.2 }); },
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
  iris: () => { noise(0, 0.7, { freq: 5000, to: 300, vol: 0.14 }); },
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
  confetti: () => { note(150, 0, 0.18, { vol: 0.42, to: 45 }); noise(0, 0.12, { freq: 1700, q: 0.5, vol: 0.5 }); for (let i = 0; i < 16; i++) noise(0.12 + i * 0.06 + Math.random() * 0.05, 0.05, { freq: 4500 + Math.random() * 3500, q: 3, vol: 0.13 * (1 - i / 18) }); },
  applause: () => clapping(2.8, 60, 2.8),
  ovation: () => { clapping(4.6, 130, 2.8); voices('hey', 0.1, 1.5, 0.7); voices('hey', 1.5, 1.2, 0.45); whistle(0.7); whistle(1.9); },
  crowd: () => voices('hey', 0, 1.3, 0.7),
  aww: () => voices('oh', 0, 1.5, 0.5),
  blank: () => { noise(0, 0.9, { freq: 6500, q: 0.6, vol: 0.2 }); run([659, 880], 0.14, 0.9, 0.16); },
  drop: () => note(320, 0, 0.35, { type: 'triangle', vol: 0.12, to: 80 }),
};

/** Des applaudissements : des centaines de claquements de mains, chacun avec son timbre. */
function clapping(dur, people, vol) {
  const { sampleRate: rate, currentTime: t } = ctx;
  const buf = ctx.createBuffer(2, Math.ceil(rate * dur), rate);
  const sides = [buf.getChannelData(0), buf.getChannelData(1)];
  for (let p = 0; p < people; p++) {
    const every = 0.19 + Math.random() * 0.11;
    const pitch = (2 * Math.PI * (750 + Math.random() * 1500)) / rate;
    const near = (0.25 + Math.random() * 0.75) / Math.sqrt(people);
    const side = Math.random();
    const stop = dur * (0.55 + Math.random() * 0.4);
    for (let at = Math.random() * 0.4; at < stop; at += every * (0.9 + Math.random() * 0.2)) {
      const from = Math.floor(at * rate); const len = Math.floor(rate * 0.022);
      for (let i = 0; i < len && from + i < buf.length; i++) {
        const v = near * Math.exp(-i / (rate * 0.0042)) * (0.6 * (Math.random() * 2 - 1) + 0.5 * Math.sin(i * pitch));
        sides[0][from + i] += v * (1 - side * 0.7); sides[1][from + i] += v * (0.3 + side * 0.7);
      }
    }
  }
  const s = new AudioBufferSourceNode(ctx, { buffer: buf });
  const g = new GainNode(ctx, { gain: vol });
  g.gain.setValueAtTime(vol, t + dur * 0.6);
  g.gain.linearRampToValueAtTime(0, t + dur);
  s.connect(g).connect(out);
  s.start(t);
}

/** Une petite foule qui crie « hé ! » ou soupire « oh… » : des voix désaccordées, filtrées comme une bouche. */
function voices(word, at, dur, vol) {
  const t = ctx.currentTime + at;
  const [formants, glide] = word === 'hey' ? [[[620, 5, 1], [1750, 7, 0.55], [2700, 8, 0.25]], [0.8, 1.25, 0.95]] : [[[430, 5, 1], [820, 7, 0.6], [2500, 9, 0.08]], [1.15, 1, 0.62]];
  const sum = new GainNode(ctx, { gain: 0 });
  const mouth = new GainNode(ctx, { gain: 1 });
  for (const [f, q, gain] of formants) mouth.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f, Q: q })).connect(new GainNode(ctx, { gain })).connect(sum);
  sum.gain.setValueAtTime(0.0001, t);
  sum.gain.linearRampToValueAtTime(vol, t + 0.12);
  sum.gain.setValueAtTime(vol, t + dur * 0.45);
  sum.gain.linearRampToValueAtTime(0, t + dur);
  sum.connect(out);
  for (let i = 0; i < 16; i++) {
    const f = (i % 3 === 0 ? 150 : i % 3 === 1 ? 260 : 340) * (0.88 + Math.random() * 0.26);
    const late = Math.random() * 0.14;
    const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: f * glide[0] });
    o.frequency.setValueAtTime(f * glide[0], t + late);
    o.frequency.linearRampToValueAtTime(f * glide[1], t + late + dur * 0.28);
    o.frequency.linearRampToValueAtTime(f * glide[2], t + dur);
    o.connect(new GainNode(ctx, { gain: 0.16 })).connect(mouth);
    o.start(t + late); o.stop(t + dur + 0.05);
  }
}
const whistle = (at) => { note(1500, at, 0.22, { vol: 0.1, to: 2700, attack: 0.03 }); note(2500, at + 0.24, 0.42, { vol: 0.1, to: 1500, attack: 0.03 }); };

function fanfare() {
  const brass = (f, at, d) => { note(f, at, d, { type: 'sawtooth', vol: 0.2, attack: 0.03 }); note(f * 1.005, at, d, { type: 'square', vol: 0.09, attack: 0.03 }); };
  [[392, 0, 0.18], [392, 0.18, 0.18], [392, 0.36, 0.18], [523, 0.54, 0.5], [415, 1.02, 0.45], [466, 1.46, 0.4], [523, 1.86, 0.3], [466, 2.12, 0.18], [523, 2.3, 1.3]].forEach(([f, a, d]) => { brass(f, a, d); brass(f * 1.5, a, d); });
}

/** Pendant un son important, l'ambiance s'efface puis revient en douceur (durée en secondes). */
const DUCK = { sting: 1.2, gold: 1.6, intro: 1.5, roundwin: 3.2, final: 3.4, buzz: 0.6, drum: 1.9 }; // rien à la réponse : la musique ne baisse jamais à ce moment-là
export function play(name) {
  if (ctx?.state !== 'running' || !SOUNDS[name]) return;
  SOUNDS[name]();
  if (!DUCK[name]) return;
  const now = ctx.currentTime;
  duck.gain.cancelScheduledValues(now);
  duck.gain.setTargetAtTime(0.3 * BED_LEVEL, now, 0.05);
  duck.gain.setTargetAtTime(BED_LEVEL, now + DUCK[name], 0.4);
}

// ---------- Bande-son continue ----------
// Une boîte à rythmes générée en direct : chaque moment du jeu a son ambiance, et tout accélère avec le chrono.
const E = 659; const G = 784; const C = 523; const D = 587; const F = 698;
// « Vive le vent », mélodie de 1857 (domaine public).
const TUNE = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 4]];
const inSteps = (tune) => tune.flatMap(([f, beats]) => [f, ...Array(beats * 2 - 1).fill(0)]);
const MELODY = inSteps(TUNE);
// « Deck the Halls » (air gallois ancien) et l'« Ode à la joie » (Beethoven, 1824), eux aussi du domaine public.
const fromText = (text) => inSteps(readTune(text).map((n) => [523.25 * 2 ** (n.tone / 12), n.len]));
const HALLS = 'G:1.5 F:.5 E D C D E C D:.5 E:.5 F:.5 D:.5 E:1.5 D:.5 C B, C:2';
const DECK = fromText(`${HALLS} ${HALLS} D:1.5 E:.5 F D E:1.5 F:.5 G D E:.5 F#:.5 G A:.5 B:.5 C' B A G:2 G:1.5 F:.5 E D C D E C A:.5 A:.5 A:.5 A:.5 G:1.5 F:.5 E D C:2`);
const JOY = fromText('E E F G G F E D C C D E E:1.5 D:.5 D:2 E E F G G F E D C C D E D:1.5 C:.5 C:2');
const M = [0, 4, 7, 12]; const m = [0, 3, 7, 12];
// prog : accords par mesure. Les motifs font 8 pas : x joue, tout autre signe se tait. lead : petite phrase sur deux mesures, en demi-tons.
const _ = null;
const BEDS = {
  lobby: [
    { step: 0.15, vol: 0.4, melody: MELODY, prog: [[0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [2, M], [7, M], [0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [7, M], [0, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.x.x.x.', bass: 'x...x...', arp: '..x...x.' },
    { step: 0.16, vol: 0.4, melody: DECK, prog: [[0, M], [0, M], [7, M], [0, M], [0, M], [0, M], [7, M], [0, M], [7, M], [0, M], [0, M], [7, M], [0, M], [0, M], [5, M], [0, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.xxx.xx', bass: 'x...x...', arp: '..x...x.' },
    { step: 0.17, vol: 0.4, melody: JOY, prog: [[0, M], [7, M], [0, M], [7, M], [0, M], [7, M], [0, M], [0, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.x.x.x.', bass: 'x.x.x.x.', arp: '..xx..x.' },
  ],
  party: [
    { step: 0.215, vol: 0.6, prog: [[0, M], [9, m], [5, M], [7, M]], kick: 'x.x.x.x.', snare: '..x...x.', bell: 'xxxxxxxx', bass: 'x.xx.xx.', arp: 'x.xx.x.x' },
    { step: 0.23, vol: 0.6, octaves: true, prog: [[9, m], [5, M], [0, M], [7, M]], kick: 'x.x.x.x.', snare: '..x...x.', bell: '.x.x.x.x', bass: 'xxxxxxxx', arp: 'x..x..x.', lead: [16, _, 16, 14, _, 12, _, 14, 16, _, 19, _, 14, _, _, _] },
    { step: 0.19, vol: 0.6, prog: [[0, M], [5, M], [0, M], [7, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.xxx.xx', bass: 'x.x.x.x.', arp: '..x...x.', short: true, lead: [12, _, 16, _, 19, _, 21, 19, _, 16, _, 12, 14, _, _, _] },
    { step: 0.2, vol: 0.6, prog: [[9, m], [7, M], [5, M], [4, M]], kick: 'x..x..x.', snare: '..x...xx', bell: 'xxxxxxxx', bass: 'x..x..x.', arp: 'xx.xx.xx', short: true },
    { step: 0.24, vol: 0.62, octaves: true, prog: [[2, m], [7, M], [0, M], [9, m]], kick: 'x.x.x.x.', snare: '..x...x.', bell: '.xx..xx.', bass: 'x.xxx.xx', arp: '..x..x.x', lead: [_, _, 21, _, 19, _, 17, 14, _, _, 19, _, 17, _, 14, _] },
  ],
  think: [
    { step: 0.25, vol: 0.5, prog: [[9, m], [5, M], [2, m], [4, M]], kick: 'x...x.x.', snare: '....x...', bell: '..x...x.', bass: 'x..x..x.', arp: 'x.x.x.xx' },
    { step: 0.23, vol: 0.52, prog: [[9, m], [9, m], [2, m], [4, M]], kick: 'x..x....', snare: '....x...', bell: 'x.x.x.x.', bass: 'x.x.x.x.', arp: '...x..x.', short: true, lead: [21, _, _, 20, _, _, 21, _, _, _, 16, _, _, _, _, _] },
    { step: 0.21, vol: 0.52, prog: [[2, m], [2, m], [10, M], [9, M]], kick: 'x...x...', snare: '..x...x.', bell: '.x.x.x.x', bass: 'x..x.x..', arp: 'x..x..x.' },
    { step: 0.2, vol: 0.5, octaves: true, prog: [[4, m], [0, M], [7, M], [2, M]], kick: 'x.x.x.x.', snare: '....x...', bell: '..x...x.', bass: 'x.xxx.xx', arp: 'x.xx.xx.' },
    { step: 0.24, vol: 0.52, prog: [[0, m], [8, M], [3, M], [7, M]], kick: 'x.....x.', snare: '....x...', bell: 'xxxxxxxx', bass: 'x.....x.', arp: 'xxxxxxxx' },
    { step: 0.26, vol: 0.52, prog: [[9, m], [2, m], [7, M], [0, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.xx.xx.', bass: 'x...x.x.', arp: '..x..x..', lead: [_, _, 16, _, 12, _, 9, _, _, _, 14, _, 17, _, _, _] },
  ],
  race: [
    { step: 0.165, vol: 0.62, prog: [[9, m], [9, m], [5, M], [7, M]], kick: 'x.x.x.x.', snare: '..x...x.', bell: 'xxxxxxxx', bass: 'xxxxxxxx', arp: 'xxxxxxxx' },
    { step: 0.155, vol: 0.62, prog: [[0, M], [7, M], [0, M], [7, M]], kick: 'x...x...', snare: '..x...x.', bell: 'x.x.x.x.', bass: 'x...x...', arp: '..x...x.', short: true, lead: [12, 14, 16, 12, 19, _, 16, _, 17, 16, 14, 17, 16, _, 12, _] },
    { step: 0.17, vol: 0.62, octaves: true, prog: [[2, m], [10, M], [5, M], [0, M]], kick: 'x.x.x.x.', snare: '..x...xx', bell: 'xxxxxxxx', bass: 'xxxxxxxx', arp: 'x.xxx.xx' },
  ],
  tense: [
    { step: 0.3, vol: 0.7, prog: [[9, m], [8, M]], kick: 'xx......', snare: '........', bell: '........', bass: 'x.......', arp: '........' },
    { step: 0.27, vol: 0.7, prog: [[2, m], [2, m], [1, M], [2, m]], kick: 'x.x.....', snare: '........', bell: '....x...', bass: 'x...x...', arp: '........' },
  ],
};
const hz = (n) => 130.81 * 2 ** (n / 12);
const lastPick = {}; // dernière version jouée de chaque ambiance
let layer = null; let bedRate = 1; let lastKick = -9;
export const setBedRate = (r) => { bedRate = r; };
/** Battement de la grosse caisse, pour que le décor bouge en rythme. */
export const beat = () => (layer ? 0.45 * Math.exp(-Math.max(0, ctx.currentTime - lastKick) * 7) : 0);

/** Change d'ambiance en fondu enchaîné, sans creux. Chaque ambiance a plusieurs versions : jamais deux fois la même de suite. */
export function bed(name) {
  if (!ctx || name === (layer?.name ?? null)) return;
  const now = ctx.currentTime;
  if (layer) {
    const old = layer;
    old.gain.gain.cancelScheduledValues(now);
    old.gain.gain.setTargetAtTime(0, now + 0.1, 0.3);
    setTimeout(() => { clearInterval(old.timer); old.gain.disconnect(); }, 1500);
    layer = null;
  }
  if (!name) return;
  const choices = BEDS[name].filter((b) => b !== lastPick[name]);
  const version = choices[Math.floor(Math.random() * choices.length)];
  lastPick[name] = version;
  const me = { name, version, at: now + 0.08, step: 0, gain: new GainNode(ctx, { gain: 0 }) };
  me.gain.gain.setTargetAtTime(1, now, 0.15);
  me.gain.connect(duck);
  me.timer = setInterval(() => schedule(me), 40);
  layer = me;
}
function schedule(me) {
  const b = me.version;
  const now = ctx.currentTime;
  if (ctx.state !== 'running') return;
  if (me.at < now - 0.3) me.at = now + 0.05; // onglet resté en arrière-plan
  out = me.gain;
  while (me.at < now + 0.16) {
    const at = Math.max(0, me.at - now);
    const k = me.step % 8;
    const [root, chord] = b.prog[Math.floor(me.step / 8) % b.prog.length];
    const v = b.vol;
    const bar = Math.floor(me.step / 8);
    if (b.kick[k] === 'x') { note(125, at, 0.16, { vol: 0.34 * v, to: 42 }); if (me === layer) lastKick = me.at; }
    // Une relance de caisse claire toutes les quatre mesures.
    if (b.snare[k] === 'x' || (bar % 4 === 3 && k > 5 && b.snare.includes('x'))) noise(at, 0.09, { freq: 1800, q: 0.6, vol: 0.13 * v });
    if (b.bell[k] === 'x') noise(at, 0.045, { freq: 7800, q: 2.5, vol: (k % 2 ? 0.05 : 0.09) * v });
    if (b.bass[k] === 'x') note(hz(root - (root > 6 ? 24 : 12) + (b.octaves && k % 2 ? 12 : 0)), at, b.step * 1.3, { type: 'triangle', vol: 0.2 * v });
    if (b.arp[k] === 'x') note(hz(root + 12 + chord[(me.step * 3) % 4]), at, b.short ? 0.09 : 0.22, { type: b.short ? 'square' : 'triangle', vol: (b.short ? 0.035 : 0.06) * v });
    // La petite phrase entre après deux mesures, puis joue deux mesures sur quatre.
    const tone = bar % 4 > 1 ? b.lead?.[me.step % 16] : null;
    if (tone != null) { note(hz(tone + 12), at, b.step * 1.6, { type: 'triangle', vol: 0.1 * v }); bell(hz(tone + 24), at, 0.4, 0.03 * v); }
    const f = b.melody?.[me.step % b.melody.length];
    if (f) bell(f, at, 0.8, 0.07);
    me.step++;
    me.at += b.step / bedRate;
  }
  out = bus.effets;
}

// ---------- Karaoké ----------
// L'air joué devant, un petit orchestre derrière : basse, accords et batterie calés sur la mesure de la chanson.
let show = null;
/** Lance la chanson. `sing` : l'air entier jusqu'au blanc, à partir de la seconde `at`. `wait` : l'orchestre seul, en sourdine.
 *  `end` : reprise un peu avant la fin manquante. Sans chanson, tout s'arrête en fondu. */
export function karaoke(song, { mode = 'sing', at: since = 0 } = {}) {
  if (!ctx) return;
  if (show) {
    const old = show;
    clearInterval(old.timer);
    old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    setTimeout(() => old.gain.disconnect(), 900);
    show = null;
  }
  if (!song) return;
  const end = mode === 'end';
  const alone = mode === 'wait';
  const { temps = 4, levee = 0, pas = 0.46, mineur = false } = song;
  const size = barOf(temps); // un accord toutes les deux pulsations au plus
  const notes = readTune(end ? `${song.air} ${song.fin}` : song.air);
  const total = notes.at(-1).at + notes.at(-1).len - levee;
  const chords = harmony(notes, { size, levee, mineur });
  // Le temps se compte en pulsations depuis le premier temps fort. Une petite introduction donne le tempo.
  const intro = introOf(song);
  const start = end ? Math.max(0, Math.ceil((total - 4.6 / pas) / size) * size) : alone ? 0 : since / pas - intro;
  const from = Math.ceil(start / size - 0.01) * size;
  const me = { gain: new GainNode(ctx, { gain: alone ? 0.7 : 1 }), zero: ctx.currentTime + (alone ? 0.7 : 0.05) - start * pas, pas, levee, next: from };
  me.gain.connect(bus.musique);
  show = me;
  const loop = vamp(mineur);
  me.timer = setInterval(() => {
    const now = ctx.currentTime;
    if (now > me.zero + me.next * pas + 0.5) me.zero += now - (me.zero + me.next * pas); // onglet resté en arrière-plan
    out = me.gain;
    while (me.zero + me.next * pas < now + 0.25) {
      const u = me.next;
      const when = (x) => Math.max(0, me.zero + x * pas - now);
      const slot = Math.round(u / size);
      band(alone ? loop[slot % 4] : slot < 0 ? loop[0] : chords[slot] ?? loop[(slot - chords.length + 1) % 4], size, (x) => when(u + x), pas);
      // Les baguettes donnent le départ sur la dernière mesure de l'introduction.
      if (!end && !alone && u < 0 && u >= -Math.max(size, 4)) for (let x = 0; x < size; x++) if (size !== 6 || x % 3 === 0) noise(when(u + x), 0.05, { freq: 2600, q: 5, vol: 0.5 });
      for (const n of alone ? [] : notes) {
        const at = n.at - levee;
        if (at >= u - 0.01 && at < u + size - 0.01) sing(n.tone, when(at), n.len * pas);
      }
      me.next += size;
    }
    out = bus.effets;
  }, 50);
}
/** La voix de l'accordéon : trois anches un peu désaccordées, tenues aussi longtemps que la syllabe. */
function sing(tone, at, d) {
  const t = ctx.currentTime + at;
  const f = hz(tone + 24);
  const g = new GainNode(ctx, { gain: 0 });
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.17, t + 0.025);
  g.gain.linearRampToValueAtTime(0.125, t + d * 0.8);
  g.gain.linearRampToValueAtTime(0, t + d * 0.97 + 0.02);
  const box = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2600, Q: 0.6 });
  box.connect(g).connect(out);
  for (const [type, k, gain] of [['sawtooth', 0.996, 0.5], ['sawtooth', 1.004, 0.5], ['square', 0.5, 0.22]]) {
    const o = new OscillatorNode(ctx, { type, frequency: f * k });
    o.connect(new GainNode(ctx, { gain })).connect(box);
    o.start(t); o.stop(t + d + 0.1);
  }
  bell(f * 2, at, 0.4, 0.03);
}
function band(chord, size, when, pas) {
  const root = chord[0] - (chord[0] > 6 ? 12 : 0);
  const bass = (x, tone) => note(hz(tone - 12), when(x), pas * (size === 6 ? 2.4 : 0.9), { type: 'triangle', vol: 0.2 });
  const strum = (x) => chord.forEach((c) => note(hz(c + 12), when(x), 0.2, { type: 'square', vol: 0.028, attack: 0.012 }));
  const kick = (x) => note(120, when(x), 0.15, { vol: 0.24, to: 45 });
  const snare = (x) => noise(when(x), 0.09, { freq: 1900, q: 0.6, vol: 0.09 });
  const hat = (x) => noise(when(x), 0.04, { freq: 7800, q: 2.5, vol: 0.05 });
  bass(0, root); kick(0);
  if (size === 6) { bass(3, root + 7); snare(3); [2, 5].forEach(strum); [0, 2, 3, 5].forEach(hat); return; }
  if (size === 3) { [1, 2].forEach((x) => { strum(x); hat(x); }); return; }
  bass(1, root + 7); snare(1); [0.5, 1.5].forEach(strum); [0, 0.5, 1, 1.5].forEach(hat);
}
/** Le retard des haut-parleurs est compté : le texte se remplit quand on entend la note.
 *  Où en est le chant, en pulsations depuis la première note ; négatif pendant l'introduction. */
export const sungAt = () => (show ? (ctx.currentTime - (ctx.outputLatency || 0) - show.zero) / show.pas + show.levee : -99);

/** Petit clic du téléphone pendant la course : il monte avec le nombre d'appuis. */
export function tapSound(n) {
  if (ctx?.state === 'running') note(280 + Math.min(900, n * 7), 0, 0.06, { type: 'triangle', vol: 0.16 });
}
