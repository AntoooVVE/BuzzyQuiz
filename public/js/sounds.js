// Tous les bruitages sont fabriqués avec Web Audio, sans fichier.
let ctx; let out;
export const audioContext = () => ctx;

export function unlock() {
  if (!ctx) {
    ctx = new AudioContext();
    out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
  }
  return ctx.resume();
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
  answer: () => note(740, 0, 0.09, { type: 'triangle', vol: 0.1 }),
  tick: () => note(1150, 0, 0.06, { type: 'square', vol: 0.07 }),
  buzz: () => { note(196, 0, 0.55, { type: 'sawtooth', vol: 0.34 }); note(147, 0, 0.55, { type: 'square', vol: 0.22 }); },
  good: () => run([523, 659, 784, 1047, 1319], 0.09, 0.9, 0.24),
  bad: () => { note(233, 0, 0.32, { type: 'sawtooth', vol: 0.24 }); note(165, 0.28, 0.7, { type: 'sawtooth', vol: 0.26, to: 110 }); },
  timeup: () => { for (let i = 0; i < 3; i++) { bell(622, i * 0.22, 0.7, 0.28); note(311, i * 0.22, 0.3, { type: 'triangle', vol: 0.2 }); } },
  reveal: () => run([659, 988, 1319], 0.1, 0.8, 0.2),
  intro: () => { noise(0, 0.6, { freq: 500, to: 5000, vol: 0.14 }); run([392, 523, 659, 784], 0.13, 1, 0.22); bell(1047, 0.56, 1.6, 0.26); },
  board: () => noise(0, 0.5, { freq: 900, to: 3500, vol: 0.13 }),
  roundwin: () => fanfare(),
  drum: () => { for (let i = 0; i < 34; i++) noise(i * 0.055, 0.07, { freq: 220 + i * 4, q: 0.7, vol: 0.1 + i * 0.012 }); },
  step: () => { noise(0, 0.25, { freq: 300, vol: 0.4 }); run([523, 784], 0.08, 0.8, 0.22); },
  final: () => { fanfare(); run([1047, 1319, 1568, 2093], 0.12, 1.6, 0.14); },
  podium: () => {},
  sting: () => { noise(0, 0.55, { freq: 260, to: 6200, vol: 0.3, q: 0.8 }); note(70, 0.34, 0.6, { type: 'sine', vol: 0.5, to: 38 }); bell(1175, 0.42, 1, 0.13); },
  gold: () => { noise(0, 0.6, { freq: 400, to: 8000, vol: 0.28 }); run([784, 988, 1175, 1568, 1976, 2349], 0.07, 1.4, 0.16); note(98, 0.3, 0.9, { type: 'triangle', vol: 0.4 }); },
  iris: () => { note(60, 0, 1, { type: 'sine', vol: 0.55, to: 34 }); noise(0, 0.7, { freq: 5000, to: 300, vol: 0.2 }); },
  splat: () => { noise(0, 0.12, { freq: 900, to: 260, vol: 0.2, q: 0.6 }); },
  drop: () => note(320, 0, 0.35, { type: 'triangle', vol: 0.12, to: 80 }),
};

function fanfare() {
  const brass = (f, at, d) => { note(f, at, d, { type: 'sawtooth', vol: 0.13, attack: 0.03 }); note(f * 1.005, at, d, { type: 'square', vol: 0.06, attack: 0.03 }); };
  [[392, 0, 0.18], [392, 0.18, 0.18], [392, 0.36, 0.18], [523, 0.54, 0.5], [415, 1.02, 0.45], [466, 1.46, 0.4], [523, 1.86, 0.3], [466, 2.12, 0.18], [523, 2.3, 1.3]].forEach(([f, a, d]) => { brass(f, a, d); brass(f * 1.5, a, d); });
}

export function play(name) {
  if (ctx?.state === 'running') SOUNDS[name]?.();
}

// « Vive le vent » (mélodie de 1857, domaine public) en boucle douce pendant l'attente.
const E = 659; const G = 784; const C = 523; const D = 587; const F = 698;
const TUNE = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [E, 1], [D, 1], [D, 1], [E, 1], [D, 2], [G, 2],
  [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 4]];
let timer = null;
export function lobbyMusic(on) {
  if (!on) { clearTimeout(timer); timer = null; return; }
  if (timer || !ctx) return;
  let i = 0;
  const next = () => {
    const [f, beats] = TUNE[i];
    if (ctx.state === 'running') { bell(f, 0, 0.8, 0.06); if (beats >= 1) note(f / 2, 0, 0.5, { type: 'triangle', vol: 0.03 }); }
    i = (i + 1) % TUNE.length;
    timer = setTimeout(next, beats * 300 + (i === 0 ? 2500 : 0));
  };
  next();
}
