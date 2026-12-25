// Grand écran : affichage, sons et animations. Aucune décision de jeu ici.
import { $, colorOf, connect, h, keepAwake, nb, points, rang, shape, timeLeft } from './common.js';
import { local, preload, syncMusic } from './music.js';
import { createFlakes } from './snow.js';
import { lobbyMusic, play, unlock } from './sounds.js';

const stage = $('#stage');
const crowd = $('#crowd');
const overlay = $('#overlay');
const flakes = createFlakes(70);
let state = null;
let shown = null;
let fx = null;
let started = false;
let joinInfo = null;
let lastSecond = null;
let timers = [];
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

connect({
  hello: (s) => s.emit('hello', { role: 'screen' }),
  onState(s) {
    const old = state;
    state = s;
    if (started) render(old);
  },
  onLink: (ok) => { $('#link').hidden = ok; },
});

fetch('/api/rejoindre').then((r) => r.json()).then((j) => { joinInfo = j; shown = null; if (started && state) render(state); });
// Évite la mise en veille de l'hébergement gratuit pendant une longue pause.
setInterval(() => fetch('/healthz').catch(() => {}), 4 * 60 * 1000);

$('#go').addEventListener('click', async () => {
  await unlock();
  document.documentElement.requestFullscreen?.().catch(() => {});
  keepAwake();
  started = true;
  $('#gate').remove();
  if (state) render(null);
});

// ---------- Guirlande : ses ampoules s'éteignent avec le temps ----------
const bulbs = [];
(function garland() {
  const across = 22; const down = 12;
  const add = (x, y) => { const b = h('i', { style: { left: `${x}%`, top: `${y}%` }, class: `b${bulbs.length % 4}` }); bulbs.push(b); $('#garland').append(b); };
  for (let i = 0; i < across; i++) add(((i + 0.5) / across) * 100, 0);
  for (let i = 0; i < down; i++) add(100, ((i + 0.5) / down) * 100);
  for (let i = across; i-- > 0;) add(((i + 0.5) / across) * 100, 100);
  for (let i = down; i-- > 0;) add(0, ((i + 0.5) / down) * 100);
}());

function drawClock() {
  const c = state?.clock;
  const timed = started && c && !c.auto && ['question', 'wager', 'ready'].includes(state.phase);
  const box = $('#clock');
  const left = timed ? timeLeft(c) : 0;
  const lit = timed && state.phase !== 'ready' ? Math.ceil((left / c.total) * bulbs.length) : bulbs.length;
  bulbs.forEach((b, i) => b.classList.toggle('off', i >= lit));
  const visible = !!timed && state.phase !== 'ready';
  box.hidden = !visible;
  if (visible) {
    const s = Math.ceil(left / 1000);
    if (s !== lastSecond) {
      box.textContent = s;
      box.classList.toggle('hurry', s <= 5);
      if (s <= 5 && s > 0 && c.running && lastSecond !== null) play('tick');
      lastSecond = s;
    }
  } else lastSecond = null;
  const count = $('.count');
  if (count && c) count.textContent = Math.max(1, Math.ceil((left / c.total) * 3));
  const photo = $('.photo.live img');
  if (photo && c) photo.style.filter = `blur(${(6.5 * (left / c.total) ** 1.25).toFixed(2)}vh)`;
  requestAnimationFrame(drawClock);
}
requestAnimationFrame(drawClock);

// ---------- Rendu ----------
function render(old) {
  const s = state;
  if (fx !== null && s.fx.n !== fx) play(s.fx.type);
  fx = s.fx.n;
  if (old && s.phase === 'lobby' && s.players.length > old.players.length) play('join');
  lobbyMusic(s.phase === 'lobby');
  preload(s.preload);
  music(s);

  const key = `${s.step}-${s.phase === 'lobby' ? `${s.mode}${s.teams.length}` : ''}`;
  if (key !== shown) {
    shown = key;
    timers.forEach(clearTimeout);
    timers = [];
    stage.className = `s-${s.phase}`;
    stage.replaceChildren(...[VIEWS[s.phase](s)].flat());
  }
  if (s.phase === 'lobby') lobbyPlayers(s);
  drawCrowd(s);
  drawOverlay(s);
}

