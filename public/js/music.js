// Extraits du blindtest et photos, préchargés pour démarrer sans attente.
const cache = new Map(); // jeton -> promesse d'adresse locale
let audio = null;
let current = null;
let fade = null;

export function preload(tokens = []) {
  for (const t of tokens) local(t);
}

export function local(token) {
  if (!cache.has(token)) {
    const url = `/media/${token}`;
    cache.set(token, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then((b) => URL.createObjectURL(b)).catch(() => { cache.delete(token); return url; }));
  }
  return cache.get(token);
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

function stop(now = false) {
  if (!audio) return;
  const el = audio;
  audio = null; current = null;
  clearInterval(fade);
  if (now) { el.pause(); return; }
  fade = setInterval(() => {
    if (el.volume > 0.08) el.volume -= 0.08;
    else { el.pause(); clearInterval(fade); }
  }, 60);
}
