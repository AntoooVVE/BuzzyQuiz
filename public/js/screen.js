// Grand écran : affichage, sons et animations. Aucune décision de jeu ici.
import { $, ESSAI, colorOf, connect, h, keepAwake, nb, points, rang, seconds, shape, timeLeft } from './common.js';
import { crystal } from './crystal.js';
import { focusLayers, softPhoto } from './defocus.js';
import { glideTo, instant, local, preload, singAlong, singingAt, songOn, spectrum, syncMusic } from './music.js';
import { songBack, songFrom, words } from './chant.js';
import { alarm, lightning, pulse, scenery, shake, visitor } from './motion.js';
import { cupsAt, guide, penalty, played, speedAt, worth } from './progression.js';
import { festive, ornaments } from './noel.js';
import { beat, bed, calm, play, setBedRate, setLevels, unlock } from './sounds.js';
import { createConfetti, createWorld } from './world.js';

const stage = $('#stage');
const crowd = $('#crowd');
const overlay = $('#overlay');
const world = createWorld(() => Math.max(spectrum().energy, 0.45 * beat()));
const confetti = createConfetti();
/** Une pluie de confettis s'entend autant qu'elle se voit. */
const burst = (n) => { confetti.burst(n); play('confetti'); };
document.body.append(ornaments());
$('#gate').prepend(festive('Le grand quiz de Noël'));
document.body.classList.add('home');
let state = null; let shown = null; let fx = null; let started = false; let joinInfo = null; let lastSecond = null; let toGo = 0;
let lastPart = 0; // flou et zoom au moment où la question s'arrête
let timers = []; let swapTimer = null; let clip = null;
const later = (ms, fn) => timers.push(setTimeout(fn, ms));
/** Pareil, mais survit au changement de vue en cours ; annulé seulement si l'étape change. */
const soon = (ms, fn) => { const { step } = state; setTimeout(() => { if (state.step === step) fn(); }, ms); };

const socket = connect({
  hello: (s) => s.emit('hello', { role: 'screen' }),
  onState(s) {
    const old = state;
    state = s;
    if (started) render(old);
  },
  onLink: (ok) => { $('#link').hidden = ok; },
});
socket.on('snowball', throwSnow);
socket.on('react', reaction);
socket.on('race', (taps) => { if (state?.question?.kind === 'tap' && state.phase === 'question') drive(taps); });

fetch('/api/rejoindre').then((r) => r.json()).then((j) => { joinInfo = j; if (state?.phase === 'lobby') { shown = null; if (started) render(state); } });
// Le ciel n'est jamais vide.
(function passing() {
  setTimeout(() => { if (started && !state?.paused) play(visitor() ? 'sleigh' : 'meteor'); passing(); }, 7000 + Math.random() * 9000);
}());
// Évite la mise en veille de l'hébergement gratuit pendant une longue pause.
setInterval(() => fetch('/healthz').catch(() => {}), 4 * 60 * 1000);

$('#go').addEventListener('click', async () => {
  await unlock();
  if (state?.sons) setLevels(state.sons);
  if (!ESSAI) document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake();
  started = true;
  world.pulse(1);
  $('#gate').classList.add('open');
  setTimeout(() => $('#gate').remove(), 900);
  if (state) render(null);
});

