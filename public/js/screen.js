// Grand écran : affichage, sons et animations. Aucune décision de jeu ici.
import { $, ESSAI, colorOf, connect, h, keepAwake, nb, points, rang, shape, timeLeft } from './common.js';
import { crystal } from './crystal.js';
import { focusLayers, softPhoto } from './defocus.js';
import { fadeOut, glideTo, instant, local, preload, spectrum, syncMusic } from './music.js';
import { played, speedAt } from './progression.js';
import { beat, bed, play, setBedRate, unlock } from './sounds.js';
import { createConfetti, createWorld } from './world.js';

const stage = $('#stage');
const crowd = $('#crowd');
const overlay = $('#overlay');
const world = createWorld(() => Math.max(spectrum().energy, beat()));
const confetti = createConfetti();
let state = null; let shown = null; let fx = null; let started = false; let joinInfo = null; let lastSecond = null;
let lastPart = 0; // flou et zoom au moment où la question s'arrête
let timers = []; let swapTimer = null; let clip = null;
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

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
// Évite la mise en veille de l'hébergement gratuit pendant une longue pause.
setInterval(() => fetch('/healthz').catch(() => {}), 4 * 60 * 1000);

$('#go').addEventListener('click', async () => {
  await unlock();
  if (!ESSAI) document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake();
  started = true;
  world.pulse(1);
  $('#gate').classList.add('open');
  setTimeout(() => $('#gate').remove(), 900);
  if (state) render(null);
});

