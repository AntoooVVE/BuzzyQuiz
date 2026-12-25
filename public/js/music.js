// Extraits du blindtest, clips et photos, préchargés pour démarrer sans attente.
import { audioContext, gainOf, musicBus } from './sounds.js';

const cache = new Map(); // jeton -> { url, promise, trim }
let song = null; // { token, el, trim, fader, on }
let analyser = null; let data = null;

export function preload(tokens = []) {
  for (const t of tokens) load(t);
}
function load(token) {
  if (!cache.has(token)) {
    const direct = `/media/${token}`;
    const entry = { url: direct };
    entry.promise = fetch(direct).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(async (b) => {
        if (b.type.startsWith('audio')) entry.trim = await loudness(b);
        entry.url = URL.createObjectURL(b);
        return entry.url;
      })
      .catch(() => { cache.delete(token); return direct; });
    cache.set(token, entry);
  }
  return cache.get(token);
}
export const local = (token) => load(token).promise;
/** Adresse utilisable tout de suite : la copie locale si elle est prête, sinon la lecture en direct. */
export const instant = (token) => cache.get(token)?.url ?? `/media/${token}`;

/** Gain qui met tous les morceaux au même niveau d'écoute : un vieux titre et un tube récent sonnent aussi fort. */
const TARGET = 0.14; // environ -17 dB
async function loudness(blob) {
  const ctx = audioContext();
  if (!ctx) return undefined;
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const d = buf.getChannelData(0);
    const size = Math.floor(buf.sampleRate * 0.4);
    const blocks = [];
    for (let i = 0; i + size <= d.length; i += size) {
      let sum = 0;
      for (let k = i; k < i + size; k += 4) sum += d[k] * d[k];
      blocks.push((sum * 4) / size);
    }
    // Les passages presque silencieux ne comptent pas.
    const loud = Math.max(...blocks);
    const heard = blocks.filter((x) => x > loud / 20);
    return Math.min(2.2, Math.max(0.2, TARGET / Math.sqrt(heard.reduce((a, b) => a + b, 0) / heard.length)));
  } catch { return undefined; }
}
const trimOf = (token) => cache.get(token)?.trim ?? 0.5;
/** Volume du clip, pour qu'il enchaîne au même niveau que l'extrait. */
export const clipVolume = (token) => Math.min(1, trimOf(token) * gainOf('musique'));

function plug(token) {
  const ctx = audioContext();
  if (!analyser) {
    analyser = new AnalyserNode(ctx, { fftSize: 512, smoothingTimeConstant: 0.72 });
    data = new Uint8Array(analyser.frequencyBinCount);
  }
  const el = new Audio();
  el.loop = true;
  const source = ctx.createMediaElementSource(el);
  const me = { token, el, source, trim: new GainNode(ctx, { gain: 0.5 }), fader: new GainNode(ctx, { gain: 0 }), on: false };
  source.connect(analyser); // avant les volumes : les visuels réagissent toujours autant
  source.connect(me.trim).connect(me.fader).connect(musicBus());
  return me;
}

/** Ce que l'on entend, pour les visuels. */
export function spectrum() {
  if (!analyser || !song || song.el.paused) return { data: null, energy: 0 };
  analyser.getByteFrequencyData(data);
  let sum = 0;
  for (let i = 1; i < 14; i++) sum += data[i];
  return { data, energy: Math.min(1, Math.max(0, sum / 13 / 255 - 0.25) * 1.35) };
}

export function syncMusic({ token, playing, speed = 1, at = 0, natural = false }) {
  if (!token) { stop(); return; }
  if (song?.token === token) {
    song.wanted = playing;
    apply(song.el, speed, natural);
    if (song.el.src) sound(song, playing);
    return;
  }
  stop();
  const me = plug(token);
  song = me;
  me.wanted = playing;
  local(token).then((url) => {
    if (song !== me) return;
    me.trim.gain.value = trimOf(token);
    me.el.src = url;
    me.el.addEventListener('loadedmetadata', () => {
      if (at > 1 && Number.isFinite(me.el.duration)) me.el.currentTime = at % me.el.duration;
      apply(me.el, speed, natural);
      sound(me, me.wanted);
    }, { once: true });
  });
}

function ramp(me, to, seconds) {
  const g = me.fader.gain; const now = audioContext().currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(to, now + seconds);
}
/** Lecture et pause en fondu : la musique ne démarre ni ne s'arrête jamais d'un coup sec. */
function sound(me, on, seconds = on ? 0.6 : 0.3) {
  if (me.on === on) return;
  me.on = on;
  clearTimeout(me.halt);
  ramp(me, on ? 1 : 0, seconds);
  if (on) me.el.play().catch(() => {});
  else me.halt = setTimeout(() => me.el.pause(), seconds * 1000 + 40);
}

function apply(el, speed, natural) {
  el.preservesPitch = natural;
  el.playbackRate = speed;
  el.defaultPlaybackRate = speed;
}

/** Fait glisser la vitesse pendant la lecture ; un écart de 0,2 % ne s'entend pas. */
export function glideTo(speed) {
  if (song && Math.abs(song.el.playbackRate - speed) > (speed === 1 ? 0 : speed * 0.002)) apply(song.el, speed, false);
}

function stop() {
  if (!song) return;
  const me = song;
  song = null;
  sound(me, false, 0.9);
  setTimeout(() => { me.source.disconnect(); me.fader.disconnect(); }, 1100);
}

/** Fondu du son d'un clip, qui n'est pas relié à la table de mixage. */
const fades = new WeakMap();
export function fadeVolume(el, to, ms = 900) {
  clearInterval(fades.get(el));
  const from = el.volume; const t0 = performance.now();
  fades.set(el, setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.volume = Math.min(1, Math.max(0, from + (to - from) * k));
    if (k === 1) clearInterval(fades.get(el));
  }, 40));
}
