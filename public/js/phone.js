// Télécommande du joueur.
import { $, ESSAI, colorOf, connect, h, keepAwake, nb, points, rang, shape, timeLeft } from './common.js';
import { play, tapSound, unlock } from './sounds.js';

addEventListener('pointerdown', () => { unlock().catch(() => {}); }, { once: true });

const AVATARS = ['🎅', '🤶', '🧝', '🦌', '⛄', '🎄', '🎁', '🔔', '⭐', '🍪', '🦊', '🐧', '🐻', '🦉', '🐿️', '🐰', '❄️', '🕯️', '🧦', '🧣', '🍫', '🍊', '🛷', '🐺'];
const PREFIX = ESSAI ? 'essai' : 'quiz';
const store = {
  get(k) { try { return localStorage.getItem(`${PREFIX}-${k}`); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(`${PREFIX}-${k}`, v); } catch { /* navigation privée */ } },
};
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
let id = store.get('id');
if (!id) { id = newId(); store.set('id', id); }

const view = $('#view');
let state = null;
let shown = null;
let draft = { name: store.get('name') ?? '', avatar: store.get('avatar') ?? AVATARS[Math.floor(Math.random() * AVATARS.length)], team: null };
let kicked = false;

const socket = connect({
  hello(s) {
    s.emit('hello', { role: 'player', id }, (r) => {
      if (r.kicked) { showKicked(); return; }
      // Le serveur a redémarré : on se réinscrit sans rien demander au joueur.
      if (!r.known && store.get('joined') === '1' && draft.name) s.emit('join', { id, ...draft });
    });
    shown = null;
  },
  onState(s) { state = s; if (!kicked) render(); },
  onLink(ok) { $('#link').hidden = ok; },
});
socket.on('kicked', showKicked);

function showKicked() {
  kicked = true;
  store.set('joined', '0');
  $('#me').hidden = true;
  view.replaceChildren(h('section', { class: 'msg' }, h('h1', {}, 'Tu as quitté la partie'),
    h('p', {}, 'L\'animateur t\'a retiré du jeu.'),
    h('button', { class: 'gold', onclick: () => { id = newId(); store.set('id', id); location.reload(); } }, 'Revenir avec un nouveau joueur')));
}

const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* sans vibreur */ } };
const send = (event, data) => socket.volatile.emit(event, data);

// ---------- Affichage ----------
// L'écran n'est reconstruit que si sa clé change : une saisie en cours n'est jamais effacée.

function keyOf(s) {
  if (!s.me) return `join-${s.phase === 'lobby' && s.mode === 'teams' && s.teamAssign === 'choice' ? s.teams.length : 0}`;
  const q = s.question;
  switch (s.phase) {
    case 'lobby': return `lobby-${s.mode}-${s.teamAssign}-${s.teams.length}-${s.me.team}`;
    case 'wager': return `wager-${q.qid}-${s.wager?.percent}-${s.paused}`;
    case 'question': return `q-${q.qid}-${s.answer?.value}-${s.buzz?.pid}-${s.blocked}-${s.paused}-${s.actor?.pid}-${singStage(s)}`;
    case 'ready': return `r-${s.step}-${s.actor?.pid}-${s.paused}`;
    default: return `${s.phase}-${s.step}-${s.paused}`;
  }
}

function render() {
  const key = keyOf(state);
  document.body.dataset.theme = ['wager', 'ready', 'question', 'reveal'].includes(state.phase) ? (state.question?.gold ? 'gold' : state.round.type) : '';
  header();
  if (key === shown) return;
  const before = shown;
  shown = key;
  view.className = state.me ? `v-${state.phase}` : 'v-join';
  const free = !!state.me && !state.paused && ['lobby', 'intro', 'reveal', 'board', 'roundwin', 'podium'].includes(state.phase);
  const watching = !!state.me && !state.paused && state.phase === 'question' && state.question.kind !== 'tap' && !state.actor?.mine && (state.answer || state.passed || (state.question.kind === 'sing' && singStage(state) !== 'vote'));
  view.replaceChildren(state.paused ? message('⏸️', 'Pause', 'Le jeu reprend bientôt.') : VIEWS[state.me ? state.phase : 'join'](state, before), free || watching ? party(free) : '');
}