// ---------- Boucle d'animation liée au chrono ----------
/** Une grosse barre en bas et son chrono cerclé, seulement pendant que l'on répond. Du vert au rouge selon le temps restant. */
const time = $('#time');
const timeHue = (part) => Math.round(142 * Math.min(1, Math.max(0, (part - 0.25) / 0.45)));
function tick() {
  const c = state?.clock;
  const live = started && c && !c.auto && ['question', 'wager'].includes(state.phase);
  const box = $('#clock');
  const left = c ? timeLeft(c) : 0;
  const part = c ? left / c.total : 0;
  time.hidden = !live;
  alarm(live ? left / 1000 : null);
  pulse(started ? Math.max(beat(), spectrum().energy * 0.7) : 0);
  // Les cinq dernières secondes : la musique se fait toute petite pour laisser entendre les bips.
  calm(live && left <= 5200 && c.running);
  if (live) {
    time.style.setProperty('--p', part.toFixed(4));
    time.style.setProperty('--k', `hsl(${timeHue(part)} 85% 48%)`);
    const s = Math.ceil(left / 1000);
    const hurry = s <= 5;
    if (s !== lastSecond) {
      // Chaque seconde lance une onde autour du chiffre.
      $('b', box).replaceWith(h('b', {}, h('s'), h('s'), h('span', {}, s)));
      box.classList.toggle('hurry', hurry);
      if (hurry && s > 0 && c.running && lastSecond !== null) { play('tick'); play('heart'); world.pulse(0.5); }
      lastSecond = s;
    }
  } else {
    lastSecond = null;
    // Avant la course, trois coups sourds donnent le départ, sans chiffre à l'écran.
    const s = c && state.phase === 'ready' && state.question.kind === 'tap' ? Math.ceil(left / 1000) : 0;
    if (started && s !== toGo && s > 0 && s <= 3) { play('count'); world.pulse(0.9); shake(0.5); }
    toGo = s;
  }
  if (c && state.phase === 'question') {
    lastPart = part;
    $('.photo.live canvas')?.paint(part);
    if (state.question.speed > 0 && state.question.speed !== 1 && started) {
      const speed = speedAt(state.question.speed, part);
      glideTo(speed);
      const rate = $('.rate');
      if (rate) rate.textContent = `×${speed.toFixed(2).replace('.', ',')}`;
    }
    // Recul régulier à l'œil : l'échelle décroît de façon exponentielle.
    const zoom = $('.lens.live img');
    if (zoom) zoom.style.transform = `scale(${(11 ** part).toFixed(3)})`;
  }
  const table = $('.cups.live');
  if (table && state.phase === 'ready' && c) shuffleCups(table, 1 - part, c.running && started);
  const line = $('.lyrics.live');
  if (line) sing(line);
  const value = $('.worth b');
  if (value && c && state.phase === 'question') {
    value.textContent = nb(worth(part) * state.question.mult);
    $('.worth i').textContent = `Erreur : ${points(-penalty(part))}`;
  }
  if (started) {
    // La musique presse à la fin du chrono, et toute la soirée gagne un peu en vitesse.
    const mood = state?.round ? 1 + 0.06 * (state.round.index / state.round.all) : 1;
    setBedRate(mood * (live ? 1 + 0.12 * (1 - part) ** 2 : 1));
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);


// ---------- Rendu ----------
function render(old) {
  const s = state;
  if (fx !== null && s.fx.n !== fx) effect(s.fx.type);
  fx = s.fx.n;
  if (old && s.phase === 'lobby' && s.players.length > old.players.length) play('join');
  setLevels(s.sons);
  bed(ambience(s));
  melody(s);
  preload(s.preload);
  scenery(s.round ? [s.round.themeIcon, '❄️', '⭐'] : ['🎄', '🎁', '⭐', '🔔', '🍪', '🧦']);
  if (s.blur) focusLayers(s.blur);
  if (s.soon) prepare(s.soon);
  s.ahead?.forEach(prepare);
  tidyClips([s.soon, s.reveal, ...(s.ahead ?? [])]);

  const theme = s.phase === 'lobby' ? 'accueil' : s.phase === 'podium' ? 'finale' : ['explain', 'wager', 'ready', 'question', 'reveal'].includes(s.phase) ? s.round.type : '';
  document.body.dataset.theme = theme;
  world.dim = { lobby: 0.15, intro: s.round?.guide ? 0.5 : 0, roundwin: 0.2, podium: 0.1, board: 0.6, explain: 0.3 }[s.phase] ?? 0.55;
  document.body.classList.toggle('home', s.phase === 'lobby');

  const key = `${s.step}-${s.phase === 'lobby' ? `${s.mode}${s.teams.length}` : ''}`;
  if (key !== shown) {
    const first = shown === null;
    shown = key;
    clearTimeout(swapTimer);
    const card = !first && stinger(s, old);
    if (!first && s.step !== old?.step) entrance(s, old);
    if (card) { runSting(card); swapTimer = setTimeout(() => swap(s), 560); } else if (first || s.phase === 'lobby') swap(s); else dissolve(s);
  }
  music(s);
  if (s.phase === 'lobby' && $('#players')) lobbyPlayers(s);
  if (s.phase === 'question') spell(s.question);
  drawCrowd(s);
  drawOverlay(s);
}

/** Chaque nouvelle page arrive avec son petit bruit. */
function entrance(s, old) {
  if (s.phase === 'explain') play('whoosh');
  const fresh = ['wager', 'ready', 'question'].includes(s.phase) && !['wager', 'ready'].includes(old?.phase);
  if (fresh) play(s.question?.mult > 1 ? 'gold' : 'whoosh');
  if (s.phase === 'question' && s.question.kind === 'tap') play('crowd');
  // Chaque réponse tombe avec son petit coup.
  if (s.phase === 'question' && s.question.options) s.question.options.forEach((_, i) => soon(230 + i * 90, () => play('tile', i)));
}

function effect(type) {
  play(type, state.players.filter((p) => p.done).length - 1);
  if (type === 'buzz') { world.pulse(1.1); shake(1.4); }
  if (type === 'bad') { shake(1.2); lightning('#ff2440', 0.4); }
  if (type === 'timeup') { shake(1); lightning('#ff2440', 0.45); }
  if (type === 'good' || type === 'reveal') lightning('#fff', 0.35);
  if (type === 'good' || type === 'timeup') world.pulse(0.8);
}

/** L'ambiance sonore de chaque moment ; silence quand une vraie musique joue. */
const SONGS = new Set(['blindtest', 'quizson']);
let podiumParty = false;
function ambience(s) {
  if (s.phase !== 'podium') podiumParty = false;
  if (s.paused) return null;
  if (s.buzz) return 'tense';
  const q = s.question;
  if (s.phase === 'board' && songOn()) return null; // la chanson de la réponse continue
  if (q?.type === 'paroles' && ['ready', 'reveal'].includes(s.phase)) return null; // place à la vraie chanson
  if (q && SONGS.has(s.round.type) && s.phase !== 'wager') return ['question', 'reveal'].includes(s.phase) ? null : 'party';
  switch (s.phase) {
    case 'lobby': return 'lobby';
    case 'wager': return 'tense';
    case 'ready': return q.kind === 'tap' ? 'tense' : q.cups ? 'race' : 'think';
    case 'question': return q.kind === 'tap' ? 'race' : 'think';
    case 'reveal': return q.kind === 'tap' ? 'race' : 'think'; // la musique de la question continue sans coupure
    case 'podium': return podiumParty ? 'party' : null;
    default: return 'party';
  }
}

/** Fondu enchaîné entre deux vues. L'énoncé qui reste à l'écran, lui, glisse vers sa nouvelle place. */
function dissolve(s) {
  const slides = ['ready', 'question'].includes(s.phase) && stage.querySelector('.ask')?.textContent === kin(s.question?.text ?? '').textContent;
  if (!document.startViewTransition || slides || document.hidden) { swap(s); return; }
  const change = document.startViewTransition(() => swap(s));
  // Une étape passée très vite interrompt le fondu : rien à signaler.
  change.ready.catch(() => {});
  change.finished.catch(() => {});
}

function swap(s) {
  timers.forEach(clearTimeout);
  timers = [];
  const ask = stage.querySelector('.ask');
  const from = ask && { text: ask.textContent, box: ask.getBoundingClientRect() };
  if (clip) { const c = clip; clip = null; setTimeout(() => { c.el.pause(); c.el.removeAttribute('src'); c.el.load(); }, 1100); }
  stage.className = `s-${s.phase} ${withCard(s) ? 'side-card' : ''}`;
  stage.replaceChildren(...[VIEWS[s.phase](s)].flat().filter(Boolean));
  // L'énoncé glisse vers sa nouvelle place au lieu de réapparaître.
  const next = stage.querySelector('.ask');
  if (from && next && next.textContent === from.text) {
    next.classList.add('still');
    const to = next.getBoundingClientRect();
    next.animate([{ transform: `translate(${from.box.x + from.box.width / 2 - to.x - to.width / 2}px, ${from.box.y + from.box.height / 2 - to.y - to.height / 2}px) scale(${from.box.width / to.width})` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.2, 1, .3, 1)' });
  }
}

// ---------- Volets de transition ----------
function stinger(s, old) {
  if (old?.step === s.step) return null;
  if (s.phase === 'podium') return { icon: '🏆', title: 'Et le gagnant est', sub: '', sound: 'sting' };
  return null;
}
function runSting({ icon, title, sub, sound }) {
  const box = $('#sting');
  const line = () => h('p', { class: 'loop' }, `${title} `.repeat(8));
  box.replaceChildren(h('i'), h('i'), h('i'), h('div', { class: 'loops' }, line(), line(), line(), line()), h('section', {}, h('span', {}, icon), h('h1', {}, title), h('p', {}, sub)));
  box.hidden = false;
  box.classList.remove('go');
  void box.offsetWidth;
  box.classList.add('go');
  play(sound);
  clearTimeout(runSting.timer);
  runSting.timer = setTimeout(() => { box.hidden = true; }, 1950);
}

// ---------- Musique et clips ----------
function music(s) {
  const q = s.question;
  if (s.phase === 'board' && !s.paused && songOn()) return;
  if (!SONGS.has(q?.type) || !['question', 'reveal'].includes(s.phase)) { syncMusic({}); return; }
  const live = s.phase === 'question';
  const part = live && s.clock ? timeLeft(s.clock) / s.clock.total : 0;
  const at = live && s.clock ? (s.clock.total / 1000) * played(q.speed, part) : 0;
  if (clip?.on) { if (s.paused) clip.el.pause(); else clip.el.play().catch(() => {}); }
  syncMusic({ token: q.media, playing: !s.paused && !s.buzz, speed: live ? speedAt(q.speed, part) : 1, natural: !live, at });
}

/** Karaoké : la vraie chanson joue jusqu'au blanc, puis reprend à la réponse pour faire entendre la fin. */
let humming = '';
function melody(s) {
  const q = s.question;
  const on = q?.type === 'paroles' && !s.paused && ['ready', 'reveal'].includes(s.phase);
  const key = on ? `${s.step}` : '';
  if (key !== humming) {
    humming = key;
    if (!on) singAlong(null);
    // Le chant suit le chrono du serveur : après une pause ou une reconnexion, il reprend au bon endroit.
    else if (s.phase === 'ready') singAlong(q.media, { from: songFrom(q.tune) + (s.clock ? (s.clock.total - timeLeft(s.clock)) / 1000 : 0), to: q.tune.coupe });
    else singAlong(q.media, { from: songBack(q.tune) });
  }
}

/** Les clips se chargent en entier et à l'avance : lus depuis la mémoire, ils ne peuvent plus s'arrêter en cours de route. */
const clips = new Map(); // jeton -> { url, ready, abort }
function prepare({ clip: token, cover }) {
  if (cover) preload([cover]);
  if (!token || clips.has(token)) return;
  const abort = new AbortController();
  const entry = { url: null, abort };
  entry.ready = fetch(`/media/${token}`, { signal: abort.signal }).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
    .then((b) => { entry.url = URL.createObjectURL(b); return entry.url; })
    .catch(() => { if (clips.get(token) === entry) clips.delete(token); return null; });
  clips.set(token, entry);
}
/** Ne garde en mémoire que le clip du moment et les suivants. */
function tidyClips(wanted) {
  const keep = new Set([clip?.token, ...wanted.map((x) => x?.clip)]);
  for (const [token, c] of clips) {
    if (keep.has(token)) continue;
    clips.delete(token);
    c.abort.abort();
    if (c.url) setTimeout(() => URL.revokeObjectURL(c.url), 5000);
  }
}

/** La pochette et son disque, puis le clip s'ouvre par-dessus en iris, sans le son : l'extrait continue au même volume, sans creux ni coupure. */
function clipView(r) {
  const art = r.cover ? instant(r.cover) : null;
  const box = h('div', { class: 'clip' }, h('div', { class: 'disc' }, h('i'), art ? h('img', { src: art, alt: '' }) : h('span', {}, '🎵')));
  if (r.clip) {
    prepare(r);
    const el = h('video', { playsInline: true, loop: true, preload: 'auto' });
    const me = { el, token: r.clip, on: false };
    clip = me;
    el.muted = true;
    const open = () => {
      if (clip !== me || me.on) return;
      if (state?.paused) { setTimeout(open, 300); return; }
      me.on = true;
      box.classList.add('playing');
      play('iris');
      world.pulse(1);
    };
    el.addEventListener('playing', () => setTimeout(open, 900), { once: true });
    box.append(el);
    // Pas encore arrivé, ou réseau trop lent : la pochette reste à l'écran, jamais une image figée.
    clips.get(r.clip)?.ready.then((url) => {
      if (clip !== me || !url || (state.clock && timeLeft(state.clock) < 5000)) return;
      el.src = url;
      el.play().catch(() => {});
    });
  }
  return box;
}

// ---------- Petits composants ----------
const SPEED = { 1: 'Vitesse normale', 0.5: 'De plus en plus vite', 2: 'De moins en moins vite' };
const pace = (q) => h('p', { class: 'speed' }, SPEED[q.speed], q.speed !== 1 && h('b', { class: 'rate' }));

/** Titre cinétique : chaque mot surgit et s'élargit. */
function kin(text, cls = '', tag = 'h1') {
  const size = text.length > 75 ? 'long' : text.length > 36 ? 'mid' : '';
  // --w : le mot le plus long, pour ne jamais le couper.
  const el = h(tag, { class: `kin ${size} ${cls}`, style: { '--w': Math.max(...text.split(' ').map((w) => w.length)) } });
  // Un point d'interrogation ne doit jamais se retrouver seul à la ligne.
  text.replace(/ ([?!:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').split(' ').forEach((w, i) => el.append(i ? ' ' : '', h('span', { style: { '--i': i } }, h('b', {}, w))));
  return el;
}

/** Un nom tient toujours sur une ligne, quelle que soit sa longueur. */
const bigName = (name) => { const el = kin(name, 'name'); el.style.setProperty('--len', Math.max(5, name.length)); return el; };

const heading = (s) => h('p', { class: 'where' }, h('span', {}, `${s.round.themeIcon} ${s.round.theme}`), h('i', {}, `${s.round.q} / ${s.round.count}`), s.question?.mult > 1 && h('b', {}, `Points ×${s.question.mult}`));

const answers = (q, r) => h('ol', { class: `opts n${q.options.length} ${r ? 'done' : ''}` }, q.options.map((o, i) => {
  const c = colorOf(q.type, i);
  return h('li', { class: `c${c} ${r && i === r.correct ? 'yes' : ''}`, style: { '--i': i } }, shape(c), h('span', {}, o));
}));

function photo(q, live) {
  const from = live ? 1 : lastPart;
  const pic = softPhoto(q.media, from);
  // Réponse trouvée avant la fin : la mise au point se termine en douceur au lieu de sauter.
  if (!live && from > 0) settle((x) => pic.paint(from * x));
  return h('div', { class: `photo ${live ? 'live' : ''}` }, pic);
}
function settle(draw, ms = 1100) {
  const start = performance.now();
  (function frame(now) {
    const t = Math.min(1, Math.max(0, now - start) / ms);
    draw((1 - t) ** 3);
    if (t < 1) requestAnimationFrame(frame);
  }(start));
}
function lens(q, live) {
  const img = h('img', { alt: '', style: { 'object-position': q.focus ?? '50% 50%', 'transform-origin': q.focus ?? '50% 50%' } });
  local(q.media).then((u) => { img.src = u; });
  if (!live && lastPart > 0) { const from = lastPart; settle((x) => { img.style.transform = `scale(${11 ** (from * x)})`; }); }
  return h('div', { class: `lens ${live ? 'live' : ''}` }, img);
}

const HUES = [348, 268, 214, 162, 38, 318, 190, 24, 285, 145];
const hue = (pid) => HUES[parseInt(pid.slice(0, 6), 16) % HUES.length];

const CUP = '<svg viewBox="0 0 100 118" aria-hidden="true"><defs><linearGradient id="cupg" x1="0" x2="1"><stop offset="0" stop-color="#ff6b7d"/><stop offset=".35" stop-color="#ef2b45"/><stop offset="1" stop-color="#8f0d26"/></linearGradient></defs><path d="M24 5h52q5 0 6 5l13 98q1 8-8 8H13q-9 0-8-8l13-98q1-5 6-5z" fill="url(#cupg)"/><path d="M15.500 38h69l3.700 28H11.800z" fill="#fff"/><path d="M50 40l3 8 8-2-5 7 5 7-8-2-3 7-3-7-8 2 5-7-5-7 8 2z" fill="#ef2b45"/><ellipse cx="50" cy="109" rx="45" ry="7" fill="#6d0719"/></svg>';
/** Trois gobelets. `gift` : place du gobelet qui cache le cadeau. */
function cups(q, cls, gift) {
  const box = h('div', { class: `cups ${cls}` }, h('span', { class: 'gift', style: { '--x': gift } }, q.sled), [0, 1, 2].map(() => { const c = h('div', { class: 'cup' }); c.innerHTML = CUP; return c; }));
  box.game = q.cups;
  return box;
}
function placeCups(box, t) {
  const { cups: list, done } = cupsAt(box.game.swaps, t);
  box.querySelectorAll('.cup').forEach((el, i) => { el.style.setProperty('--x', list[i].x); el.style.setProperty('--y', list[i].y); el.style.zIndex = list[i].y < 0 ? 3 : 1; });
  return done;
}
/** Le cadeau se montre, le gobelet se pose, puis tout se mélange. L'image suit le chrono : la pause la fige. */
function shuffleCups(box, t, sound) {
  const lift = t < 0.24 ? 1 : Math.max(0, 1 - (t - 0.24) / 0.05);
  const hidden = box.querySelectorAll('.cup')[box.game.start];
  hidden.style.setProperty('--lift', lift);
  $('.gift', box).style.opacity = lift > 0 ? 1 : 0;
  const done = placeCups(box, Math.min(1, Math.max(0, (t - 0.32) / 0.63)));
  if (box.done !== undefined && done !== box.done && sound) play('slide');
  box.done = done;
}

/** Paroles de karaoké : chaque syllabe se remplit pendant qu'on la chante, la fin reste à trouver. */
const lyrics = (q, end) => h('p', { class: `lyrics live ${end ? 'full' : ''} ${q.start.length > 78 ? 'long' : q.start.length > 46 ? 'mid' : ''}` },
  words(q.start).flatMap((w) => [h('span', { class: 'word' }, w.map((x) => h('span', { class: 'syl', style: { '--p': end ? '100%' : '0%' } }, x))), ' ']), h('b', {}, end ?? '\u00a0'));
function sing(line) {
  const song = state.phase === 'reveal' ? state.reveal?.tune : state.question?.tune; // pendant un fondu, l'ancienne vue est encore là
  if (!song || state.paused) return;
  const at = state.phase === 'question' ? Infinity : singingAt(); // les réponses s'affichent : tout est chanté
  if (at === null) return;
  const fill = (el, from, to) => el.style.setProperty('--p', `${Math.min(100, Math.max(0, ((at - from) / (to - from)) * 100))}%`);
  if (state.phase === 'reveal') { fill($('b', line), song.coupe, song.bout); return; }
  line.querySelectorAll('.syl').forEach((el, i) => {
    const from = song.notes[i]; const next = song.notes[i + 1] ?? song.coupe;
    const to = Math.min(next, from + 0.9); // une longue tenue ne laisse pas le mot à moitié rempli
    fill(el, from, to);
    el.classList.toggle('now', at >= from && at < next);
  });
  line.classList.toggle('stop', at >= song.coupe);
}

/** Lettres de l'expression ; les cases encore cachées sont des « _ ». */
function tiles(text) {
  return h('p', { class: 'tiles', style: { '--len': Math.max(16, text.length) } }, text.split(' ').map((w) => h('span', {}, [...w].map((c) => h('i', { class: c === '_' ? 'off' : /\p{L}/u.test(c) ? '' : 'mark' }, c === '_' ? '' : c)))));
}
function spell(q) {
  const box = $('.tiles');
  if (!box || !q.letters) return;
  const slots = box.querySelectorAll('i');
  [...q.letters].filter((c) => c !== ' ').forEach((c, i) => { if (c !== '_' && slots[i].className === 'off') { slots[i].className = 'new'; slots[i].textContent = c; play('letter'); } });
  const hint = $('.hint');
  if (q.hint && !hint.textContent) { hint.textContent = `Indice : ${q.hint}`; hint.classList.add('on'); play('star'); }
}
/** Ce que vaut une bonne réponse à cet instant. */
const stakes = (q) => h('p', { class: 'worth' }, h('b', {}, nb(1000 * q.mult)), ' points', h('i', {}, `Erreur : ${points(-penalty(1))}`));

// ---------- Vues ----------
const VIEWS = {
  lobby: () => [
    festive('Le grand quiz de Noël'),
    h('section', { class: 'invite' }, h('div', { class: 'qr' }, qr()), h('p', {}, 'Scanne le QR Code'), h('p', { class: 'or' }, 'ou'), h('p', {}, 'Lien : ', h('strong', {}, joinInfo?.url.replace(/^https?:\/\/|\/$/g, '') ?? '…'))),
    h('section', { class: 'guests' }, h('h2', { id: 'total' }), h('div', { id: 'players' })),
  ],

  intro(s) {
    world.pulse(1);
    if (s.round.guide) {
      const { jeu, points: rows } = guide(s.round.count);
      return [h('section', { class: 'guide' }, kin('Comment on joue ?'),
        h('ol', {}, jeu.map(([icon, text], i) => h('li', { style: { '--i': i } }, h('span', {}, icon), h('p', {}, text)))),
        h('ul', {}, rows.map(([kind, icon, name, value, why], i) => h('li', { class: kind, style: { '--i': i } }, h('span', {}, icon), h('b', {}, name), h('strong', {}, value), h('p', {}, why)))))];
    }
    return [h('section', { class: 'intro' }, s.round.total > 1 ? h('span', { class: 'giant' }, s.round.n) : h('span', { class: 'icon tree' }, '🎄'), h('div', {}, h('p', {}, `${s.round.total > 1 ? `Manche ${s.round.n} sur ${s.round.total}, ` : ''}${s.round.count} question${s.round.count > 1 ? 's' : ''}`), kin(s.round.nom), h('p', { class: 'rule' }, s.round.regle),
      s.round.mixed && h('ul', { class: 'menu' }, s.round.themes.map((t, i) => h('li', { 'data-theme': t.type, style: { '--i': i } }, `${t.icone} ${t.nom}`)))))];
  },

  explain: (s) => [h('section', { class: 'explain' }, h('div', { class: 'what' }, h('span', { class: 'icon' }, s.round.themeIcon), kin(s.round.theme)),
    h('ol', {}, s.round.etapes.map(([icon, text], i) => h('li', { style: { '--i': i } }, h('span', {}, icon), h('p', {}, text)))))],

  wager: (s) => [heading(s), h('section', { class: 'center' }, h('span', { class: 'icon' }, '🎁'), kin('Faites vos mises !'), h('p', { class: 'sub' }, 'Choisissez sur votre téléphone la part de vos points à risquer.'))],

  ready(s) {
    const q = s.question;
    if (q.type === 'celebrite') focusLayers(q.media);
    if (q.kind === 'tap') return [heading(s), h('section', { class: 'center' }, h('span', { class: 'icon' }, q.sled), kin(q.text, 'ask'), h('p', { class: 'sub' }, s.round.consigne))];
    if (q.cups) return [heading(s), kin(q.text, 'ask small', 'h2'), cups(q, 'live', q.cups.start), h('p', { class: 'sub mid' }, s.round.consigne)];
    if (q.type === 'paroles') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), lyrics(q), h('p', { class: 'sub' }, 'Tout le monde chante !'))];
    return [heading(s), h('section', { class: 'center' }, q.type === 'difficile' && h('p', { class: 'double' }, '🔥 Question difficile ', h('b', {}, 'Points ×2')), kin(q.text, 'ask'))];
  },

  question(s) {
    const q = s.question;
    if (q.kind === 'tap') { play('go'); return [heading(s), kin(q.text, 'ask small', 'h2'), track(s)]; }
    const beside = { quizson: () => crystal(), celebrite: () => photo(q, true) }[q.type];
    if (beside) return [heading(s), h('section', { class: `duo d-${q.type}` }, h('div', { class: 'show' }, beside()), h('div', { class: 'pick' }, kin(q.text, 'ask small', 'h2'), q.speed && q.speed !== 1 && pace(q), answers(q))), stakes(q)];
    if (q.cups) { const box = cups(q, '', 0); placeCups(box, 1); return [heading(s), kin(q.text, 'ask small', 'h2'), box, answers(q), stakes(q)]; }
    if (q.type === 'paroles') return [heading(s), kin(q.text, 'ask small', 'h2'), lyrics(q), answers(q), stakes(q)];
    if (q.type === 'plusmoins') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), h('p', { class: 'mark-nb', style: { '--len': q.repere.length + 2 } }, `${q.repere} ?`)), answers(q), stakes(q)];
    if (q.type === 'expression') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), tiles(q.letters), h('p', { class: 'hint' })), stakes(q)];
    if (q.kind === 'choice') return [heading(s), kin(q.text, 'ask top'), answers(q), stakes(q)];
    if (q.kind === 'number') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask'), h('p', { class: 'sub' }, `Écris ton estimation sur ton téléphone${q.annee ? ' : une année' : q.unit ? `, en ${q.unit}` : ''}.`))];
    const visual = { zoom: () => lens(q, true), blindtest: () => crystal() }[q.type]();
    return [heading(s), h('section', { class: `center v-${q.type}` }, visual, kin(q.text, 'ask small', 'h2'), q.speed && pace(q)), stakes(q)];
  },

  reveal(s) {
    const q = s.question; const r = s.reveal;
    if (r.winner) later(350, () => { burst(110); play(r.winner.streak || q.mult > 1 ? 'ovation' : 'applause'); }); else later(300, () => play('aww'));
    const info = r.info && h('p', { class: 'info' }, r.info);
    if (q.kind === 'tap') {
      if (r.winner) later(900, () => { burst(200); play('ovation'); });
      return [heading(s), kin(r.winner ? `${r.winner.name} l'emporte !` : 'Personne n\'a couru !', 'ask small', 'h2'), track(s, r)];
    }
    if (q.type === 'blindtest' || q.type === 'quizson') {
      return [heading(s), clipView(r), h('section', { class: 'credits' }, h('div', {}, kin(r.answer, 'answer'), h('p', { class: 'artist' }, r.detail)))];
    }
    if (q.cups) {
      const box = cups(q, 'open', r.correct);
      placeCups(box, 1);
      const found = cupsAt(q.cups.swaps, 1).cups.findIndex((c) => c.x === r.correct);
      later(500, () => { box.querySelectorAll('.cup')[found].style.setProperty('--lift', 1); play('star'); });
      return [heading(s), kin('C\'était là !', 'ask small', 'h2'), box];
    }
    if (q.type === 'paroles') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), lyrics(q, r.answer), h('p', { class: 'by' }, r.detail))];
    if (q.type === 'expression') return [heading(s), h('section', { class: 'center' }, tiles(r.answer), h('p', { class: 'hint on' }, r.info))];
    if (q.type === 'plusmoins') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), roll(q, r), h('p', { class: 'sub' }, `C'est ${r.correct === 0 ? 'plus' : 'moins'} que ${q.repere} !`))];
    if (q.kind === 'choice' && q.type !== 'celebrite') {
      later(120, () => play('drop'));
      const list = answers(q, r);
      later(620, () => takeOver(list));
      const found = r.answered ? h('p', { class: 'found' }, `${r.good} sur ${r.answered} ${r.good > 1 ? 'ont' : 'a'} la bonne réponse`) : null;
      return [heading(s), kin(q.text, 'ask top'), list, h('div', { class: 'under' }, info ?? found)];
    }
    if (q.kind === 'number') {
      return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), roll(q, r), info)];
    }
    return [heading(s), h('section', { class: 'side' }, h('figure', {}, q.type === 'zoom' ? lens(q) : photo(q), h('figcaption', {}, r.credit)), h('div', {}, kin(r.answer, 'answer')))];
  },

  board(s) {
    const title = boardTitle(s);
    later(500, () => play('slide'));
    if (title.endsWith('prend la tête !')) later(900, () => play('crowd'));
    return [h('header', { class: 'top', style: { '--len': title.length } }, kin(title, 'title'), h('div', { class: 'recap' }, s.recap && h('p', {}, 'La réponse : ', h('b', {}, s.recap)),
    s.fastest && h('p', { class: 'flash' }, '⚡ ', h('b', {}, s.fastest.name), ` en ${seconds(s.fastest.time)}`))), ranking(s)];
  },

  roundwin(s) {
    const w = s.winner;
    world.pulse(1.1);
    later(450, () => { burst(280); play('ovation'); });
    const line = () => h('p', {}, `${w.name}  `.repeat(12));
    return [h('div', { class: 'wall', 'aria-hidden': 'true' }, line(), line(), line(), line(), line()), h('section', { class: 'spot' }, h('p', {}, `Meilleur score de la manche ${s.round.n}`), h('span', { class: 'face' }, w.avatar), bigName(w.name), h('em', {}, `${points(w.pts)} points`))];
  },

  podium,
};

