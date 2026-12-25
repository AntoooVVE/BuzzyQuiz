// Musique de fond fabriquée en direct : un petit groupe de danse (batterie, basse, accords, arpège, mélodie).
// Tout est écrit en doubles croches. Le morceau monte par étapes et relance toutes les huit mesures.
import { readTune } from './chant.js';

const M = [0, 4, 7]; const m = [0, 3, 7];
const AM = [[9, m], [5, M], [0, M], [7, M]]; // la mineur, fa, do, sol : l'accord des tubes
const DM = [[2, m], [10, M], [5, M], [0, M]];
const EM = [[4, m], [0, M], [7, M], [2, M]];
const UP = [[0, M], [7, M], [9, m], [5, M]];
const BLUES = [[9, m], [9, m], [2, m], [4, M]];
const o = null;

/** Airs traditionnels du domaine public, un pas par double croche. */
const air = (text) => readTune(text).flatMap((n) => [n.tone + 12, ...Array(Math.round(n.len * 4) - 1).fill(o)]);
const JINGLE = air('E E E:2 E E E:2 E G C:1.5 D:.5 E:4 F F F:1.5 F:.5 F E E E:.5 E:.5 E D D E D:2 G:2 E E E:2 E E E:2 E G C:1.5 D:.5 E:4 F F F:1.5 F:.5 F E E E:.5 E:.5 G G F D C:4');
const HALLS = 'G:1.5 F:.5 E D C D E C D:.5 E:.5 F:.5 D:.5 E:1.5 D:.5 C B, C:2';
const DECK = air(`${HALLS} ${HALLS} D:1.5 E:.5 F D E:1.5 F:.5 G D E:.5 F#:.5 G A:.5 B:.5 C' B A G:2 G:1.5 F:.5 E D C D E C A:.5 A:.5 A:.5 A:.5 G:1.5 F:.5 E D C:2`);
const JOY = air('E E F G G F E D C C D E E:1.5 D:.5 D:2 E E F G G F E D C C D E D:1.5 C:.5 C:2');

const HOUSE = { kick: 'x...x...x...x...', clap: '....x.......x...', open: '..x...x...x...x.', shaker: 'x.xxx.xxx.xxx.xx' };
const BREAK = { kick: 'x.....x...x.....', clap: '....x.......x..x', open: '......x.......x.', shaker: 'xxxxxxxxxxxxxxxx' };
const RUSH = { kick: 'x...x...x...x.x.', clap: '....x.......x...', open: '..x...x...x...x.', shaker: 'xxxxxxxxxxxxxxxx' };