function header() {
  const m = state.me;
  $('#me').hidden = !m;
  if (!m) return;
  const t = state.teams[m.team];
  // Le rang final reste secret jusqu'au podium du grand écran.
  const secret = state.phase === 'podium' || (state.phase === 'reveal' && state.round.index === state.round.all);
  $('#me').replaceChildren(
    h('span', { class: 'face' }, m.avatar),
    h('span', { class: 'who' }, h('b', {}, m.name), t && h('small', { style: { '--c': t.couleur } }, `${t.icone} ${t.nom}`)),
    h('span', { class: 'score' }, h('b', {}, nb(m.score)), h('small', {}, !secret && state.phase !== 'lobby' ? `${rang(m.rank)} sur ${m.players}` : 'points')),
  );
}

const message = (icon, title, text, cls = '') => h('section', { class: `msg ${cls}` }, h('div', { class: 'big', 'aria-hidden': 'true' }, icon), h('h1', {}, title), text && h('p', {}, text));

/** Où en est la chanson : tous ensemble, le soliste seul, puis les notes. */
function singStage(s) {
  const q = s.question;
  if (q?.kind !== 'sing' || s.phase !== 'question' || !s.clock) return '';
  const t = ((s.clock.total - timeLeft(s.clock)) / s.clock.total) * q.length;
  return t < q.cut ? 'all' : t < q.voteAt ? 'solo' : 'vote';
}

/** Toujours quelque chose à faire : réagir en direct, et des boules de neige entre les questions. */
const party = (snow) => h('footer', { class: 'party' },
  h('div', { class: 'reacts' }, ['😂', '👏', '🔥', '😱', '❤️'].map((e, i) => h('button', {
    type: 'button', 'aria-label': `Réagir ${e}`,
    onpointerdown(ev) { send('react', { i }); buzz(12); play('pop'); const b = ev.currentTarget; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); },
  }, e))), snow && snowball());

const passButton = () => h('button', { class: 'pass', type: 'button', onclick: () => send('pass', {}) }, 'Passer mon tour');

/** Entre les questions, on bombarde le grand écran. */
function snowball() {
  let count = 0;
  return h('button', {
    class: 'snowball', type: 'button',
    onpointerdown(e) {
      send('snowball', {});
      buzz(15);
      const b = e.currentTarget;
      b.style.setProperty('--turn', `${(++count % 2 ? -1 : 1) * 14}deg`);
      b.classList.remove('throw'); void b.offsetWidth; b.classList.add('throw');
    },
  }, h('i'), 'Lance une boule de neige sur l\'écran');
}
const bar = () => h('div', { class: 'bar' }, h('i'));