/** Le titre du classement raconte la partie. */
function boardTitle(s) {
  const list = s.teams.length ? s.teamBoard : s.board;
  const name = (x) => (s.teams.length ? s.teams[x.team].nom : x.name);
  const top = list.filter((x) => x.rank === 1);
  if (s.round.index > 1 && top.length === 1 && top[0].score > 0 && top[0].prevRank > 1) return `${name(top[0])} prend la tête !`;
  const left = s.round.all - s.round.index;
  if (s.round.all >= 20 && left * 2 === s.round.all) return 'Mi-parcours !';
  if (left > 0 && left % 10 === 0) return `Plus que ${left} questions !`;
  return s.teams.length ? 'Les équipes' : 'Le classement';
}

/** Piste de course : une ligne par joueur. */
function track(s, r) {
  const list = r ? [...s.players].sort((a, b) => (r.race[b.pid] ?? 0) - (r.race[a.pid] ?? 0)) : s.players.filter((p) => p.on);
  const box = h('ol', { class: `track20 ${r ? 'ended' : ''}`, style: { '--n': Math.max(5, list.length) } }, list.map((p, i) => {
    const n = r?.race[p.pid] ?? 0;
    const li = h('li', { class: r && i === 0 && n ? 'first' : '', style: { '--h': hue(p.pid), '--x': 0 } }, h('b', {}, p.name), h('div', {}, h('span', {}, s.question.sled, h('i', {}, p.avatar))), h('em', {}, r ? n : ''));
    li.dataset.pid = p.pid;
    return li;
  }));
  if (r) requestAnimationFrame(() => drive(r.race, box));
  return box;
}
function drive(taps, box = $('.track20')) {
  if (!box) return;
  const goal = Math.max(box.classList.contains('ended') ? 1 : 60, ...Object.values(taps).map((n) => n * (box.classList.contains('ended') ? 1 : 1.12)));
  for (const li of box.children) li.style.setProperty('--x', (taps[li.dataset.pid] ?? 0) / goal);
}

