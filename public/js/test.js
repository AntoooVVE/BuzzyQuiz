// Banc d'essai : lance un mini-jeu à la fois dans une partie séparée, avec l'écran et un téléphone côte à côte.
import { $, connect, h } from './common.js';
import { mixer } from './volumes.js';

const store = { get: (k) => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) };
let code = store.get('quiz-admin') ?? '';
let state = null; let type = null;
let options = { vitesse: 0, scene: 'robot', robots: true };
const notes = JSON.parse(store.get('essai-notes') ?? '{}');
const keys = {};

const socket = connect({
  hello: login,
  onState(s) { if (s.settings) { state = s; render(); } },
  onLink(ok) { $('#link').hidden = ok; },
});

function login() {
  socket.emit('admin:login', { code }, (r) => {
    $('#login').hidden = r.ok;
    $('#app').hidden = !r.ok;
    if (!r.ok) { $('#login .error').textContent = code ? r.error : ''; return; }
    if (code) store.set('quiz-admin', code);
    mix.recall();
    if ($('#phone').src) return;
    // Le téléphone de l'aperçu s'inscrit tout seul.
    if (!store.get('essai-name')) { store.set('essai-name', 'Toi'); store.set('essai-avatar', '⭐'); }
    store.set('essai-joined', '1');
    $('#phone').src = '/?essai';
    $('#screen').src = '/ecran?essai';
  });
}
$('#login').addEventListener('submit', (e) => { e.preventDefault(); code = $('#code').value.trim(); login(); });

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}
const act = (event, data = {}) => socket.emit(`admin:${event}`, { step: state.step, ...data }, (r) => { if (r?.error) toast(r.error); });

// Mêmes réglages que dans /admin s'il est ouvert dans ce navigateur.
const mix = mixer($('#mix'), (d) => act('volumes', d));

function launch(encore = false) {
  // Le clic sur cette page suffit à activer le son de l'aperçu.
  $('#screen').contentDocument?.querySelector('#gate:not(.open) #go')?.click();
  act('essai', { type, encore, ...options });
}
function choose(t) {
  type = t;
  $('#note').value = notes[t] ?? '';
  launch();
  render();
}

// ---------- Rendu : chaque bloc n'est refait que si ses données changent ----------
function block(name, data, make) {
  const key = JSON.stringify(data);
  if (keys[name] === key) return;
  keys[name] = key;
  const id = document.activeElement?.closest(`#${name}`) && document.activeElement.dataset.k;
  $(`#${name}`).replaceChildren(...make().flat(3).filter(Boolean));
  if (id) $(`#${name} [data-k="${id}"]`)?.focus();
}
const button = (label, onclick, cls = '') => h('button', { type: 'button', class: cls, onclick, 'data-k': label }, label);
const NEXT = { explain: 'Continuer', wager: 'Fermer les mises', ready: 'Ouvrir la question', question: 'Montrer la réponse', reveal: 'Voir le classement', board: 'Gagnant de la manche', roundwin: 'Voir le podium' };