// ---------- Boucle d'animation liée au chrono ----------
const [edgeGlow, edgeLine] = document.querySelectorAll('#edge rect');
function tick() {
  const c = state?.clock;
  const live = started && c && !c.auto && ['question', 'wager'].includes(state.phase);
  const box = $('#clock');
  const left = c ? timeLeft(c) : 0;
  const part = c ? left / c.total : 0;
  $('#edge').hidden = !live;
  box.hidden = !live;
  if (live) {
    for (const r of [edgeGlow, edgeLine]) r.style.strokeDasharray = `${part} 1`;
    const s = Math.ceil(left / 1000);
    const hurry = s <= 5;
    $('#edge').classList.toggle('hurry', hurry);
    if (s !== lastSecond) {
      box.replaceChildren(h('span', {}, s));
      box.classList.toggle('hurry', hurry);
      if (hurry && s > 0 && c.running && lastSecond !== null) { play('tick'); world.pulse(0.35); }
      lastSecond = s;
    }
  } else lastSecond = null;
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
    if (state.question.kind === 'sing' && started) singing();
    const zoom = $('.lens.live img');
    if (zoom) zoom.style.transform = `scale(${(11 ** part).toFixed(3)})`;
  }
  if (started) {
    setBedRate(live ? 1 + 0.35 * (1 - part) ** 2 : 1);
    countdown();
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/** 3, 2, 1 avant la course. */
function countdown() {
  const on = state?.phase === 'ready' && state.question.kind === 'tap' && state.clock;
  const n = on ? Math.ceil(timeLeft(state.clock) / 1000) : 0;
  const box = $('.count');
  if (!box || n > 3 || n < 1 || box.textContent === String(n)) return;
  box.replaceChildren(h('b', {}, n));
  play('count');
  world.pulse(0.9);
}

/** Secondes écoulées dans la question en cours. */
const elapsed = (s) => (s.clock ? ((s.clock.total - timeLeft(s.clock)) / s.clock.total) * s.question.length : 0);
let singStage = '';
/** La musique se coupe net, puis la salle vote : tout se joue à la seconde près. */
function singing() {
  const t = elapsed(state);
  const q = state.question;
  const now = t < q.cut ? 'all' : t < q.voteAt ? 'solo' : 'vote';
  if (now === singStage) return;
  const first = singStage === '';
  singStage = now;
  stage.dataset.sing = now;
  const text = $('#singtext');
  if (text) text.replaceChildren(kin({ all: 'Tout le monde chante !', solo: `Continue, ${state.actor?.name ?? 'à toi'} !`, vote: 'Notez la performance !' }[now], '', 'h2'));
  if (now === 'solo' && !first) { play('cut'); world.pulse(1.4); }
  music(state);
}

// ---------- Rendu ----------
function render(old) {
  const s = state;
  if (fx !== null && s.fx.n !== fx) effect(s.fx.type);
  fx = s.fx.n;
  if (old && s.phase === 'lobby' && s.players.length > old.players.length) play('join');
  bed(ambience(s));
  preload(s.preload);
  if (s.soon) prepare(s.soon);

  const theme = s.phase === 'podium' ? 'finale' : ['wager', 'ready', 'question', 'reveal'].includes(s.phase) ? (s.question?.gold ? 'gold' : s.round.type) : '';
  document.body.dataset.theme = theme;
  world.dim = { lobby: 0.15, intro: 0, roundwin: 0.2, podium: 0.1, board: 0.6 }[s.phase] ?? 0.55;

  const key = `${s.step}-${s.actor?.pid ?? ''}-${s.phase === 'lobby' ? `${s.mode}${s.teams.length}` : ''}`;
  if (key !== shown) {
    const first = shown === null;
    shown = key;
    clearTimeout(swapTimer);
    const card = !first && stinger(s, old);
    if (card) { runSting(card); swapTimer = setTimeout(() => swap(s), 560); } else swap(s);
  }
  music(s);
  if (s.phase === 'lobby' && $('#players')) lobbyPlayers(s);
  drawCrowd(s);
  drawOverlay(s);
}

function effect(type) {
  play(type);
  if (type === 'buzz') world.pulse(1.1);
  if (type === 'good' || type === 'timeup') world.pulse(0.8);
}

/** L'ambiance sonore de chaque moment ; silence quand une vraie musique joue. */
const SONGS = new Set(['blindtest', 'quizson', 'karaoke']);
let podiumParty = false;
function ambience(s) {
  if (s.phase !== 'podium') podiumParty = false;
  if (s.paused) return null;
  if (s.buzz) return 'tense';
  const q = s.question;
  if (q && SONGS.has(s.round.type) && s.phase !== 'wager') return s.phase === 'ready' ? 'party' : null;
  switch (s.phase) {
    case 'lobby': return 'lobby';
    case 'wager': return 'tense';
    case 'ready': return q.kind === 'tap' ? 'tense' : 'think';
    case 'question': return q.kind === 'tap' ? 'race' : q.poll || q.type === 'mime' ? 'funny' : 'think';
    case 'podium': return podiumParty ? 'party' : null;
    default: return 'party';
  }
}

function swap(s) {
  singStage = '';
  delete stage.dataset.sing;
  timers.forEach(clearTimeout);
  timers = [];
  const ask = stage.querySelector('.ask');
  const from = ask && { text: ask.textContent, box: ask.getBoundingClientRect() };
  if (clip) { const c = clip; clip = null; fadeOut(c.el); setTimeout(() => { c.el.removeAttribute('src'); c.el.load(); }, 1500); }
  stage.className = `s-${s.phase}`;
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
  if (s.phase === 'wager' || (s.phase === 'ready' && old?.phase !== 'wager')) {
    const q = s.question;
    if (q?.gold) return { icon: '⭐', title: 'Question en or', sub: `${s.round.theme}, points doublés`, sound: 'gold' };
    const sub = q?.speed ? SPEED[q.speed] : `Question ${s.round.q} sur ${s.round.count}`;
    return { icon: s.round.themeIcon, title: s.round.theme, sub, sound: 'sting' };
  }
  if (s.phase === 'podium') return { icon: '🏆', title: 'Et le gagnant est', sub: '', sound: 'sting' };
  if (s.phase === 'intro' && old?.phase !== 'lobby') return { icon: '❄️', title: `Manche ${s.round.n}`, sub: '', sound: 'sting' };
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
  if (!SONGS.has(q?.type) || !['question', 'reveal'].includes(s.phase)) { syncMusic({}); return; }
  if (q.type === 'karaoke') {
    // À la révélation, la chanson reprend là où elle s'était arrêtée : on entend la vraie suite.
    const t = s.phase === 'question' ? elapsed(s) : q.cut;
    syncMusic({ token: q.media, playing: !s.paused && (s.phase === 'reveal' || t < q.cut), natural: true, at: Math.min(t, q.cut) });
    return;
  }
  const live = s.phase === 'question';
  const part = live && s.clock ? timeLeft(s.clock) / s.clock.total : 0;
  const at = live && s.clock ? (s.clock.total / 1000) * played(q.speed, part) : 0;
  if (clip?.on) { if (s.paused) clip.el.pause(); else clip.el.play().catch(() => {}); }
  syncMusic({ token: q.media, playing: !s.paused && !s.buzz && !clip?.on, speed: live ? speedAt(q.speed, part) : 1, natural: !live, at });
}

/** Commence à charger le clip pendant que l'on cherche. */
let spare = null;
function prepare({ clip: token, cover }) {
  if (cover) preload([cover]);
  if (!token || spare?.token === token || clip?.token === token) return;
  spare = { token, el: h('video', { playsInline: true, loop: true, preload: 'auto', src: `/media/${token}` }) };
}

/** Le clip s'ouvre en iris ; tant qu'il n'est pas prêt, la pochette tient l'écran et le son continue. */
function clipView(r) {
  const art = r.cover ? instant(r.cover) : null;
  const box = h('div', { class: 'clip' }, art && h('img', { class: 'wash', src: art, alt: '' }), h('div', { class: 'sleeve' }, crystal(), art && h('img', { src: art, alt: '' })));
  if (r.clip) {
    prepare({ clip: r.clip });
    const { el } = spare;
    spare = null;
    const me = { el, token: r.clip, on: false };
    clip = me;
    // Muet le temps de montrer la pochette : beaucoup de clips commencent par un fondu au noir.
    el.muted = true;
    const open = () => {
      if (clip !== me || me.on) return;
      if (state?.paused) { setTimeout(open, 300); return; }
      me.on = true;
      el.muted = false;
      box.classList.add('playing');
      play('iris');
      world.pulse(1);
      if (state) music(state);
    };
    el.addEventListener('playing', () => setTimeout(open, 1500), { once: true });
    box.append(el);
    el.play().catch(() => {});
  }
  return box;
}

// ---------- Petits composants ----------
const SPEED = { 1: 'Vitesse normale', 0.5: 'De plus en plus vite', 2: 'De moins en moins vite' };
const pace = (q) => h('p', { class: 'speed' }, SPEED[q.speed], q.speed !== 1 && h('b', { class: 'rate' }));

/** Titre cinétique : chaque mot surgit et s'élargit. */
function kin(text, cls = '', tag = 'h1') {
  const size = text.length > 75 ? 'long' : text.length > 42 ? 'mid' : '';
  const el = h(tag, { class: `kin ${size} ${cls}` });
  // Un point d'interrogation ne doit jamais se retrouver seul à la ligne.
  text.replace(/ ([?!:»])/g, '\u00a0$1').split(' ').forEach((w, i) => el.append(i ? ' ' : '', h('span', { style: { '--i': i } }, h('b', {}, w))));
  return el;
}

/** Un nom tient toujours sur une ligne, quelle que soit sa longueur. */
const bigName = (name) => { const el = kin(name, 'name'); el.style.setProperty('--len', Math.max(5, name.length)); return el; };

const heading = (s) => h('p', { class: 'where' }, h('span', {}, `${s.round.themeIcon} ${s.round.theme}`), h('i', {}, `${s.round.q} / ${s.round.count}`), s.question?.mult > 1 && h('b', {}, 'Points doublés'));

const answers = (q, r) => h('ol', { class: `opts n${q.options.length} ${r ? 'done' : ''} ${q.poll ? 'words' : ''}` }, q.options.map((o, i) => {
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

// ---------- Vues ----------
const VIEWS = {
  lobby: () => [
    h('section', { class: 'invite' }, h('div', { class: 'qr' }, qr()), h('p', {}, 'Scanne, ou va sur'), h('strong', {}, joinInfo?.url.replace(/^https?:\/\//, '') ?? '…')),
    h('section', { class: 'guests' }, kin('Le grand quiz de Noël', 'brand'), h('h2', { id: 'total' }), h('div', { id: 'players' })),
  ],

  intro(s) {
    world.pulse(1);
    return h('section', { class: 'intro' }, h('span', { class: 'giant' }, s.round.n), h('div', {}, h('p', {}, `Manche ${s.round.n} sur ${s.round.total}, ${s.round.count} question${s.round.count > 1 ? 's' : ''}`), kin(s.round.nom), h('p', { class: 'rule' }, s.round.regle),
      s.round.mixed && h('ul', { class: 'menu' }, s.round.themes.map((t, i) => h('li', { 'data-theme': t.type, style: { '--i': i } }, `${t.icone} ${t.nom}`)))));
  },

  wager: (s) => [heading(s), h('section', { class: 'center' }, h('span', { class: 'icon' }, '🎁'), kin('Faites vos mises !'), h('p', { class: 'sub' }, 'Choisissez sur votre téléphone la part de vos points à risquer.'))],

  ready(s) {
    const q = s.question;
    if (s.actor) return [heading(s), h('section', { class: 'center' }, roulette(s), h('p', { class: 'sub' }, q.type === 'mime' ? 'Regarde ton téléphone : un mot secret t\'attend. Viens devant tout le monde !' : `Prends le micro ! ${q.song.titre}, ${q.song.artiste}`))];
    if (q.type === 'celebrite') focusLayers(q.media);
    if (q.kind === 'tap') return [heading(s), h('section', { class: 'center' }, h('span', { class: 'icon' }, q.sled), kin(q.text, 'ask'), h('p', { class: 'sub' }, 'Tape sur ton téléphone le plus vite possible !')), h('div', { class: 'count' })];
    return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask'), q.kind === 'buzzer' && h('p', { class: 'sub' }, q.speed ? `${SPEED[q.speed]}. Pouce sur le buzzer !` : 'Pouce sur le buzzer !'))];
  },

  question(s) {
    const q = s.question;
    if (q.kind === 'sing') return [heading(s), singer(s), h('div', { id: 'singtext' })];
    if (q.kind === 'tap') { play('go'); return [heading(s), kin(q.text, 'ask small', 'h2'), track(s)]; }
    if (q.people) return [heading(s), kin(q.text, 'ask top'), h('ul', { class: 'faces' }, q.people.map((p, i) => h('li', { style: { '--h': hue(p.pid), '--i': i } }, h('span', {}, p.avatar), h('b', {}, p.name))))];
    const beside = { mime: () => h('div', { class: 'mimer' }, h('span', {}, s.actor?.avatar ?? '🤹'), h('b', {}, s.actor?.name ?? '')), quizson: () => crystal(), emojis: () => emojis(q.emojis), celebrite: () => photo(q, true) }[q.type];
    if (beside) return [heading(s), h('section', { class: `duo d-${q.type}` }, h('div', { class: 'show' }, beside()), h('div', { class: 'pick' }, kin(q.type === 'mime' ? 'Que mime-t-on ?' : q.text, 'ask small', 'h2'), q.speed && q.speed !== 1 && pace(q), answers(q)))];
    if (q.kind === 'choice') return [heading(s), kin(q.text, 'ask top'), answers(q)];
    if (q.kind === 'number') return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask'), h('p', { class: 'sub' }, `Réponds sur ton téléphone${['mètres', 'km'].includes(q.unit) ? `, en ${q.unit}` : ''}.`))];
    const visual = { zoom: () => lens(q, true), blindtest: () => crystal() }[q.type]();
    return [heading(s), h('section', { class: `center v-${q.type}` }, visual, q.type !== 'blindtest' && kin(q.text, 'ask small', 'h2'), q.speed && pace(q))];
  },

  reveal(s) {
    const q = s.question; const r = s.reveal;
    if (r.winner) later(350, () => confetti.burst(110));
    const verb = q.type === 'mime' ? 'a deviné en premier' : q.kind === 'choice' ? 'a été le plus rapide' : q.kind === 'number' ? 'est au plus près' : 'a trouvé';
    const win = r.winner ? h('p', { class: 'champion' }, h('span', { style: { '--h': hue(r.winner.pid) } }, r.winner.avatar), h('b', {}, r.winner.name), ` ${verb}`, h('em', {}, points(r.winner.delta)), r.winner.streak && h('strong', { class: 'streak' }, `🔥 ${r.winner.streak} d'affilée`))
      : h('p', { class: 'champion none' }, r.timeout && !r.answered ? 'Temps écoulé, personne n\'a trouvé' : 'Personne n\'a trouvé cette fois');
    const info = r.info && h('p', { class: 'info' }, r.info);
    if (q.kind === 'sing') return singResult(s);
    if (q.kind === 'tap') {
      if (r.winner) later(500, () => confetti.burst(200));
      return [heading(s), kin(r.winner ? `${r.winner.name} l'emporte !` : 'Personne n\'a couru !', 'ask small', 'h2'), track(s, r)];
    }
    if (q.people) return elected(s);
    if (q.poll) return [heading(s), kin(q.text, 'ask top'), polls(q, r)];
    if (q.type === 'blindtest' || q.type === 'quizson') {
      return [clipView(r), h('section', { class: 'credits' }, kin(r.answer, 'answer'), h('p', { class: 'artist' }, r.detail), win)];
    }
    if (q.type === 'emojis') return [heading(s), h('section', { class: 'center' }, emojis(q.emojis, 'less'), kin(r.answer, 'answer'), win)];
    if (q.kind === 'choice' && q.type !== 'celebrite') {
      later(120, () => play('drop'));
      const list = answers(q, r);
      later(620, () => takeOver(list));
      const found = r.answered ? h('p', { class: 'found' }, `${r.good} sur ${r.answered} ${r.good > 1 ? 'ont' : 'a'} la bonne réponse`) : null;
      return [heading(s), kin(q.text, 'ask top'), list, h('div', { class: 'under' }, win, info ?? found)];
    }
    if (q.kind === 'number') {
      return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), roll(q, r), info,
        r.closest.length ? h('ol', { class: 'closest' }, r.closest.map((c, i) => h('li', { style: { '--i': i } }, h('i', {}, rang(c.rank)), h('span', {}, c.avatar), h('b', {}, c.name), h('span', {}, q.annee ? c.value : exact(c.value)), h('em', {}, points(c.delta))))) : win)];
    }
    return [heading(s), h('section', { class: 'side' }, h('figure', {}, q.type === 'zoom' ? lens(q) : photo(q), h('figcaption', {}, r.credit)), h('div', {}, kin(r.answer, 'answer'), win))];
  },

  board: (s) => [kin(s.teams.length ? 'Les équipes' : 'Le classement', 'title'), ranking(s)],

  roundwin(s) {
    const w = s.winner;
    world.pulse(1.1);
    later(450, () => confetti.burst(280));
    const line = () => h('p', {}, `${w.name}  `.repeat(12));
    return [h('div', { class: 'wall', 'aria-hidden': 'true' }, line(), line(), line(), line(), line()), h('section', { class: 'spot' }, h('p', {}, `Meilleur score de la manche ${s.round.n}`), h('span', { class: 'face' }, w.avatar), bigName(w.name), h('em', {}, `${points(w.pts)} points`))];
  },

  podium,
};

/** Les visages défilent, ralentissent, et s'arrêtent sur celui qui monte sur scène. */
function roulette(s) {
  const face = h('span', { class: 'face' }, '❔');
  const name = h('div', { class: 'called' });
  const box = h('div', { class: 'roulette' }, face, name);
  const pool = s.players.filter((p) => p.on);
  let t = 1100;
  for (let i = 0; i < 17; i++) {
    later(t, () => { face.textContent = pool[(i * 7 + 3) % pool.length]?.avatar ?? '❔'; play('roll'); });
    t += 45 + i * i * 1.1;
  }
  later(t + 120, () => {
    face.textContent = s.actor.avatar;
    box.classList.add('found');
    name.replaceChildren(bigName(s.actor.name));
    play('star');
    world.pulse(1.2);
    confetti.burst(90);
  });
  return box;
}

function singer(s) {
  const q = s.question;
  return h('section', { class: 'center singer' }, crystal(), h('div', { class: 'spotface' }, s.actor?.avatar ?? '🎤'),
    h('div', { class: 'song' }, h('h2', {}, q.song.titre), h('p', {}, q.song.artiste)));
}

const NOTES = ['🥶', '😬', '🙂', '😍', '🔥'];
function singResult(s) {
  const r = s.reveal;
  later(700, () => { if (r.average >= 3.5) confetti.burst(260); });
  const best = Math.max(1, ...r.votes);
  const said = !s.actor ? '' : r.average >= 4.5 ? 'Une star est née !' : r.average >= 3.5 ? 'La salle est debout !' : r.average >= 2.5 ? 'Joli courage !' : r.average > 0 ? 'Les vitres ont tenu bon !' : 'Le jury dormait…';
  return [heading(s), h('section', { class: 'side sung' }, h('div', { class: 'spotface' }, s.actor?.avatar ?? '🎤'),
    h('div', {}, h('p', { class: 'sub' }, s.actor?.name), kin(said, 'ask small', 'h2'),
      h('p', { class: 'stars', style: { '--p': `${r.average * 20}%` }, 'aria-label': `${r.average.toFixed(1)} sur 5` }, h('span', {}, '★★★★★'), h('span', {}, '★★★★★')),
      h('ul', { class: 'notes' }, r.votes.map((n, i) => h('li', { style: { '--v': n / best, '--i': i } }, h('i'), h('span', {}, NOTES[i]), h('b', {}, n)))))),
  h('p', { class: 'under sub' }, `Voici la vraie suite : ${r.answer}, ${r.detail}`)];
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

function polls(q, r) {
  const total = Math.max(1, r.answered);
  later(900, () => play('star'));
  return h('ul', { class: 'polls' }, q.options.map((o, i) => h('li', { class: `c${i} ${r.top.includes(i) ? 'top' : ''}`, style: { '--v': r.counts[i] / total, '--i': i } },
    h('i'), h('span', {}, o), h('small', {}, r.voters[i].slice(0, 12).join(' ')), h('b', {}, r.counts[i]))));
}

function elected(s) {
  const q = s.question; const r = s.reveal;
  const order = q.people.map((p, i) => ({ ...p, n: r.counts[i], top: r.top.includes(i) })).sort((a, b) => b.n - a.n);
  const stars = order.filter((p) => p.top).slice(0, 3);
  if (!stars.length) return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), h('p', { class: 'sub' }, r.answer))];
  play('drum');
  const box = h('div', { class: 'elected' }, stars.map((p) => h('div', { style: { '--h': hue(p.pid) } }, h('i', {}, '👑'), h('span', {}, p.avatar), h('h1', {}, p.name), h('p', {}, `${p.n} voix`))));
  later(1700, () => { box.classList.add('up'); play('star'); world.pulse(1.3); confetti.burst(240); });
  const rest = order.filter((p) => !p.top && p.n).slice(0, 5);
  return [heading(s), h('section', { class: 'center' }, kin(q.text, 'ask small', 'h2'), box, rest.length ? h('p', { class: 'runners' }, rest.map((p) => h('span', {}, `${p.avatar} ${p.name} `, h('b', {}, p.n)))) : null)];
}

const exact = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Découpe par symbole affiché : « 👨‍🍳 » reste entier. */
function emojis(text, cls = '') {
  const parts = [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
  return h('p', { class: `emojis ${cls}` }, parts.map((e, i) => h('span', { style: { '--i': i } }, e)));
}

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

/** Bandeau du bas : qui a déjà répondu, qui est bloqué. */
function drawCrowd(s) {
  const on = s.phase === 'wager' || (s.phase === 'question' && s.question.kind !== 'tap');
  crowd.hidden = !on;
  if (!on) { crowd.replaceChildren(); return; }
  const buzzer = s.question?.kind === 'buzzer';
  const list = s.players.filter((p) => p.on || p.done);
  let ul = $('ul', crowd);
  if (!ul || ul.children.length !== list.length) { ul = h('ul', {}, list.map((p) => h('li', { style: { '--h': hue(p.pid) } }, p.avatar))); crowd.replaceChildren(ul, h('p')); }
  list.forEach((p, i) => { ul.children[i].className = `${p.done ? 'done' : ''} ${p.blocked ? 'blocked' : ''} ${buzzer ? 'free' : ''}`; });
  $('p', crowd).textContent = buzzer ? '' : `${s.players.filter((p) => p.done).length} / ${list.length - (s.actor ? 1 : 0)}`;
}

function drawOverlay(s) {
  const key = s.paused ? 'pause' : s.phase === 'question' && s.buzz ? `buzz-${s.buzz.pid}` : '';
  if (overlay.dataset.key === key) return;
  overlay.dataset.key = key;
  overlay.hidden = !key;
  if (!key) return;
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
    : s.board.slice(0, 8).map((p) => ({ ...p, color: `hsl(${hue(p.pid)} 85% 52%)` }));
  const before = [...rows].sort((a, b) => (a.prevRank || 99) - (b.prevRank || 99) || a.rank - b.rank);
  const max = Math.max(1, ...rows.map((r) => r.score));
  const maxPrev = Math.max(1, ...rows.map((r) => r.prevScore));
  const len = (v, m) => `${42 + 58 * (Math.max(0, v) / m)}%`;
  return h('ol', { class: `race ${team ? 'teams' : ''}`, style: { '--n': team ? 5 : 8 } }, rows.map((r, i) => {
    const score = h('b', {}, nb(r.prevScore));
    const el = h('li', { class: r.rank === 1 ? 'first' : '', style: { '--y': before.indexOf(r), '--w': len(r.prevScore, maxPrev), '--c': r.color, '--i': i } },
      h('i', {}, r.rank), h('div', { class: 'track' }, h('div', { class: 'run' }, h('strong', {}, r.name, r.mates && h('small', {}, r.mates.map((m) => m.avatar).join(' '))), h('span', {}, r.avatar))), h('p', {}, score, r.delta ? h('em', { class: r.delta < 0 ? 'minus' : '' }, points(r.delta)) : ''));
    later(1000, () => { el.style.setProperty('--y', i); el.style.setProperty('--w', len(r.score, max)); countUp(score, r.prevScore, r.score); });
    return el;
  }));
}

function countUp(el, from, to) {
  const t0 = performance.now();
  (function step(now) {
    const k = Math.min(1, Math.max(0, (now - t0) / 1100));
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
        world.pulse(i ? 0.6 : 1.3);
        if (!i) { podiumParty = true; later(3200, () => bed('party')); stage.classList.add('won'); confetti.burst(340); for (let k = 1; k < 6; k++) later(k * 1300, () => { confetti.burst(170); world.pulse(0.7); }); }
      });
    }
    return el;
  });
  later(4900, () => play('drum'));
  const rest = team ? s.board.slice(0, 6) : s.board.slice(3);
  const list = rest.length ? h('ol', { class: 'rest' }, rest.map((p) => h('li', {}, h('i', {}, rang(p.rank)), ` ${p.avatar} ${p.name} `, h('b', {}, nb(p.score))))) : null;
  if (list) later(9000, () => list.classList.add('up'));
  return [h('section', { class: 'podium' }, steps), list];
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
  const x = lobby ? 46 + Math.random() * 46 : 8 + Math.random() * 84; const y = 10 + Math.random() * 62;
  const ball = h('div', { class: 'ball', style: { left: `${x}%`, top: `${y}%` } }, h('i'), h('span', {}, avatar));
  box.append(ball);
  const side = (Math.random() - 0.5) * 60;
  ball.animate([{ transform: `translate(${side}vw, ${110 - y}vh) scale(3.4)` }, { transform: `translate(${side * 0.4}vw, ${(110 - y) * 0.16 - 14}vh) scale(1.7)`, offset: 0.62 }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3, .1, .6, 1)' }).onfinish = () => {
    ball.classList.add('hit');
    play('splat');
    setTimeout(() => ball.remove(), 2600);
  };
}