const exact = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Le nombre défile jusqu'à la bonne valeur. */
function roll(q, r) {
  const el = h('h1', { class: 'answer roll' }, '…');
  const t0 = performance.now();
  const from = q.annee ? r.value - 200 : 0;
  (function step(now) {
    const k = Math.min(1, Math.max(0, (now - t0) / 1300));
    if (k === 1) { el.textContent = r.answer; el.classList.add('hit'); return; }
    const v = Math.round(from + (r.value - from) * (1 - (1 - k) ** 4));
    el.textContent = q.annee ? v : nb(v);
    requestAnimationFrame(step);
  }(t0));
  return el;
}

/** La bonne réponse prend toute la place laissée par les autres. */
function takeOver(list) {
  const li = list.querySelector('.yes');
  if (!li?.isConnected) return;
  const a = li.getBoundingClientRect(); const b = list.getBoundingClientRect();
  Object.assign(li.style, { left: `${a.x - b.x}px`, top: `${a.y - b.y}px`, width: `${a.width}px`, height: `${a.height}px` });
  list.style.height = `${b.height}px`;
  li.classList.add('free');
  void li.offsetWidth;
  Object.assign(li.style, { left: 0, top: 0, width: '100%', height: '100%' });
  li.classList.add('big');
}

function qr() {
  if (!joinInfo) return '';
  const svg = new DOMParser().parseFromString(joinInfo.qr, 'image/svg+xml').documentElement;
  svg.setAttribute('aria-label', 'QR code pour rejoindre');
  return document.importNode(svg, true);
}

