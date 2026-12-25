// Télécommande de l'animateur.
import { $, connect, h, keepAwake, nb, points, rang, timeLeft } from './common.js';
import { mixer } from './volumes.js';
import { initMedia, openMedia, refreshMedia } from './admin-media.js';

let code = localStorage.getItem('quiz-admin') ?? '';
let state = null;
const keys = {};
const BACKUP = 'quiz-sauvegarde';

const socket = connect({
  hello() { if (code) login(); else showLogin(); },
  onState(s) { if (s.settings) { state = s; render(); } },
  onLink(ok) { $('#link').hidden = ok; },
});

function login() {
  socket.emit('admin:login', { code }, (r) => {
    if (!r.ok) { showLogin(r.error); return; }
    localStorage.setItem('quiz-admin', code);
    $('#login').hidden = true;
    $('#app').hidden = false;
    mix.recall();
    keepAwake();
  });
}
function showLogin(error = '') {
  $('#login').hidden = false;
  $('#app').hidden = true;
  $('#login .error').textContent = error;
}
$('#login').addEventListener('submit', (e) => { e.preventDefault(); code = $('#code').value.trim(); login(); });

export function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}
const act = (event, data = {}) => socket.emit(`admin:${event}`, data, (r) => { if (r?.error) toast(r.error); });
const actStep = (event, data = {}) => act(event, { ...data, step: state.step });

const mix = mixer($('#mix'), (d) => act('volumes', d));

for (const b of document.querySelectorAll('nav button')) {
  b.addEventListener('click', () => {
    for (const x of document.querySelectorAll('nav button')) x.classList.toggle('on', x === b);
    for (const id of ['game', 'players', 'media']) $(`#${id}`).hidden = id !== b.dataset.tab;
    for (const id of ['tempo', 'mix']) $(`#${id}`).hidden = b.dataset.tab !== 'game';
    if (b.dataset.tab === 'media') openMedia();
  });
}
initMedia({ getCode: () => code, toast });

// ---------- Rendu : chaque bloc n'est refait que si ses données changent ----------
function block(name, data, make) {
  const key = JSON.stringify(data);
  if (keys[name] === key) return;
  keys[name] = key;
  $(`#${name}`).replaceChildren(...[make()].flat(2).filter(Boolean));
}

const PHASE = { lobby: 'Accueil', intro: 'Présentation de la manche', explain: 'Règles des épreuves', wager: 'Mises en cours', ready: 'Lecture de la question', question: 'Question en cours', reveal: 'Réponse affichée', board: 'Classement affiché', roundwin: 'Gagnant de la manche', podium: 'Podium' };

function render() {
  const s = state;
  const { clock, ...still } = s;
  saveBackup(s);
  $('nav [data-tab=players]').textContent = `Joueurs (${s.players.length})`;
  $('nav [data-tab=media]').textContent = s.media.failed ? `Vérifier les médias (${s.media.failed} à revoir)` : 'Vérifier les médias';
  block('game', s.phase === 'lobby' ? [s.settings, s.media, s.screens, s.players.length, s.bootId] : [still.phase, s.question, s.round, s.buzz, s.players.map((p) => [p.name, p.answered, p.answer, p.wager, p.delta]), s.screens], () => (s.phase === 'lobby' ? lobby(s) : live(s)));
  block('tempo', [s.settings.rythme, s.settings.auto], () => tempo(s));
  mix.show(s.settings.sons);
  block('players', [s.players, s.settings, s.teamBoard], () => players(s));
  block('controls', [s.step, s.phase, s.paused, s.buzz, s.settings.auto, s.players.length > 0], () => controls(s));
  refreshMedia(s.media);
}

setInterval(() => {
  if (!state) return;
  const c = state.clock;
  $('#status').textContent = `${PHASE[state.phase]}${state.paused ? ', en pause' : ''}${c ? `, ${Math.ceil(timeLeft(c) / 1000)} s` : ''}`;
}, 200);