function music(s) {
  const q = s.question;
  if (q?.type !== 'blindtest' || !['question', 'reveal'].includes(s.phase)) { syncMusic({}); return; }
  const live = s.phase === 'question';
  const at = live && s.clock ? ((s.clock.total - timeLeft(s.clock)) / 1000) * q.speed : 0;
  syncMusic({ token: q.media, playing: !s.paused && !s.buzz, speed: live ? q.speed : 1, natural: !live, at });
}

const chip = (p, cls = '') => h('li', { class: cls, style: { '--c': state.teams[p.team]?.couleur ?? 'var(--aiguille)' } }, h('span', {}, p.avatar), h('b', {}, p.name));

function lobbyPlayers(s) {
  const box = $('#players');
  $('#total').textContent = s.players.length ? `${s.players.length} ${s.players.length > 1 ? 'joueurs prêts' : 'joueur prêt'}` : 'En attente des premiers joueurs';
  const known = new Set([...box.querySelectorAll('li')].map((l) => l.dataset.pid));
  const make = (p) => { const l = chip(p, `${p.on ? '' : 'away'} ${known.has(p.pid) ? '' : 'new'}`); l.dataset.pid = p.pid; return l; };
  if (!s.teams.length) { box.className = s.players.length > 12 ? 'many' : ''; box.replaceChildren(h('ul', {}, s.players.map(make))); return; }
  box.className = 'byteam';
  const alone = s.players.filter((p) => p.team === null);
  box.replaceChildren(...s.teams.map((t, i) => h('section', { style: { '--c': t.couleur } }, h('h3', {}, `${t.icone} ${t.nom}`), h('ul', {}, s.players.filter((p) => p.team === i).map(make)))),
    alone.length ? h('section', {}, h('h3', {}, 'Sans équipe'), h('ul', {}, alone.map(make))) : '');
}

/** Bandeau du bas : qui a déjà répondu, qui est bloqué. */
function drawCrowd(s) {
  const on = s.phase === 'wager' || s.phase === 'question';
  crowd.hidden = !on;
  if (!on) return;
  const buzzer = s.question?.kind === 'buzzer';
  crowd.replaceChildren(h('ul', {}, s.players.filter((p) => p.on || p.done).map((p) => h('li', { class: `${p.done ? 'done' : ''} ${p.blocked ? 'blocked' : ''} ${buzzer ? 'free' : ''}` }, p.avatar))),
    buzzer ? '' : h('p', {}, `${s.players.filter((p) => p.done).length} sur ${s.players.length}`));
}

function drawOverlay(s) {
  const key = s.paused ? 'pause' : s.phase === 'question' && s.buzz ? `buzz-${s.buzz.pid}` : '';
  if (overlay.dataset.key === key) return;
  overlay.dataset.key = key;
  overlay.hidden = !key;
  if (!key) return;
  const t = s.buzz && s.teams[s.buzz.team];
  overlay.className = s.paused ? 'pause' : 'buzzed';
  overlay.replaceChildren(s.paused ? h('h1', {}, 'Pause')
    : h('div', { style: { '--c': t?.couleur ?? 'var(--velours)' } }, h('span', { class: 'face' }, s.buzz.avatar), h('h1', {}, s.buzz.name), h('p', {}, t ? `${t.icone} ${t.nom}, à vous !` : 'Quelle est ta réponse ?')));
}

const heading = (s) => h('p', { class: 'where' }, `${s.round.icone} ${s.round.nom}, question ${s.round.q} sur ${s.round.count}`, s.question?.mult > 1 && h('b', {}, 'Points doublés'));
const SPEED = { 1: 'Vitesse normale', 0.5: 'Au ralenti', 2: 'En accéléré' };
const answers = (q, r) => h('ol', { class: `opts n${q.options.length} ${r ? 'done' : ''}` }, q.options.map((o, i) => {
  const c = colorOf(q.type, i);
  return h('li', { class: `c${c} ${r && i === r.correct ? 'yes' : ''}` }, shape(c), h('span', {}, o), r && h('b', { title: 'Réponses' }, r.counts[i]));
}));

function photo(q, live) {
  const img = h('img', { alt: '' });
  local(q.media).then((u) => { img.src = u; });
  return h('div', { class: `photo ${live ? 'live' : ''}` }, img);
}

const record = (q) => h('div', { class: 'vinyl', style: { '--t': `${2.4 / q.speed}s` } }, h('i'));