function lobbyPlayers(s) {
  const box = $('#players');
  const n = s.players.length;
  $('#total').textContent = n ? `${n} ${n > 1 ? 'joueurs prêts' : 'joueur prêt'}` : 'En attente des premiers joueurs';
  const known = new Set([...box.querySelectorAll('li')].map((l) => l.dataset.pid));
  const make = (p, i) => {
    const l = h('li', { class: `${p.on ? '' : 'away'} ${known.has(p.pid) ? '' : 'new'}`, style: { '--h': hue(p.pid), '--i': i } }, h('span', {}, p.avatar), h('b', {}, p.name));
    l.dataset.pid = p.pid;
    return l;
  };
  if (!s.teams.length) { box.className = n > 12 ? 'many' : ''; box.replaceChildren(h('ul', {}, s.players.map(make))); return; }
  box.className = 'byteam';
  const alone = s.players.filter((p) => p.team === null);
  box.replaceChildren(...s.teams.map((t, i) => h('section', { style: { '--c': t.couleur } }, h('h3', {}, `${t.icone} ${t.nom}`), h('ul', {}, s.players.filter((p) => p.team === i).map(make)))),
    alone.length ? h('section', {}, h('h3', {}, 'Sans équipe'), h('ul', {}, alone.map(make))) : '');
}

