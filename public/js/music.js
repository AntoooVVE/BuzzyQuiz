// Extraits du blindtest, clips et photos, préchargés pour démarrer sans attente.
import { audioContext } from './sounds.js';

const cache = new Map(); // jeton -> { url, promise }
let audio = null; let current = null;
let analyser = null; let data = null;

export function preload(tokens = []) {
  for (const t of tokens) load(t);
}
function load(token) {
  if (!cache.has(token)) {
    const direct = `/media/${token}`;
    const entry = { url: direct };
    entry.promise = fetch(direct).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => { entry.url = URL.createObjectURL(b); return entry.url; })
      .catch(() => { cache.delete(token); return direct; });
    cache.set(token, entry);
  }
  return cache.get(token);
}
export const local = (token) => load(token).promise;
/** Adresse utilisable tout de suite : la copie locale si elle est prête, sinon la lecture en direct. */
export const instant = (token) => cache.get(token)?.url ?? `/media/${token}`;

function plug(el) {
  const ctx = audioContext();
  if (!ctx) return;
  if (!analyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.72;
    analyser.connect(ctx.destination);
    data = new Uint8Array(analyser.frequencyBinCount);
  }
  ctx.createMediaElementSource(el).connect(analyser);
}

/** Ce que l'on entend, pour les visuels. */
export function spectrum() {
  if (!analyser || !audio || audio.paused) return { data: null, energy: 0 };
  analyser.getByteFrequencyData(data);
  let sum = 0;
  for (let i = 1; i < 14; i++) sum += data[i];
  return { data, energy: Math.min(1, Math.max(0, sum / 13 / 255 - 0.25) * 1.35) };
}

export function syncMusic({ token, playing, speed = 1, at = 0, natural = false }) {
  if (!token) { stop(); return; }
  if (current !== token) {
    stop(true);
    current = token;
    audio = new Audio();
    audio.loop = true;
    const el = audio;
    el.wanted = playing;
    plug(el);
    local(token).then((url) => {
      if (audio !== el) return;
      el.src = url;
      el.addEventListener('loadedmetadata', () => {
        if (at > 1 && Number.isFinite(el.duration)) el.currentTime = at % el.duration;
        apply(el, speed, natural);
        if (el.wanted) el.play().catch(() => {});
      }, { once: true });
    });
    return;
  }
  audio.wanted = playing;
  apply(audio, speed, natural);
  if (!audio.src) return;
  if (playing && audio.paused) audio.play().catch(() => {});
  if (!playing && !audio.paused) audio.pause();
}

function apply(el, speed, natural) {
  el.preservesPitch = natural;
  el.playbackRate = speed;
  el.defaultPlaybackRate = speed;
}

/** Fait glisser la vitesse pendant la lecture ; un écart de 0,2 % ne s'entend pas. */
export function glideTo(speed) {
  if (audio && Math.abs(audio.playbackRate - speed) > (speed === 1 ? 0 : speed * 0.002)) apply(audio, speed, false);
}

function stop(now = false) {
  if (!audio) return;
  const el = audio;
  audio = null; current = null;
  if (now) { el.pause(); return; }
  fadeOut(el);
}
export function fadeOut(el) {
  const fade = setInterval(() => {
    if (el.volume > 0.08) el.volume -= 0.08;
    else { el.pause(); clearInterval(fade); }
  }, 50);
}