// ---------- Commandes ----------
function controls(s) {
  const pick = (label, fn, cls = '', disabled = false) => h('button', { type: 'button', class: cls, onclick: fn, disabled }, label);
  if (s.phase === 'lobby') return pick('Lancer la partie', () => actStep('start'), 'gold', !s.players.length);
  if (s.phase === 'podium') return pick('Nouvelle partie', askNewGame, 'gold');
  const last = s.round.index === s.round.all;
  const LABEL = {
    intro: 'Commencer la manche', explain: 'Règle suivante', wager: 'Fermer les mises', ready: 'Afficher la question maintenant', question: 'Révéler la réponse',
    reveal: last ? 'Voir le podium' : 'Voir le classement', board: s.round.q === s.round.count ? 'Terminer la manche' : 'Question suivante', roundwin: 'Manche suivante',
  };
  const { buzz } = s;
  return [
    buzz && s.phase === 'question'
      ? h('div', { class: 'judge' }, h('p', {}, `${buzz.avatar} ${buzz.name} a buzzé`), pick('Valider', () => actStep('judge', { ok: true, pid: buzz.pid }), 'yes'), pick('Refuser', () => actStep('judge', { ok: false, pid: buzz.pid }), 'no'))
      : pick(LABEL[s.phase], () => actStep('next'), 'gold'),
    h('div', { class: 'row' },
      pick(s.paused ? 'Reprendre' : 'Pause', () => act('pause', { on: !s.paused })),
      ['intro', 'explain', 'wager', 'ready', 'question'].includes(s.phase) && pick(s.phase === 'intro' ? 'Passer la manche' : s.phase === 'explain' ? 'Passer toutes les règles' : 'Passer la question', () => actStep('skip')),
      pick('Arrêter', askNewGame)),
  ];
}

const autoBox = (s) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.settings.auto, onchange: (e) => act('auto', { on: e.target.checked }) }), h('span', {}, 'Enchaîner automatiquement après la réponse, le classement et les présentations'));
const tempo = (s) => h('fieldset', {}, h('legend', {}, 'Rythme'),
  h('div', { class: 'row' }, [['tranquille', 'Tranquille'], ['normal', 'Normal'], ['rapide', 'Rapide']].map(([v, label]) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'rythme', checked: s.settings.rythme === v, onchange: () => act('pace', { rythme: v }) }), h('span', {}, label)))),
  h('p', { class: 'info' }, 'Règle le temps laissé pour lire les règles, les questions, les réponses et le classement. Valable dès l\'étape suivante, même en cours de partie.'), autoBox(s));
const noScreen = (s) => (s.screens ? null : h('p', { class: 'warn' }, 'Le grand écran n\'est pas connecté. Ouvrez /ecran sur le PC du vidéoprojecteur et cliquez sur « Démarrer ».'));

const nbx = (n) => String(n).replace('.', ',');
function live(s) {
  const q = s.question;
  if (!q) return h('p', {}, 'La partie est terminée. Le podium est affiché sur le grand écran.');
  if (s.phase === 'explain') return [noScreen(s), h('p', { class: 'where' }, `Règles des épreuves, ${s.round.rule} sur ${s.round.rules}`), h('h2', {}, `${s.round.themeIcon} ${s.round.theme}`)];
  return [
    noScreen(s),
    h('p', { class: 'where' }, `${s.round.themeIcon} ${s.round.theme}, manche ${s.round.n} sur ${s.round.total}, question ${s.round.q} sur ${s.round.count}`, q.gold && h('b', {}, ' Question en or, points doublés')),
    h('h2', {}, q.text),
    q.answer && h('p', { class: 'answer' }, h('small', {}, 'Bonne réponse'), q.answer, q.detail && `, ${q.detail}`),
    q.info && h('p', { class: 'info' }, q.info),
    q.speed && h('p', {}, q.speed === 1 ? 'Vitesse normale' : `Départ à ${nbx(q.speed)}×, puis retour progressif à la vitesse normale`),
    q.options && h('ul', { class: 'opts' }, q.options.map((o, i) => h('li', { class: i === q.correct ? 'yes' : '' }, o))),
    !['buzzer', 'tap'].includes(q.kind) && ['question', 'reveal'].includes(s.phase) && h('details', { open: s.phase === 'reveal' }, h('summary', {}, `Réponses reçues : ${s.players.filter((p) => p.answered).length} sur ${s.players.length}`),
      h('ul', { class: 'given' }, s.players.filter((p) => p.answered).map((p) => h('li', {}, `${p.avatar} ${p.name} : ${p.answer}`, s.phase === 'reveal' && h('b', {}, points(p.delta)))))),
  ];
}

// ---------- Préparation ----------
const configure = (d) => act('configure', d);
const radio = (name, value, current, label, key) => h('label', { class: 'radio' }, h('input', { type: 'radio', name, checked: value === current, onchange: () => configure({ [key]: value }) }), h('span', {}, label));