/** La carte « En direct » accompagne les mises, les questions et les réponses. La course a déjà sa piste. */
const withCard = (s) => ['wager', 'reveal'].includes(s.phase) || (s.phase === 'question' && s.question.kind !== 'tap');
/** Qui a répondu et ce qu'il a mis en jeu ; à la réponse, la carte devient « Résultats ». */
function drawCrowd(s) {
  const on = withCard(s);
  crowd.hidden = !on;
  if (!on) { crowd.replaceChildren(); return; }
  if (s.phase === 'reveal') { results(s); return; }
  if (crowd.classList.contains('results')) { crowd.className = ''; crowd.replaceChildren(); }
  const buzzer = s.phase === 'question' && s.question.kind === 'buzzer';
  const list = s.players.filter((p) => p.on || p.done);
  if (!crowd.firstChild) crowd.replaceChildren(h('h2', {}, 'En direct', h('b')), h('ul'));
  const ul = $('ul', crowd);
  crowd.style.setProperty('--n', Math.max(1, list.length));
  crowd.classList.toggle('dense', list.length > 12);
  $('h2 b', crowd).textContent = buzzer ? '' : `${list.filter((p) => p.done).length} / ${list.length}`;
  const rows = new Map([...ul.children].map((li) => [li.dataset.pid, li]));
  const order = [...list].sort((a, b) => (b.win ?? 0) - (a.win ?? 0) || !!b.done - !!a.done || !!a.blocked - !!b.blocked);
  order.forEach((p, i) => {
    let li = rows.get(p.pid);
    rows.delete(p.pid);
    if (!li) {
      li = h('li', { style: { '--h': hue(p.pid) } }, h('span', {}, p.avatar), h('b', {}, p.name), h('p'));
      li.dataset.pid = p.pid;
      ul.append(li);
    }
    li.style.setProperty('--i', i);
    li.className = `${p.done ? 'done' : ''} ${p.blocked ? 'blocked' : ''} ${buzzer ? 'free' : ''}`;
    // Pendant la question, les points en jeu, sans dire si la réponse est bonne.
    const say = p.lose ? [p.win && h('em', {}, points(p.win)), h('i', {}, points(p.lose))].filter(Boolean) : p.done ? [h('em', {}, '✓')] : [];
    const text = `${s.step} ${say.map((x) => x.textContent).join(' ')}`;
    if (li.said !== text) { li.said = text; li.lastChild.replaceChildren(...say); }
  });
  rows.forEach((li) => li.remove());
}