// Basse : 0 fondamentale, 5 quinte, 8 octave. Mélodie : demi-tons depuis do, deux mesures.
const STYLES = {
  lobby: [
    { bpm: 126, kit: HOUSE, prog: [[0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [2, M], [7, M], [0, M], [0, M], [0, M], [0, M], [5, M], [0, M], [7, M], [0, M]], bass: '..0...0...0...08', stab: '..x...x...x..x..', tune: JINGLE },
    { bpm: 128, kit: HOUSE, prog: [[0, M], [0, M], [7, M], [0, M], [0, M], [0, M], [7, M], [0, M], [7, M], [0, M], [0, M], [7, M], [0, M], [0, M], [5, M], [0, M]], bass: '0.8.0.8.0.8.0.8.', stab: '..x..x....x..x..', tune: DECK },
    { bpm: 124, kit: HOUSE, prog: [[0, M], [7, M], [0, M], [7, M], [0, M], [7, M], [0, M], [0, M]], bass: '0..0..8.0..0..8.', stab: '..x...x...x...x.', tune: JOY },
  ],
  party: [
    { bpm: 128, kit: HOUSE, prog: AM, bass: '..0...0...0..0.8', stab: 'x..x..x...x..x..', lead: [21, o, o, 21, o, o, 19, o, 21, o, o, 24, o, o, 19, o, 16, o, o, 16, o, o, 19, o, 21, o, 19, o, 16, o, 14, o] },
    { bpm: 126, kit: HOUSE, prog: UP, bass: '0.8.0.8.0.8.0.85', stab: '..x..x..x..x..x.', lead: [24, o, 23, o, 19, o, o, 16, o, o, 19, o, 24, o, o, o, 26, o, 24, o, 23, o, o, 19, o, o, 21, o, 23, o, o, o] },
    { bpm: 132, kit: RUSH, prog: DM, bass: '0..00..00..00.8.', stab: 'x.....x...x.....', lead: [14, o, 17, o, 21, o, o, 21, o, 19, o, 17, 19, o, o, o, 14, o, 17, o, 24, o, o, 22, o, 21, o, 17, 19, o, 21, o] },
    { bpm: 130, kit: HOUSE, prog: EM, bass: '..8...8...8..80.', stab: 'x..x..x..x..x.x.', lead: [16, o, 16, 19, o, o, 23, o, o, 21, o, o, 19, o, 21, o, 16, o, 16, 19, o, o, 26, o, o, 23, o, o, 21, o, 19, o] },
  ],
  think: [
    { bpm: 122, kit: HOUSE, prog: AM, bass: '0..0..0.8..0..5.', stab: '..x...x...x...x.', arp: 'x.xx.xx.x.xx.xx.', lead: [o, o, o, o, 21, o, 24, o, 21, o, 19, o, 16, o, o, o, o, o, o, o, 19, o, 21, o, 19, o, 16, o, 14, o, o, o] },
    { bpm: 118, kit: BREAK, prog: BLUES, bass: '0..00.8..0.0.85.', stab: '...x..x....x..x.', arp: '..x...x...x...x.', lead: [21, o, o, 20, 21, o, o, o, 16, o, o, 19, o, o, 21, o, 24, o, o, 23, 24, o, o, o, 21, o, o, o, o, o, o, o] },
    { bpm: 125, kit: HOUSE, prog: DM, bass: '..0..0..0..0..8.', stab: 'x..x..x.........', arp: 'xxxxxxxxxxxxxxxx', lead: [26, o, o, 24, o, o, 21, o, o, o, o, o, 17, o, 19, o, 21, o, o, 19, o, o, 17, o, o, o, o, o, 14, o, o, o] },
    { bpm: 120, kit: BREAK, prog: EM, bass: '0.00..8.0.00..85', stab: '....x..x....x..x', arp: 'x..x..x.x..x..x.', lead: [o, o, 23, o, 23, o, 21, o, o, 19, o, o, 16, o, o, o, o, o, 23, o, 23, o, 26, o, o, 21, o, o, 19, o, o, o] },
  ],
  race: [
    { bpm: 150, kit: RUSH, prog: AM, bass: '0000000000000000', stab: 'x..x..x.x..x..x.', arp: 'xxxxxxxxxxxxxxxx', lead: [21, o, 24, o, 28, o, 24, o, 21, o, 24, o, 28, o, 31, o, 29, o, 28, o, 24, o, 21, o, 23, o, 24, o, 26, o, 28, o] },
    { bpm: 156, kit: RUSH, prog: UP, bass: '0.8.0.8.0.8.0.8.', stab: '..x...x...x...x.', arp: 'x.xxx.xxx.xxx.xx', lead: [24, 26, 28, 24, 31, o, 28, o, 29, 28, 26, 29, 28, o, 24, o, 24, 26, 28, 24, 31, o, 33, o, 31, 29, 28, 26, 24, o, 24, o] },
    { bpm: 146, kit: RUSH, prog: DM, bass: '0.000.000.000.08', stab: 'x...x...x...x.x.', arp: 'xxxxxxxxxxxxxxxx', lead: [26, o, 26, 24, o, 26, o, 29, o, o, 26, o, 24, o, 21, o, 26, o, 26, 24, o, 26, o, 31, o, o, 29, o, 26, o, 24, o] },
  ],
  tense: [
    { bpm: 104, kit: { kick: 'x..x....x..x....', clap: '................', open: '................', shaker: 'x.x.x.x.x.x.x.x.' }, prog: [[9, m], [8, M]], bass: '0000000000000000', stab: '................' },
    { bpm: 112, kit: { kick: 'x...x...x...x...', clap: '................', open: '..............x.', shaker: '..x...x...x...x.' }, prog: [[2, m], [1, M]], bass: '0.00.00.0.00.00.', stab: '............x...' },
  ],
};

const hz = (n) => 65.41 * 2 ** (n / 12);

export function createBand(ctx, dest) {
  const last = {}; let layer = null; let rate = 1; let lastKick = -9;
  const grain = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
  const d = grain.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const env = (to, t, vol, dur, attack = 0.004) => {
    const g = new GainNode(ctx, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0005, t + Math.max(attack + 0.02, dur));
    g.connect(to);
    return g;
  };
  const osc = (to, type, f, t, dur, detune = 0) => {
    const x = new OscillatorNode(ctx, { type, frequency: f, detune });
    x.connect(to); x.start(t); x.stop(t + dur + 0.03);
    return x;
  };
  const hiss = (to, t, dur, vol, type, f, q = 0.8, end) => {
    const s = new AudioBufferSourceNode(ctx, { buffer: grain });
    const filter = new BiquadFilterNode(ctx, { type, frequency: f, Q: q });
    if (end) { filter.frequency.setValueAtTime(f, t); filter.frequency.exponentialRampToValueAtTime(end, t + dur); }
    s.connect(filter).connect(env(to, t, vol, dur, 0.002));
    s.start(t, Math.random() * 0.4, dur + 0.02);
  };

  function kick(me, t, vol = 0.62) {
    osc(env(me.drums, t, vol, 0.26, 0.002), 'sine', 165, t, 0.27).frequency.exponentialRampToValueAtTime(44, t + 0.1);
    hiss(me.drums, t, 0.012, 0.18, 'highpass', 3000);
    // Tout le reste s'écrase un instant sous la grosse caisse : c'est ce qui donne envie de bouger.
    const p = me.pump.gain;
    p.setValueAtTime(0.32, t);
    p.linearRampToValueAtTime(1, t + 0.2);
    if (me === layer) lastKick = t;
  }
  function clap(me, t, vol = 0.3) {
    for (const x of [0, 0.011, 0.022]) hiss(me.drums, t + x, 0.02, vol * 0.8, 'bandpass', 1500, 1.1);
    hiss(me.drums, t + 0.03, 0.15, vol, 'bandpass', 1700, 0.7);
  }
  function bass(me, t, n, dur) {
    const cut = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 260, Q: 5 });
    cut.frequency.setValueAtTime(900, t);
    cut.frequency.exponentialRampToValueAtTime(200, t + dur);
    cut.connect(env(me.pump, t, 0.3, dur * 1.1));
    osc(cut, 'sawtooth', hz(n), t, dur * 1.1);
    osc(cut, 'square', hz(n), t, dur * 1.1, 7);
  }
  function chord(me, t, root, shape, dur, bright) {
    const cut = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 700, Q: 1.5 });
    cut.frequency.setValueAtTime(bright, t);
    cut.frequency.exponentialRampToValueAtTime(700, t + dur);
    const g = env(me.pump, t, 0.075, dur);
    g.connect(me.echo);
    cut.connect(g);
    for (const x of shape) for (const k of [-9, 9]) osc(cut, 'sawtooth', hz(root + x + 24), t, dur, k);
  }
  function lead(me, t, n, dur, vol) {
    const g = env(me.pump, t, vol, dur, 0.008);
    g.connect(me.echo);
    osc(g, 'square', hz(n + 24), t, dur, -5);
    osc(g, 'sawtooth', hz(n + 24), t, dur, 6);
    osc(env(me.pump, t, vol * 0.6, 0.3), 'sine', hz(n + 48), t, 0.3); // un brin de clochette
  }

  function step(me, t, dt) {
    const s = me.style; const k = me.step % 16; const bar = Math.floor(me.step / 16);
    const [root, shape] = s.prog[bar % s.prog.length];
    const low = root > 7 ? root - 12 : root;
    const calm = me.name === 'tense';
    const full = bar % 8 >= 4; // la deuxième moitié ajoute une couche
    const fill = !calm && bar % 8 === 7 && k >= 8;
    if (s.kit.kick[k] === 'x' && !(fill && k > 12)) kick(me, t, calm ? 0.5 : 0.62);
    if (s.kit.clap[k] === 'x') clap(me, t);
    if (fill) hiss(me.drums, t, 0.07, 0.06 + (k - 8) * 0.028, 'bandpass', 1900, 0.7);
    if (s.kit.open[k] === 'x') hiss(me.drums, t, 0.12, 0.1, 'highpass', 7500);
    if (s.kit.shaker[k] === 'x') hiss(me.drums, t, 0.035, k % 4 === 2 ? 0.07 : 0.04, 'highpass', 9000);
    if (!calm && k % 4 === 0 && (me.name === 'lobby' || full)) hiss(me.drums, t, 0.1, 0.05, 'bandpass', 5600, 9); // grelots
    if (!calm && k === 0 && bar % 8 === 0) hiss(me.drums, t, 1.3, 0.13, 'highpass', 5000);
    if (!calm && bar % 8 === 7 && k === 0) hiss(me.pump, t, dt * 16, 0.07, 'bandpass', 500, 1.2, 7000);
    const b = s.bass[k];
    if (b !== '.') bass(me, t, low + { 0: 0, 5: 7, 8: 12 }[b], dt * 1.7);
    if (s.stab[k] === 'x') chord(me, t, low, shape, dt * 2.6, full ? 4200 : 2600);
    if (s.arp?.[k] === 'x' && (full || bar % 2)) {
      const g = env(me.pump, t, 0.035, 0.13);
      g.connect(me.echo);
      osc(g, 'square', hz(low + 36 + [...shape, 12][(me.step * 3) % 4]), t, 0.14);
    }
    const n = s.tune ? s.tune[me.step % s.tune.length] : bar % 8 >= 2 ? s.lead?.[me.step % 32] : null;
    if (n != null) lead(me, t, n, dt * (s.tune ? 3.4 : 2.4), s.tune ? 0.085 : full ? 0.07 : 0.055);
  }

  function schedule(me) {
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (me.at < now - 0.3) me.at = now + 0.05; // onglet resté en arrière-plan
    while (me.at < now + 0.18) {
      const dt = 15 / (me.style.bpm * rate);
      step(me, Math.max(now, me.at), dt);
      me.step++;
      me.at += dt;
    }
  }

  return {
    setRate(r) { rate = r; },
    /** Battement de la grosse caisse, pour que l'écran bouge en rythme. */
    beat: () => (layer ? Math.exp(-Math.max(0, ctx.currentTime - lastKick) * 7) : 0),
    /** Change d'ambiance en fondu enchaîné. Chaque ambiance a plusieurs morceaux : jamais deux fois le même de suite. */
    bed(name) {
      if (name === (layer?.name ?? null)) return;
      const now = ctx.currentTime;
      if (layer) {
        const old = layer;
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setTargetAtTime(0, now + 0.05, 0.22);
        setTimeout(() => { clearInterval(old.timer); old.gain.disconnect(); }, 1300);
        layer = null;
      }
      if (!name) return;
      const choices = STYLES[name].filter((s) => s !== last[name]);
      const style = choices[Math.floor(Math.random() * choices.length)];
      last[name] = style;
      const gain = new GainNode(ctx, { gain: 0 });
      gain.gain.setTargetAtTime(1, now, 0.1);
      gain.connect(dest);
      const me = { name, style, at: now + 0.08, step: 0, gain, drums: new GainNode(ctx), pump: new GainNode(ctx), echo: new GainNode(ctx, { gain: 0.32 }) };
      const delay = new DelayNode(ctx, { delayTime: 45 / style.bpm });
      const again = new GainNode(ctx, { gain: 0.34 });
      me.echo.connect(delay).connect(gain);
      delay.connect(again).connect(delay);
      me.drums.connect(gain); me.pump.connect(gain);
      me.timer = setInterval(() => schedule(me), 40);
      layer = me;
    },
  };
}