const VIEWS = {
  lobby: () => [
    h('section', { class: 'invite' }, h('h1', {}, 'Le grand quiz de Noël'), qr(), h('p', {}, 'Scanne avec ton téléphone ou va sur'), h('strong', {}, joinInfo?.url.replace(/^https?:\/\//, '') ?? '…')),
    h('section', { class: 'guests' }, h('h2', { id: 'total' }), h('div', { id: 'players' })),
  ],

  intro: (s) => h('section', { class: 'intro' }, h('span', { class: 'icon' }, s.round.icone), h('div', {}, h('p', {}, `Manche ${s.round.n} sur ${s.round.total}`), h('h1', {}, s.round.nom), h('p', { class: 'rule' }, s.round.regle))),

  wager: (s) => [heading(s), h('section', { class: 'center' }, h('span', { class: 'icon' }, '🎁'), h('h1', {}, 'Faites vos mises !'), h('p', { class: 'sub' }, 'Choisissez sur votre téléphone la part de vos points à risquer.'))],

  ready: (s) => [heading(s), h('section', { class: 'center' }, h('h1', { class: 'ask' }, s.question.text),
    s.question.kind === 'buzzer' && [s.question.speed && h('p', { class: 'sub' }, SPEED[s.question.speed]), h('span', { class: 'count' }, '3')])],

  question(s) {
    const q = s.question;
    if (q.kind === 'choice') return [heading(s), h('h1', { class: 'ask top' }, q.text), answers(q)];
    if (q.kind === 'number') return [heading(s), h('section', { class: 'center' }, h('h1', { class: 'ask' }, q.text), h('p', { class: 'sub' }, `Réponds sur ton téléphone${['mètres', 'km'].includes(q.unit) ? `, en ${q.unit}` : ''}.`))];
    return [heading(s), h('section', { class: 'center' },
      q.type === 'celebrite' ? photo(q, true) : q.type === 'emojis' ? h('p', { class: 'emojis' }, q.emojis) : record(q),
      h('h2', {}, q.text), q.speed && h('p', { class: 'sub' }, SPEED[q.speed]))];
  },

  reveal(s) {
    const q = s.question; const r = s.reveal;
    if (r.winner) later(250, () => flakes.burst(90));
    const win = r.winner && h('p', { class: 'champion' }, h('span', {}, r.winner.avatar), h('b', {}, r.winner.name), q.kind === 'choice' ? 'a été le plus rapide' : q.kind === 'number' ? 'est au plus près' : 'a trouvé !', h('em', {}, points(r.winner.delta)));
    const none = !r.winner && h('p', { class: 'champion none' }, r.answered ? 'Personne n\'a trouvé cette fois' : r.timeout ? 'Temps écoulé !' : 'Pas de bonne réponse');
    const info = r.info && h('p', { class: 'info' }, r.info);
    if (q.kind === 'choice') return [heading(s), h('h1', { class: 'ask top' }, q.text), answers(q, r), h('div', { class: 'under' }, win || none, info)];
    if (q.kind === 'number') {
      return [heading(s), h('section', { class: 'center' }, h('h2', {}, q.text), h('h1', { class: 'answer' }, r.answer), info,
        r.closest.length ? h('ol', { class: 'closest' }, r.closest.map((c, i) => h('li', { style: { '--i': i } }, h('i', {}, rang(c.rank)), h('span', {}, c.avatar), h('b', {}, c.name), h('span', {}, q.annee ? c.value : nb2(c.value)), h('em', {}, points(c.delta))))) : none)];
    }
    return [heading(s), h('section', { class: `center ${q.media && q.type === 'celebrite' ? 'side' : ''}` },
      q.type === 'celebrite' ? h('figure', {}, photo(q), h('figcaption', {}, r.credit)) : q.type === 'emojis' ? h('p', { class: 'emojis small' }, q.emojis) : record({ speed: 1 }),
      h('div', {}, h('h1', { class: 'answer' }, r.answer), r.detail && h('p', { class: 'sub' }, r.detail), win || none, info))];
  },

  board: (s) => [h('h1', { class: 'title' }, s.teams.length ? 'Classement des équipes' : 'Classement'), ranking(s)],

  roundwin(s) {
    const w = s.winner;
    later(500, () => flakes.burst(260));
    return h('section', { class: 'spot', style: { '--c': w.color ?? 'var(--velours)' } }, h('div', { class: 'rays' }), h('p', {}, `Meilleur score de la manche « ${s.round.nom} »`), h('span', { class: 'face' }, w.avatar), h('h1', {}, w.name), h('em', {}, `${points(w.pts)} points`));
  },

  podium,
};

const nb2 = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

function qr() {
  const box = h('div', { class: 'qr' });
  if (joinInfo) {
    const svg = new DOMParser().parseFromString(joinInfo.qr, 'image/svg+xml').documentElement;
    svg.setAttribute('aria-label', 'QR code pour rejoindre');
    box.append(document.importNode(svg, true));
  }
  return box;
}

/** Classement animé : les lignes partent de l'ancien ordre puis glissent vers le nouveau. */
function ranking(s) {
  const team = s.teams.length > 0;
  const rows = (team
    ? s.teamBoard.map((t) => ({ ...t, name: s.teams[t.team].nom, avatar: s.teams[t.team].icone, color: s.teams[t.team].couleur, delta: t.score - t.prevScore, mates: s.board.filter((p) => p.team === t.team) }))
    : s.board.slice(0, 8).map((p) => ({ ...p, color: 'var(--aiguille)' })));
  const before = [...rows].sort((a, b) => (a.prevRank || 99) - (b.prevRank || 99) || a.rank - b.rank);
  const size = team ? 5 : 8;
  const els = rows.map((r, i) => {
    const score = h('b', { class: 'pts' }, nb(r.prevScore));
    const el = h('li', { class: r.rank === 1 ? 'first' : '', style: { '--y': before.indexOf(r), '--c': r.color } },
      h('i', {}, r.rank), h('span', {}, r.avatar), h('div', {}, h('strong', {}, r.name), r.mates && h('small', {}, r.mates.map((m) => `${m.avatar} ${m.name}`).join('   '))),
      r.delta ? h('em', { class: r.delta < 0 ? 'minus' : '' }, points(r.delta)) : h('em'), score);
    later(700, () => { el.style.setProperty('--y', i); countUp(score, r.prevScore, r.score); });
    return el;
  });
  return h('ol', { class: `ranks ${team ? 'teams' : ''}`, style: { '--n': size } }, els);
}

function countUp(el, from, to) {
  const t0 = performance.now();
  (function step(now) {
    const k = Math.min(1, Math.max(0, (now - t0) / 900));
    el.textContent = nb(from + (to - from) * (1 - (1 - k) ** 3));
    if (k < 1) requestAnimationFrame(step);
  }(t0));
}

/** Podium en cadeaux : troisième, deuxième, puis roulement de tambour et vainqueur. */
function podium(s) {
  const team = s.teams.length > 0;
  const all = team ? s.teamBoard.map((t) => ({ ...t, name: s.teams[t.team].nom, avatar: s.teams[t.team].icone })) : s.board;
  const steps = [1, 0, 2].map((i) => {
    const p = all[i];
    const el = h('div', { class: `gift g${i + 1}` }, p && [h('span', { class: 'face' }, p.avatar), h('h2', {}, p.name), h('p', {}, `${nb(p.score)} points`)], h('div', { class: 'box' }, h('b', {}, p ? p.rank : '')));
    if (!p) el.classList.add('empty');
    else {
      later({ 0: 6600, 1: 3300, 2: 1200 }[i], () => { el.classList.add('up'); play(i ? 'step' : 'final'); if (!i) { flakes.burst(320); for (let k = 1; k < 5; k++) later(k * 1400, () => flakes.burst(160)); } });
    }
    return el;
  });
  later(4600, () => play('drum'));
  const rest = team ? s.board.slice(0, 5) : s.board.slice(3);
  const list = rest.length ? h('div', { class: 'rest' }, team && h('h3', {}, 'Meilleurs joueurs'), h('ol', {}, rest.map((p) => h('li', {}, `${rang(p.rank)}  ${p.avatar} ${p.name}, ${nb(p.score)}`)))) : null;
  if (list) later(8200, () => list.classList.add('up'));
  return [h('h1', { class: 'title' }, 'Podium de Noël'), h('section', { class: 'podium' }, steps), list ?? ''];
}