function lobby(s) {
  const c = s.settings;
  const backup = readBackup();
  const rounds = c.rounds;
  const set = (list) => configure({ rounds: list });
  const move = (i, d) => { const l = [...rounds]; [l[i], l[i + d]] = [l[i + d], l[i]]; set(l); };
  const total = rounds.reduce((a, r) => a + r.count, 0);
  return [
    noScreen(s),
    backup && !s.players.length && backup.bootId !== s.bootId && h('div', { class: 'warn' }, h('p', {}, `Le serveur a redémarré. Retrouver les ${backup.players.length} joueurs et leurs scores ?`), h('button', { type: 'button', onclick: () => act('restore', { players: backup.players }) }, 'Retrouver les scores'), h('button', { type: 'button', onclick: () => { localStorage.removeItem(BACKUP); keys.game = null; render(); } }, 'Non, repartir de zéro')),
    s.media.ready < s.media.total && h('p', { class: 'info' }, s.media.ready + s.media.failed < s.media.total ? `Préparation des médias : ${s.media.ready} sur ${s.media.total}` : `${s.media.failed} médias indisponibles. Ils ne seront pas tirés au sort.`),
    h('fieldset', {}, h('legend', {}, 'Mode de jeu'),
      h('div', { class: 'row' }, radio('mode', 'solo', c.mode, 'Chacun pour soi', 'mode'), radio('mode', 'teams', c.mode, 'En équipes', 'mode')),
      c.mode === 'teams' && [
        h('div', { class: 'row' }, h('span', {}, 'Nombre d\'équipes'), [2, 3, 4, 5].map((n) => radio('count', n, c.teamCount, String(n), 'teamCount'))),
        h('div', { class: 'row' }, radio('assign', 'choice', c.teamAssign, 'Choix des joueurs', 'teamAssign'), radio('assign', 'random', c.teamAssign, 'Au hasard', 'teamAssign'), h('button', { type: 'button', onclick: () => act('shuffleTeams') }, 'Mélanger les équipes')),
      ]),
    h('fieldset', {}, h('legend', {}, `Manches : ${rounds.length}, soit ${total} questions`),
      h('ol', { class: 'rounds' }, rounds.map((r, i) => h('li', {},
        h('span', { class: 'n' }, i + 1),
        h('select', { 'aria-label': `Thème de la manche ${i + 1}`, onchange: (e) => set(rounds.map((x, j) => (j === i ? { ...x, type: e.target.value } : x))) }, Object.entries(s.roundTypes).map(([k, t]) => h('option', { value: k, selected: k === r.type }, `${t.icone} ${t.nom}`))),
        h('select', { 'aria-label': `Nombre de questions de la manche ${i + 1}`, onchange: (e) => set(rounds.map((x, j) => (j === i ? { ...x, count: +e.target.value } : x))) }, Array.from({ length: 50 }, (_, n) => h('option', { value: n + 1, selected: n + 1 === r.count }, `${n + 1} q.`))),
        h('button', { type: 'button', 'aria-label': 'Monter', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
        h('button', { type: 'button', 'aria-label': 'Descendre', disabled: i === rounds.length - 1, onclick: () => move(i, 1) }, '↓'),
        h('button', { type: 'button', 'aria-label': 'Supprimer la manche', disabled: rounds.length < 2, onclick: () => set(rounds.filter((_, j) => j !== i)) }, '✕')))),
      h('div', { class: 'row' }, h('button', { type: 'button', onclick: () => configure({ rounds: 'default' }) }, 'Revenir à une manche de 50'),
        h('button', { type: 'button', onclick: () => set([...rounds, { type: 'mix', count: 15 }]) }, 'Ajouter une manche'))),
    rounds.some((r) => r.type === 'mix') && h('fieldset', {}, h('legend', {}, 'Thèmes du grand mélange'), h('div', { class: 'row' }, s.mixThemes.map((t) => h('label', { class: 'radio' }, h('input', { type: 'checkbox', checked: c.themes.includes(t), onchange: (e) => configure({ themes: e.target.checked ? [...c.themes, t] : c.themes.filter((x) => x !== t) }) }), h('span', {}, `${s.roundTypes[t].icone} ${s.roundTypes[t].nom}`)))),
      h('p', { class: 'info' }, 'Les questions sont tirées au sort à chaque partie. La dernière manche se termine par 3 questions de finale avec mise.')),
    h('fieldset', {}, h('legend', {}, 'Temps pour répondre'), h('div', { class: 'row' }, h('span', {}, 'Toutes les questions'), [10, 15, 20, 30].map((n) => radio('dur', n, c.dureeQcm, `${n} s`, 'dureeQcm')))),
  ];
}

// ---------- Joueurs ----------
function players(s) {
  if (!s.players.length) return h('p', {}, 'Aucun joueur pour le moment. Affichez le QR code du grand écran.');
  return [
    s.teamBoard.length ? h('ol', { class: 'teamlist' }, s.teamBoard.map((t) => h('li', { style: { '--c': s.teams[t.team].couleur } }, `${rang(t.rank)}  ${s.teams[t.team].icone} ${s.teams[t.team].nom}`, h('b', {}, nb(t.score))))) : null,
    h('ul', { class: 'people' }, s.players.map((p) => h('li', {}, h('button', { type: 'button', onclick: () => editPlayer(p.pid) },
      h('i', {}, p.rank), h('span', {}, p.avatar), h('b', {}, p.name, h('small', {}, [s.teams[p.team]?.nom, p.on ? '' : 'déconnecté'].filter(Boolean).join(', '))), h('strong', {}, nb(p.score)))))),
    h('p', { class: 'info' }, 'Touchez un joueur pour corriger ses points, changer son équipe ou l\'exclure.'),
  ];
}

const dialog = $('#dialog');
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
function openDialog(...content) { dialog.replaceChildren(...content.flat().filter(Boolean)); dialog.showModal(); }
const close = (label = 'Fermer') => h('button', { type: 'button', onclick: () => dialog.close() }, label);

function editPlayer(pid) {
  const p = state.players.find((x) => x.pid === pid);
  const amount = h('input', { type: 'number', inputMode: 'numeric', value: 100, step: 50, min: 0, id: 'amount' });
  const total = h('strong', {}, `${nb(p.score)} points`);
  const change = (sign) => {
    const d = sign * Math.abs(Number(amount.value) || 0);
    act('adjust', { pid, delta: d });
    setTimeout(() => { total.textContent = `${nb(state.players.find((x) => x.pid === pid)?.score ?? 0)} points`; }, 250);
  };
  openDialog(h('h2', {}, `${p.avatar} ${p.name}`), total,
    h('label', { htmlFor: 'amount' }, 'Points à ajouter ou retirer'), h('div', { class: 'row' }, amount, h('button', { type: 'button', onclick: () => change(1) }, 'Ajouter'), h('button', { type: 'button', onclick: () => change(-1) }, 'Retirer')),
    state.teams.length ? [h('p', {}, 'Équipe'), h('div', { class: 'row' }, state.teams.map((t, i) => h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'team', checked: i === p.team, onchange: () => act('moveTeam', { pid, team: i }) }), h('span', {}, `${t.icone} ${t.nom}`))))] : [],
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'no', onclick: () => openDialog(h('h2', {}, `Exclure ${p.name} ?`), h('p', {}, 'Ses points seront perdus.'), h('div', { class: 'row end' }, h('button', { type: 'button', class: 'no', onclick: () => { act('kick', { pid }); dialog.close(); } }, 'Exclure'), close('Annuler'))) }, 'Exclure'), close()));
}

function askNewGame() {
  const go = (removePlayers) => { act('newGame', { removePlayers }); localStorage.removeItem(BACKUP); dialog.close(); };
  openDialog(h('h2', {}, 'Revenir à l\'accueil ?'), h('p', {}, 'Tous les scores repartent à zéro. Les questions déjà posées ne reviendront pas.'),
    h('button', { type: 'button', class: 'gold', onclick: () => go(false) }, 'Garder les joueurs'), h('button', { type: 'button', onclick: () => go(true) }, 'Retirer aussi les joueurs'), close('Annuler'));
}

// ---------- Copie de secours des scores, si le serveur redémarre ----------
function saveBackup(s) {
  if (s.phase === 'lobby' || !s.players.length) return;
  localStorage.setItem(BACKUP, JSON.stringify({ bootId: s.bootId, players: s.players.map(({ id, name, avatar, team, score }) => ({ id, name, avatar, team, score })) }));
}
function readBackup() {
  try { return JSON.parse(localStorage.getItem(BACKUP)); } catch { return null; }
}