function render() {
  const s = state;
  if (!s) return;
  block('games', [type, s.roundTypes, Object.keys(notes)], () => {
    const all = Object.keys(s.roundTypes).filter((t) => t !== 'mix');
    const on = all.filter((t) => s.settings.themes.includes(t));
    const group = (title, list) => [h('h2', {}, title), list.map((t) => h('button', { type: 'button', 'aria-pressed': String(t === type), 'data-k': t, onclick: () => choose(t) },
      h('span', {}, s.roundTypes[t].icone), s.roundTypes[t].nom, notes[t] && h('small', { title: 'Remarque notée' }, '📝')))];
    return [group('Dans la soirée', on), group('Fin de partie', all.filter((t) => t === 'finale')), group('Décochés au départ', all.filter((t) => t !== 'finale' && !on.includes(t)))];
  });
  $('#noteLabel').textContent = type ? `Mes remarques sur « ${s.roundTypes[type].nom} »` : 'Mes remarques';
  $('#note').disabled = !type;

  mix.show(s.settings.sons);
  const q = s.question; const same = q?.type === type;
  block('controls', [type, options, s.phase, s.buzz, s.paused, same], () => {
    if (!type) return [h('p', {}, 'Choisis un mini-jeu dans la liste pour le lancer.')];
    const set = (o) => { options = { ...options, ...o }; render(); };
    const pick = (k, label, list) => h('label', {}, label, h('select', { 'data-k': k, onchange: (e) => { set({ [k]: k === 'vitesse' ? Number(e.target.value) : e.target.value }); launch(true); } },
      list.map(([v, t]) => h('option', { value: v, selected: options[k] === v }, t))));
    return [
      h('div', {},
        s.buzz ? [button(`${s.buzz.name} a juste`, () => act('judge', { ok: true, pid: s.buzz.pid }), 'yes'), button('C\'est faux', () => act('judge', { ok: false, pid: s.buzz.pid }), 'no')]
          : NEXT[s.phase] && button(NEXT[s.phase], () => act('next'), 'gold'),
        s.phase === 'question' && s.round.kind === 'buzzer' && !s.buzz && button('Faire buzzer un robot', () => act('robotBuzz')),
        button('Autre question', () => launch(), NEXT[s.phase] || s.buzz ? '' : 'gold'),
        button('Rejouer la même', () => launch(true)),
        ['explain', 'wager', 'ready', 'question', 'reveal'].includes(s.phase) && button(s.paused ? 'Reprendre' : 'Pause', () => act('pause', { on: !s.paused })),
        button('Plein écran', () => $('#screen').requestFullscreen?.().catch(() => toast('Plein écran indisponible ici.')))),
      h('div', {},
        ['blindtest', 'quizson'].includes(type) && pick('vitesse', 'Départ', [[0, 'Au hasard'], [1, 'Vitesse normale'], [0.5, 'Au ralenti (×0,5)'], [2, 'En accéléré (×2)']]),
        type === 'mime' && pick('scene', 'Sur scène', [['robot', 'Un robot'], ['moi', 'Moi']]),
        h('label', {}, h('input', { type: 'checkbox', checked: options.robots, 'data-k': 'robots', onchange: (e) => { set({ robots: e.target.checked }); launch(true); } }), 'Les robots jouent')),
    ];
  });
  block('info', [q?.qid, q?.answer, s.round?.regle, s.media.ready, s.media.total], () => [
    s.media.ready + s.media.failed < s.media.total && h('p', {}, `Préparation des musiques et des photos : ${s.media.ready} sur ${s.media.total}`),
    s.round && h('p', {}, s.round.regle),
    q?.answer && h('p', {}, 'Réponse : ', h('strong', {}, q.answer), q.detail && `, ${q.detail}`),
  ]);
}

// ---------- Remarques, gardées dans ce navigateur ----------
$('#note').addEventListener('input', (e) => {
  const text = e.target.value;
  if (text.trim()) notes[type] = text; else delete notes[type];
  store.set('essai-notes', JSON.stringify(notes));
  render();
});
$('#copy').addEventListener('click', async () => {
  const list = Object.entries(notes).filter(([t]) => state.roundTypes[t]).map(([t, text]) => `${state.roundTypes[t].nom} : ${text.trim()}`);
  if (!list.length) { toast('Aucune remarque pour l\'instant.'); return; }
  try { await navigator.clipboard.writeText(list.join('\n')); toast('Remarques copiées.'); } catch { toast('Copie refusée par le navigateur.'); }
});
fetch('/api/rejoindre').then((r) => r.json()).then(({ url }) => {
  $('#real').replaceChildren('Pour essayer sur ton vrai téléphone, ouvre ', h('b', {}, `${url.replace(/^https?:\/\//, '')}/?essai`));
}).catch(() => {});