/** Le gagnant de l'épreuve en grand, puis les autres : du plus rapide au plus lent, ou le trio de tête quand la question classe les joueurs. */
function results(s) {
  if (results.step === s.step && crowd.className) return;
  results.step = s.step;
  const { question: q } = s;
  const ranked = ['number', 'tap'].includes(q.kind);
  const list = s.players.filter((p) => (ranked ? p.rank <= 3 && p.delta > 0 : p.ok))
    .sort((a, b) => (ranked ? a.rank - b.rank : (a.time ?? 0) - (b.time ?? 0) || b.delta - a.delta));
  const note = (p) => (p.guess !== undefined ? (q.annee ? p.guess : exact(p.guess)) : p.time !== undefined ? seconds(p.time) : null);
  const [first, ...others] = list;
  crowd.className = `results ${others.length > 6 ? 'dense' : ''}`;
  crowd.style.setProperty('--n', others.length);
  if (!first) {
    crowd.replaceChildren(h('h2', {}, 'Résultats'), h('p', { class: 'nobody' }, h('span', {}, '🙈'), h('b', {}, 'Aucun gagnant'), q.kind === 'tap' ? 'Personne n\'a couru.' : q.kind === 'number' ? 'Personne n\'a répondu.' : 'Personne n\'a trouvé la bonne réponse.'));
  } else {
    const title = { number: 'Le plus proche', tap: 'Le plus rapide', buzzer: 'A trouvé' }[q.kind] ?? 'Le plus rapide';
    const streak = s.reveal.winner?.pid === first.pid && s.reveal.winner.streak;
    crowd.replaceChildren(h('h2', {}, 'Résultats'),
      h('div', { class: 'hero', style: { '--h': hue(first.pid) } }, h('span', {}, first.avatar, h('i', {}, '👑')),
        h('div', {}, h('small', {}, note(first) !== null ? `${title} : ` : title, note(first) !== null && h('b', {}, note(first))), h('h3', { style: { '--len': Math.max(8, first.name.length) } }, first.name), h('strong', {}, points(first.delta)), streak && h('em', {}, `🔥 ${streak} d'affilée`))),
      h('ul', {}, others.map((p, i) => h('li', { class: 'ok', style: { '--h': hue(p.pid), '--i': i } }, h('span', {}, p.avatar),
        h('b', {}, p.name, note(p) !== null && h('small', {}, ranked ? `${rang(p.rank)}, ${note(p)}` : note(p))), h('p', {}, h('strong', {}, points(p.delta)))))));
  }
  // Les points tombent un par un, avec leur pièce.
  const won = Math.min(8, list.length);
  for (let i = 0; i < won; i++) soon(700 + i * 90, () => play('coin', i));
  if (s.players.some((p) => p.delta < 0)) soon(700 + won * 90 + 150, () => play('lose'));
}

function drawOverlay(s) {
  const key = s.paused ? 'pause' : s.phase === 'question' && s.buzz ? `buzz-${s.buzz.pid}` : '';
  if (overlay.dataset.key === key) return;
  overlay.dataset.key = key;
  clearTimeout(drawOverlay.timer);
  if (!key) { overlay.classList.add('leaving'); drawOverlay.timer = setTimeout(() => { overlay.hidden = true; }, 380); return; }
  overlay.hidden = false;
  overlay.className = s.paused ? 'pause' : 'buzzed';
  if (s.paused) { overlay.replaceChildren(kin('Pause')); return; }
  const t = s.teams[s.buzz.team];
  const line = () => h('p', {}, `${s.buzz.name}  `.repeat(12));
  overlay.style.setProperty('--c', t?.couleur ?? `hsl(${hue(s.buzz.pid)} 88% 52%)`);
  overlay.replaceChildren(h('div', { class: 'wall', 'aria-hidden': 'true' }, line(), line(), line(), line(), line()), h('section', {}, h('span', { class: 'face' }, s.buzz.avatar), bigName(s.buzz.name), h('p', {}, t ? `${t.icone} ${t.nom}, à vous !` : 'À toi, on t\'écoute !')));
}

