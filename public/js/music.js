// Extraits du blindtest, clips et photos, préchargés pour démarrer sans attente.
import { audioContext, musicBus } from './sounds.js';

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
        if (b.type.startsWith('audio')) entry.trim = await loudness(b, entry);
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
const TARGET = 0.075; // environ -22,5 dB : sous les bruitages et la voix de l'animateur
async function loudness(blob, entry) {
  const ctx = audioContext();
  if (!ctx) return undefined;
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    entry.sound = buf;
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
    return Math.min(2.2, Math.max(0.1, TARGET / Math.sqrt(heard.reduce((a, b) => a + b, 0) / heard.length)));
  } catch { return undefined; }
}
const trimOf = (token) => cache.get(token)?.trim ?? 0.28;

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

/** Une chanson est-elle en cours ? Elle continue alors pendant le classement. */
export const songOn = () => !!song?.on;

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

// ---------- Karaoké ----------
let voice = null; let asked = 0;
/** Joue le vrai enregistrement à partir de la seconde `from`, jusqu'à `to` s'il y en a une. Précis à l'échantillon près. */
export async function singAlong(token, { from = 0, to } = {}) {
  const me = ++asked;
  hush();
  if (!token) return;
  const wanted = audioContext().currentTime;
  await local(token);
  const ctx = audioContext();
  const sound = cache.get(token)?.sound;
  if (me !== asked || !sound) return;
  const start = from + ctx.currentTime - wanted; // chargement en retard : on rejoint la chanson où elle en est
  if (start >= (to ?? sound.duration)) return;
  const src = new AudioBufferSourceNode(ctx, { buffer: sound });
  const gain = new GainNode(ctx, { gain: 0 });
  const level = trimOf(token) * 1.35;
  const t = ctx.currentTime + 0.03;
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(level, t + 0.25);
  const end = t + (to ?? sound.duration) - start;
  gain.gain.setValueAtTime(level, Math.max(t + 0.26, end - 0.07));
  gain.gain.linearRampToValueAtTime(0, Math.max(t + 0.3, end));
  src.connect(gain).connect(musicBus());
  src.start(t, start, end - t + 0.05);
  voice = { src, gain, zero: t - start };
}
function hush() {
  if (!voice) return;
  const { gain, src } = voice; const now = audioContext().currentTime;
  voice = null;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(0, now, 0.1);
  setTimeout(() => src.disconnect(), 700);
}
/** Seconde de l'enregistrement que l'on entend en ce moment, retard des haut-parleurs compris. */
export const singingAt = () => { const ctx = audioContext(); return voice ? ctx.currentTime - (ctx.outputLatency || 0) - voice.zero : null; };