const VIEWS = {
  join(s) {
    const name = h('input', { id: 'name', value: draft.name, maxLength: 14, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'go', placeholder: 'Ton prénom', oninput: (e) => { draft.name = e.target.value; } });
    const error = h('p', { class: 'error', role: 'alert' });
    const faces = AVATARS.map((a) => h('button', {
      type: 'button', class: a === draft.avatar ? 'on' : '', 'aria-pressed': String(a === draft.avatar), 'aria-label': `Avatar ${a}`,
      onclick: (e) => {
        draft.avatar = a;
        for (const b of e.currentTarget.parentNode.children) { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }
      },
    }, a));
    return h('form', {
      class: 'join', novalidate: true,
      onsubmit(e) {
        e.preventDefault();
        if (!draft.name.trim()) { error.textContent = 'Écris ton prénom pour jouer.'; name.focus(); return; }
        keepAwake();
        socket.timeout(6000).emit('join', { id, ...draft }, (err, r) => {
          if (err) { error.textContent = 'La connexion est lente. Réessaie.'; return; }
          if (r.error) { error.textContent = r.error; return; }
          store.set('name', draft.name); store.set('avatar', draft.avatar); store.set('joined', '1');
        });
      },
    },
    h('h1', {}, 'Le grand quiz de Noël'),
    s.phase !== 'lobby' && s.phase !== 'podium' && h('p', {}, 'La partie a commencé : tu peux entrer tout de suite.'),
    h('label', { htmlFor: 'name' }, 'Ton prénom'), name,
    h('p', { class: 'label', id: 'lf' }, 'Ton avatar'),
    h('div', { class: 'faces', role: 'group', 'aria-labelledby': 'lf' }, faces),
    error,
    h('button', { class: 'gold' }, 'Rejoindre la partie'));
  },

  lobby(s) {
    if (s.mode === 'teams' && s.teamAssign === 'choice') {
      return h('section', { class: 'teams' }, h('h1', {}, s.me.team === null ? 'Choisis ton équipe' : 'Tu es dans l\'équipe'),
        s.teams.map((t, i) => h('button', { class: i === s.me.team ? 'on' : '', 'aria-pressed': String(i === s.me.team), style: { '--c': t.couleur }, onclick: () => send('team', { team: i }) }, h('span', {}, t.icone), t.nom)),
        h('p', {}, s.me.team === null ? 'Sinon, tu seras placé au hasard au lancement.' : 'Tu peux encore changer avant le lancement.'));
    }
    const t = s.teams[s.me.team];
    return message(t?.icone ?? s.me.avatar, t ? `Tu joues avec ${t.nom}` : 'Tu es dans la partie !', 'Regarde le grand écran, le jeu va bientôt commencer.');
  },

  intro: (s) => message(s.round.icone, s.round.nom, s.round.regle),

  wager(s) {
    if (s.wager) return message('🤞', s.wager.percent ? `Mise : ${nb(s.wager.amount)} points` : 'Aucune mise', 'Regarde le grand écran.');
    const NAMES = { 0: 'Rien du tout', 10: 'Un petit peu', 25: 'Un quart', 50: 'La moitié' };
    return h('section', { class: 'wagers' }, bar(), h('h1', {}, 'Combien mises-tu ?'), h('p', {}, 'Bonne réponse : tu gagnes ta mise en plus. Mauvaise réponse ou pas de réponse : tu la perds.'),
      s.wagers.map((w) => h('button', { onclick: () => { send('wager', { qid: s.question.qid, percent: w.percent }); buzz(20); } }, h('b', {}, NAMES[w.percent]), h('span', {}, w.percent ? `${nb(w.amount)} points` : 'sans risque'))));
  },

  ready(s) {
    const q = s.question;
    if (s.actor?.mine) {
      buzz([90, 60, 90, 60, 200]);
      play('star');
      return h('section', { class: 'msg mine' }, h('div', { class: 'big', 'aria-hidden': 'true' }, s.word ? '🤹' : '🎤'), h('h1', {}, s.word ?? 'C\'est toi qui chantes !'),
        h('p', {}, s.word ? 'Ton mot secret : lève-toi et mime-le, sans parler !' : `${q.song.titre}, ${q.song.artiste}. Quand la musique se coupe, continue tout seul.`), passButton());
    }
    if (s.actor) return message(s.actor.avatar, `${s.actor.name} monte sur scène !`, q.type === 'mime' ? 'Regarde bien et devine le mot.' : 'Chante avec tout le monde, puis écoute.');
    if (q.kind === 'buzzer') return h('section', { class: 'buzz' }, h('p', {}, `${s.round.themeIcon} ${s.round.theme}`), h('button', { class: 'buzzer', disabled: true }, 'Buzz'));
    return message(q.gold ? '⭐' : s.round.themeIcon, q.gold ? 'Question en or' : s.round.theme, q.text);
  },

  question(s, before) {
    const q = s.question;
    if (q.kind === 'buzzer') return buzzer(s, before);
    if (q.kind === 'tap') return tapper(q);
    if (q.kind === 'sing') return singing(s);
    if (s.actor?.mine) return h('section', { class: 'msg mine' }, bar(), h('div', { class: 'big', 'aria-hidden': 'true' }, '🤹'), h('h1', {}, s.word), h('p', {}, 'Mime sans parler. Plus la salle trouve, plus tu gagnes !'));
    if (s.passed) return message('🤫', 'Chut !', 'Tu connais le mot : profite du spectacle.');
    if (s.answer && q.poll) return message('🗳️', 'A voté !', 'Regarde le grand écran.');
    if (s.answer) return message('⏳', 'Réponse envoyée', q.kind === 'number' ? `Ton estimation : ${q.annee ? s.answer.value : nb(s.answer.value)} ${q.unit ?? ''}` : 'Regarde le grand écran.');
    if (q.kind === 'number') return number(q);
    let sent = false;
    if (q.people) {
      return h('section', { class: 'choices' }, bar(), h('p', { class: 'ask' }, q.text), h('div', { class: 'voters' }, q.people.map((p, i) => h('button', {
        onclick(e) { if (sent) return; sent = true; buzz(25); play('answer'); e.currentTarget.classList.add('picked'); send('answer', { qid: q.qid, value: i }); },
      }, h('span', {}, p.avatar), h('b', {}, p.name)))));
    }
    return h('section', { class: 'choices' }, bar(), h('p', { class: 'ask' }, q.text),
      h('div', { class: `grid n${q.options.length}` }, q.options.map((o, i) => {
        const c = colorOf(q.type, i);
        return h('button', {
          class: `opt c${c}`,
          onclick(e) {
            if (sent) return;
            sent = true;
            buzz(25);
            play('answer');
            e.currentTarget.parentNode.classList.add('sent');
            e.currentTarget.classList.add('picked');
            send('answer', { qid: q.qid, value: i });
          },
        }, shape(c), h('span', {}, o));
      })));
  },

  reveal(s) {
    const r = s.result ?? {};
    const a = s.reveal;
    const good = r.ok === true;
    const q = s.question;
    if (good) { buzz([40, 60, 90]); play('good'); } else if (r.delta < 0) { buzz(180); play('bad'); }
    const mine = s.actor?.mine;
    const title = q.kind === 'sing' ? (mine ? `${a.average.toFixed(1).replace('.', ',')} sur 5 !` : r.delta ? 'Merci, le jury !' : 'Bien écouté !') : q.kind === 'tap' ? (r.rank ? `${rang(r.rank)} de la course` : 'Tu es resté au départ') : mine ? (good ? 'Ils ont trouvé !' : 'Trop mystérieux…')
      : r.star ? 'C\'est toi la star !' : q.poll ? (good ? 'Avec la majorité !' : r.ok === false ? 'Tu es unique !' : 'Pas de vote') : s.question.kind === 'number' && r.rank ? `${rang(r.rank)} plus proche` : good ? 'Bonne réponse !' : r.ok === false ? 'Raté…' : 'Pas de réponse';
    return h('section', { class: `msg ${good || r.delta > 0 ? 'good' : r.ok === false && !q.poll ? 'bad' : ''}` },
      h('div', { class: 'big', 'aria-hidden': 'true' }, r.star ? '👑' : good || r.delta > 0 ? '🌟' : q.poll && r.ok === false ? '🦄' : r.ok === false ? '🥶' : '💤'),
      h('h1', {}, title), h('p', { class: 'delta' }, r.delta ? `${points(r.delta)} points` : 'Aucun point'),
      r.streak && h('p', { class: 'streak' }, `🔥 ${r.streak} d'affilée, bonus compris`),
      a.answer && h('p', {}, q.poll ? 'La majorité : ' : q.kind === 'sing' ? 'La chanson : ' : q.kind === 'tap' ? 'Vainqueur : ' : 'La réponse : ', h('b', {}, a.answer), a.detail && `, ${a.detail}`));
  },

  board: (s) => place(s),
  roundwin: () => message('🏅', 'Fin de la manche', 'Regarde le grand écran !'),
  podium: (s) => h('section', { class: 'msg late' }, h('div', { class: 'big', 'aria-hidden': 'true' }, medal(s)), h('h1', {}, s.teams.length ? `${s.teams[s.me.team]?.nom ?? 'Ton équipe'} : ${rang(s.me.teamRank ?? 1)}` : `Tu finis ${rang(s.me.rank)}`), h('p', {}, `${nb(s.me.score)} points. Merci d'avoir joué et joyeux Noël !`)),
};

