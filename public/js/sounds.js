// Tous les bruitages sont fabriqués avec Web Audio, sans fichier.
// Trois voies (musique, ambiance, effets), chacune avec son volume, puis un limiteur commun.
import { createBand } from './ambiance.js';

let ctx; let out; let duck; let soft; let band;
const BED_LEVEL = 0.36;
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
    band = createBand(ctx, duck);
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
  // Chaque réponse reçue monte d'un cran : on entend la salle se remplir.
  answer: (n = 0) => { const f = 523 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12 + Math.floor(Math.min(n, 14) / 5)); bell(f, 0, 0.35, 0.3); note(f / 2, 0, 0.1, { type: 'square', vol: 0.12 }); },
  tile: (n = 0) => { note(300 + n * 90, 0, 0.12, { type: 'triangle', vol: 0.5, to: 520 + n * 130 }); noise(0, 0.05, { freq: 2400, vol: 0.16 }); },
  coin: (n = 0) => { note(988 + n * 45, 0, 0.08, { type: 'square', vol: 0.19 }); note(1319 + n * 60, 0.07, 0.3, { type: 'square', vol: 0.19 }); },
  lose: () => note(330, 0, 0.5, { type: 'sawtooth', vol: 0.27, to: 82 }),
  whoosh: () => { noise(0, 0.42, { freq: 300, to: 5200, vol: 0.34, q: 0.9 }); note(90, 0.18, 0.35, { vol: 0.4, to: 42 }); },
  sleigh: () => { for (let i = 0; i < 14; i++) noise(i * 0.17, 0.09, { freq: 5600 + (i % 2) * 900, q: 11, vol: 1.3 * Math.sin((Math.PI * (i + 1)) / 15) }); },
  meteor: () => note(2600, 0, 0.7, { vol: 0.05, to: 500 }),
  heart: () => { note(70, 0, 0.16, { vol: 0.5, to: 40 }); note(62, 0.2, 0.18, { vol: 0.36, to: 36 }); },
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
export function play(name, n) {
  if (ctx?.state !== 'running' || !SOUNDS[name]) return;
  SOUNDS[name](n);
  if (!DUCK[name]) return;
  const now = ctx.currentTime;
  duck.gain.cancelScheduledValues(now);
  duck.gain.setTargetAtTime(0.3 * BED_LEVEL, now, 0.05);
  duck.gain.setTargetAtTime(BED_LEVEL, now + DUCK[name], 0.4);
}

// ---------- Musique de fond ----------
export const setBedRate = (r) => band?.setRate(r);
export const beat = () => band?.beat() ?? 0;
export const bed = (name) => band?.bed(name);

/** Petit clic du téléphone pendant la course : il monte avec le nombre d'appuis. */
export function tapSound(n) {
  if (ctx?.state === 'running') note(280 + Math.min(900, n * 7), 0, 0.06, { type: 'triangle', vol: 0.16 });
}