/** Course : chaque barre avance avec le score et double les autres. */
function ranking(s) {
  const team = s.teams.length > 0;
  const rows = team
    ? s.teamBoard.map((t) => ({ ...t, name: s.teams[t.team].nom, avatar: s.teams[t.team].icone, color: s.teams[t.team].couleur, delta: t.score - t.prevScore, mates: s.board.filter((p) => p.team === t.team) }))
    : s.board.slice(0, 20).map((p) => ({ ...p, color: `hsl(${hue(p.pid)} 85% 52%)` }));
  const before = [...rows].sort((a, b) => (a.prevRank || 99) - (b.prevRank || 99) || a.rank - b.rank);
  const max = Math.max(1, ...rows.map((r) => r.score));
  const maxPrev = Math.max(1, ...rows.map((r) => r.prevScore));
  // Au-delà de dix joueurs, le classement continue dans une deuxième colonne : personne n'est oublié.
  const split = rows.length > 10 ? Math.ceil(rows.length / 2) : 0;
  const base = split ? 80 : 42;
  const len = (v, m) => `${base + (100 - base) * (Math.max(0, v) / m)}%`;
  const put = (el, i) => { el.style.setProperty('--y', split ? i % split : i); el.style.setProperty('--col', split && i >= split ? 1 : 0); };
  return h('ol', { class: `race ${team ? 'teams' : ''} ${split ? 'split' : ''}`, style: { '--n': split || Math.max(team ? 5 : 7, rows.length) } }, rows.map((r, i) => {
    const score = h('b', {}, nb(r.prevScore));
    const el = h('li', { class: r.rank === 1 ? 'first' : '', style: { '--w': len(r.prevScore, maxPrev), '--c': r.color, '--i': i } },
      h('i', {}, r.rank), h('div', { class: 'track' }, h('div', { class: 'run' }, h('strong', {}, r.name, r.mates && h('small', {}, r.mates.map((m) => m.avatar).join(' '))), h('span', {}, r.avatar))), h('p', {}, score, r.delta ? h('em', { class: r.delta < 0 ? 'minus' : '' }, points(r.delta)) : ''));
    put(el, before.indexOf(r));
    later(550, () => { put(el, i); el.style.setProperty('--w', len(r.score, max)); countUp(score, r.prevScore, r.score); });
    return el;
  }));
}

function countUp(el, from, to) {
  const t0 = performance.now();
  (function step(now) {
    const k = Math.min(1, Math.max(0, (now - t0) / 900));
    el.textContent = nb(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  }(t0));
}

/** Podium : troisième, deuxième, puis roulement de tambour et colonne de lumière. */
function podium(s) {
  const team = s.teams.length > 0;
  const all = team ? s.teamBoard.map((t) => ({ ...t, name: s.teams[t.team].nom, avatar: s.teams[t.team].icone })) : s.board;
  const steps = [1, 0, 2].map((i) => {
    const p = all[i];
    const el = h('div', { class: `step p${i + 1} ${p ? '' : 'empty'}` }, h('div', { class: 'who' }, p && [h('span', { class: 'face' }, p.avatar), h('h2', {}, p.name), h('p', {}, `${nb(p.score)} points`)]), h('div', { class: 'column' }, h('b', {}, p?.rank ?? '')));
    if (p) {
      later({ 0: 7000, 1: 3700, 2: 1500 }[i], () => {
        el.classList.add('up');
        play(i ? 'step' : 'final');
        play(i ? 'applause' : 'ovation');
        world.pulse(i ? 0.6 : 1.3);
        if (!i) { podiumParty = true; later(3200, () => bed('party')); stage.classList.add('won'); burst(340); later(4200, () => play('ovation')); for (let k = 1; k < 6; k++) later(k * 1300, () => { burst(170); world.pulse(0.7); }); }
      });
    }
    return el;
  });
  later(4900, () => play('drum'));
  const rest = team ? s.board.slice(0, 6) : s.board.slice(3);
  const list = rest.length ? h('ol', { class: 'rest' }, rest.map((p) => h('li', {}, h('i', {}, rang(p.rank)), ` ${p.avatar} ${p.name} `, h('b', {}, nb(p.score))))) : null;
  if (list) later(9000, () => list.classList.add('up'));
  // La fête terminée, le classement complet reste à l'écran.
  if (s.board.length) later(20000, () => {
    const show = () => stage.replaceChildren(...finalBoard(s));
    play('whoosh');
    if (document.startViewTransition && !document.hidden) document.startViewTransition(show).finished.catch(() => {}); else show();
  });
  return [h('section', { class: 'podium' }, steps), list];
}

/** Classement final détaillé : tout le monde, avec ses bonnes réponses, ses erreurs et sa réponse la plus rapide. */
function finalBoard(s) {
  const n = s.board.length;
  const split = n > 10 ? Math.ceil(n / 2) : n;
  const table = (rows, from) => h('table', { style: { '--n': Math.max(8, split) } },
    h('thead', {}, h('tr', {}, ['', '', 'Bonnes réponses', 'Erreurs', 'Plus rapide', 'Points'].map((t) => h('th', {}, t)))),
    h('tbody', {}, rows.map((p, i) => h('tr', { class: p.rank < 4 ? `m${p.rank}` : '', style: { '--i': from + i } },
      h('td', {}, p.rank), h('td', { class: 'pname' }, h('span', {}, p.avatar), h('b', {}, p.name), s.teams[p.team] && h('i', {}, s.teams[p.team].icone)),
      h('td', {}, p.good), h('td', {}, p.bad), h('td', {}, p.best === null ? '' : `${p.best.toFixed(1).replace('.', ',')} s`), h('td', {}, nb(p.score))))));
  return [h('h1', { class: 'finaltitle' }, 'Classement final'), h('section', { class: `final ${n > 10 ? 'two' : ''}` }, table(s.board.slice(0, split), 0), n > split && table(s.board.slice(split), split))];
}

// ---------- Réactions envoyées par les téléphones ----------
function reaction({ emoji, avatar }) {
  const box = $('#snow');
  if (!started || box.querySelectorAll('.react').length > 28) return;
  const el = h('div', { class: `react ${state.phase === 'question' ? 'low' : ''}`, style: { left: `${4 + Math.random() * 90}%`, '--d': `${(Math.random() - 0.5) * 16}vw`, '--r': `${(Math.random() - 0.5) * 60}deg` } }, emoji, h('i', {}, avatar));
  box.append(el);
  play('pop');
  setTimeout(() => el.remove(), 2600);
}

// ---------- Boules de neige lancées depuis les téléphones ----------
function throwSnow({ avatar }) {
  const box = $('#snow');
  if (!started || box.children.length > 36) return;
  const lobby = state?.phase === 'lobby'; // jamais sur le QR code
  const x = lobby ? 56 + Math.random() * 38 : 8 + Math.random() * 84; const y = 10 + Math.random() * 62;
  const ball = h('div', { class: 'ball', style: { left: `${x}%`, top: `${y}%` } }, h('i'), h('span', {}, avatar));
  box.append(ball);
  const side = (Math.random() - 0.5) * 60;
  ball.animate([{ transform: `translate(${side}vw, ${110 - y}vh) scale(3.4)` }, { transform: `translate(${side * 0.4}vw, ${(110 - y) * 0.16 - 14}vh) scale(1.7)`, offset: 0.62 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3, .1, .6, 1)' }).onfinish = () => {
    ball.classList.add('hit');
    play('splat');
    setTimeout(() => ball.remove(), 2600);
  };
}