const medal = (s) => ({ 1: '🥇', 2: '🥈', 3: '🥉' }[s.teams.length ? s.me.teamRank : s.me.rank] ?? '🎄');

function place(s) {
  const t = s.teams[s.me.team];
  return h('section', { class: 'msg' }, h('div', { class: 'rank' }, rang(s.me.rank)), h('h1', {}, `${nb(s.me.score)} points`),
    t && h('p', {}, `${t.icone} ${t.nom} : ${rang(s.me.teamRank)}, ${nb(s.me.teamScore)} points de moyenne`),
    s.last?.delta ? h('p', { class: 'delta' }, `${points(s.last.delta)} à cette question`) : null);
}

function buzzer(s, before) {
  if (s.buzz?.mine) { buzz([80, 50, 80]); return h('section', { class: 'msg mine' }, h('div', { class: 'big', 'aria-hidden': 'true' }, '🎤'), h('h1', {}, 'À toi !'), h('p', {}, 'Dis ta réponse à voix haute.')); }
  const label = s.buzz ? `${s.buzz.name} a buzzé` : s.blocked ? (s.teams.length ? 'Ton équipe est bloquée pour cette question' : 'Tu es bloqué pour cette question') : 'Appuie dès que tu sais !';
  const off = !!s.buzz || s.blocked;
  const press = (e) => { e.preventDefault(); if (e.currentTarget.disabled) return; e.currentTarget.classList.add('down'); buzz(40); send('buzz', { qid: s.question.qid }); };
  const btn = h('button', { class: `buzzer ${s.blocked ? 'blocked' : ''}`, disabled: off, onpointerdown: press, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') press(e); } }, s.blocked ? 'Bloqué' : 'Buzz');
  if (before?.includes('q-') && !off) btn.classList.add('back');
  return h('section', { class: 'buzz' }, bar(), h('p', { role: 'status' }, label), btn);
}

function singing(s) {
  const q = s.question;
  const now = singStage(s);
  if (s.actor?.mine) {
    if (now === 'solo') buzz([200, 80, 200]);
    return h('section', { class: 'msg mine' }, h('div', { class: 'big', 'aria-hidden': 'true' }, '🎤'),
      h('h1', {}, now === 'all' ? 'Prépare-toi…' : now === 'solo' ? 'À toi, chante !' : 'Bravo !'),
      h('p', {}, now === 'all' ? `${q.song.titre} : la musique va se couper d'un coup.` : now === 'solo' ? 'Continue la chanson. Si tu ne sais plus, invente !' : 'La salle te note.'), now === 'all' && passButton());
  }
  const name = s.actor?.name ?? 'le chanteur';
  if (now === 'all') return message('🎶', 'Tout le monde chante !', `${q.song.titre}, ${q.song.artiste}`);
  if (now === 'solo') return message('👂', `Écoute ${name}`, 'Tu vas pouvoir donner ta note.');
  if (s.answer) return message(NOTES[s.answer.value - 1], 'Note envoyée !', 'Regarde le grand écran.');
  let sent = false;
  return h('section', { class: 'notes' }, h('h1', {}, `Ta note pour ${name} ?`), NOTES.map((n, i) => h('button', {
    type: 'button', style: { '--i': i },
    onclick(e) { if (sent) return; sent = true; buzz(25); play('answer'); e.currentTarget.classList.add('picked'); send('answer', { qid: q.qid, value: i + 1 }); },
  }, h('span', {}, n), ['Glacial', 'Courageux', 'Pas mal', 'J\'adore', 'Une star !'][i])).reverse());
}
const NOTES = ['🥶', '😬', '🙂', '😍', '🔥'];

/** Course : on compte ici, le serveur reçoit le total quelques fois par seconde. */
function tapper(q) {
  let count = 0; let told = 0;
  const label = h('b', {}, 'Tape !');
  const btn = h('button', {
    class: 'tapper', type: 'button',
    onpointerdown(e) {
      e.preventDefault();
      count++;
      label.textContent = count;
      btn.style.setProperty('--n', count);
      btn.classList.toggle('odd');
      tapSound(count);
      if (count % 3 === 0) buzz(8);
    },
  }, h('span', {}, q.sled), label);
  const tell = () => { if (count !== told) { told = count; send('tap', { qid: q.qid, count }); } };
  const timer = setInterval(() => { tell(); if (state?.question?.qid !== q.qid || state.phase !== 'question') clearInterval(timer); }, 150);
  return h('section', { class: 'race' }, bar(), btn);
}

function number(q) {
  const error = h('p', { class: 'error', role: 'alert' });
  const input = h('input', { id: 'num', inputMode: 'numeric', autocomplete: 'off', enterkeyhint: 'send', placeholder: q.annee ? 'Année' : 'Un nombre' });
  return h('form', {
    class: 'number', novalidate: true,
    onsubmit(e) {
      e.preventDefault();
      const raw = input.value.replace(/[\s\u202f\u00a0]/g, '').replace(',', '.');
      const value = Number(raw);
      if (!raw || !Number.isFinite(value)) { error.textContent = 'Écris un nombre, avec des chiffres.'; return; }
      send('answer', { qid: q.qid, value });
      input.blur();
    },
  }, bar(), h('label', { htmlFor: 'num' }, q.text), h('div', { class: 'field' }, input, q.unit && h('span', {}, q.unit)), error, h('button', { class: 'gold' }, 'Envoyer'));
}

let lastStage = '';
// Barre de temps
(function tick() {
  const i = $('.bar i');
  if (state?.question?.kind === 'sing' && !kicked && singStage(state) !== lastStage) { lastStage = singStage(state); render(); }
  if (i && state?.clock) i.style.transform = `scaleX(${timeLeft(state.clock) / state.clock.total})`;
  requestAnimationFrame(tick);
}());

if (store.get('joined') === '1') addEventListener('pointerdown', keepAwake, { once: true });
