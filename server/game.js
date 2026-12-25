// Moteur de jeu : seule source de vérité pour le chrono, l'ordre des buzz et les points.
// Il ne connaît ni le réseau ni les pages ; il prévient via onChange().
import { randomBytes, randomInt } from 'node:crypto';
import { songSeconds } from '../public/js/chant.js';
import { cupsAt } from '../public/js/progression.js';
import { draw, shuffle } from './content.js';
import { AUTO, DEFAULT_THEMES, EXPLAIN, LETTERS, MIX, MIX_NAMES, MIX_ROUND, ONE_ROUND, REVEAL, ROUNDS, RYTHMES, SPEEDS, TEAMS, WAGERS, answerPoints, rankPoints, streakBonus, swapsFor } from './rounds.js';

const uid = () => randomBytes(6).toString('hex');
const GRACE_MS = 5000; // un téléphone coupé depuis moins de 5 s est encore attendu
const QUESTIONS_PER_ROUND = 50;
const ROUND_COUNT = 1;
const TAPS_PER_SECOND = 16; // au-delà, ce n'est plus un doigt

/** Bilan d'un joueur pour le classement final. */
const newStats = () => ({ good: 0, bad: 0, best: null });

export class Game {
  constructor({ content, media, onChange = () => {}, timeScale = 1 }) {
    this.content = content;
    this.media = media;
    this.onChange = onChange;
    this.timeScale = timeScale;
    this.players = new Map(); // identifiant secret -> joueur
    this.used = new Set();
    this.banned = new Set();
    this.settings = {
      mode: 'solo', teamCount: 3, teamAssign: 'choice', auto: true, dureeQcm: 20, rythme: 'normal', rounds: this.mixedRounds(), themes: [...DEFAULT_THEMES],
      sons: { musique: 100, ambiance: 100, effets: 100 }, // en % du niveau équilibré
    };
    this.fx = { n: 0, type: '' };
    this.step = 0;
    this.clock = null;
    this.toLobby();
  }

  // ---------- Joueurs ----------

  join(id, { name, avatar, team } = {}) {
    if (typeof id !== 'string' || !/^[\w-]{8,64}$/.test(id)) return { error: 'Identifiant invalide.' };
    if (this.banned.has(id)) return { error: 'Tu as été retiré de la partie.', kicked: true };
    let p = this.players.get(id);
    const clean = this.cleanName(name, p);
    if (!clean) return { error: 'Choisis un prénom.' };
    const face = typeof avatar === 'string' && avatar.length <= 16 ? avatar : '🎅';
    if (p) {
      p.name = clean;
      p.avatar = face;
    } else {
      if (this.players.size >= 60) return { error: 'La partie est complète.' };
      p = {
        id, pid: uid(), name: clean, avatar: face, team: null, score: 0, roundPts: 0, prevScore: 0, prevRank: 0,
        result: null, streak: 0, stats: newStats(), sockets: new Set(), leftAt: 0,
      };
      this.assignTeam(p, team);
      // En équipe, un retardataire arrive à la moyenne de son équipe pour ne pas la pénaliser.
      if (this.phase !== 'lobby' && p.team !== null) {
        const mates = this.members(p.team);
        if (mates.length) p.score = p.prevScore = Math.round(avg(mates.map((m) => m.score)));
      }
      this.players.set(id, p);
    }
    this.changed();
    return { ok: true };
  }

  cleanName(name, self) {
    const base = [...String(name ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('').trim();
    if (!base) return '';
    const taken = new Set([...this.players.values()].filter((p) => p !== self).map((p) => p.name.toLowerCase()));
    let name2 = base;
    for (let i = 2; taken.has(name2.toLowerCase()); i++) name2 = `${base} ${i}`;
    return name2;
  }

  assignTeam(p, wanted) {
    if (this.settings.mode !== 'teams') { p.team = null; return; }
    const free = this.settings.teamAssign === 'choice';
    if (free && Number.isInteger(wanted) && wanted >= 0 && wanted < this.settings.teamCount) { p.team = wanted; return; }
    if (free && this.phase === 'lobby') { p.team = null; return; }
    p.team = this.smallestTeam(p);
  }

  smallestTeam(except) {
    const sizes = Array.from({ length: this.settings.teamCount }, (_, t) => this.members(t).filter((m) => m !== except).length);
    return sizes.indexOf(Math.min(...sizes));
  }

  members(team) {
    return [...this.players.values()].filter((p) => p.team === team);
  }

  chooseTeam(id, team) {
    const p = this.players.get(id);
    if (!p || this.phase !== 'lobby' || this.settings.mode !== 'teams' || this.settings.teamAssign !== 'choice') return;
    if (!Number.isInteger(team) || team < 0 || team >= this.settings.teamCount) return;
    p.team = team;
    this.changed();
  }

  shuffleTeams() {
    if (this.settings.mode !== 'teams') return;
    shuffle([...this.players.values()]).forEach((p, i) => { p.team = i % this.settings.teamCount; });
    this.changed();
  }

  connect(id, socketId) {
    const p = this.players.get(id);
    if (!p) return false;
    p.sockets.add(socketId);
    this.changed();
    return true;
  }

  disconnect(id, socketId) {
    const p = this.players.get(id);
    if (!p || !p.sockets.delete(socketId)) return;
    if (!p.sockets.size) p.leftAt = Date.now();
    this.changed();
  }

  expected(p) {
    return p.sockets.size > 0 || Date.now() - p.leftAt < GRACE_MS * this.timeScale;
  }

  byPid(pid) {
    return [...this.players.values()].find((p) => p.pid === pid);
  }

  kick(pid) {
    const p = this.byPid(pid);
    if (!p) return null;
    this.players.delete(p.id);
    this.banned.add(p.id);
    this.answers.delete(p.id);
    if (this.buzz?.id === p.id) { this.buzz = null; this.thaw(); }
    this.checkComplete();
    this.changed();
    return p;
  }

  adjust(pid, delta) {
    const p = this.byPid(pid);
    if (!p || !Number.isFinite(delta)) return;
    p.score = Math.max(0, Math.round(p.score + Math.max(-100000, Math.min(100000, delta))));
    this.changed();
  }

  moveTeam(pid, team) {
    const p = this.byPid(pid);
    if (!p || this.settings.mode !== 'teams' || !(team >= 0 && team < this.settings.teamCount)) return;
    p.team = team;
    this.changed();
  }

  /** Après un redémarrage du serveur, l'admin renvoie la dernière copie des scores. */
  restore(list) {
    if (this.phase !== 'lobby' || !Array.isArray(list)) return;
    for (const o of list.slice(0, 60)) {
      if (!o || !this.join(o.id, o).ok) continue;
      const p = this.players.get(o.id);
      p.score = p.prevScore = Math.max(0, Math.round(Number(o.score) || 0));
      if (this.settings.mode === 'teams' && o.team >= 0 && o.team < this.settings.teamCount) p.team = o.team;
    }
    this.keepScores = true;
    this.changed();
  }

  // ---------- Réglages ----------

  mixedRounds() {
    return Array.from({ length: ROUND_COUNT }, () => ({ type: 'mix', count: QUESTIONS_PER_ROUND }));
  }

  configure(s = {}) {
    if (this.phase !== 'lobby') return;
    const cur = this.settings;
    const before = `${cur.mode}${cur.teamCount}${cur.teamAssign}`;
    if (s.mode === 'solo' || s.mode === 'teams') cur.mode = s.mode;
    if (s.teamCount >= 2 && s.teamCount <= 5) cur.teamCount = Math.floor(s.teamCount);
    if (s.teamAssign === 'choice' || s.teamAssign === 'random') cur.teamAssign = s.teamAssign;
    if (s.dureeQcm >= 5 && s.dureeQcm <= 90) cur.dureeQcm = Math.floor(s.dureeQcm);
    if (Array.isArray(s.themes)) {
      const themes = Object.keys(MIX).filter((t) => s.themes.includes(t));
      if (themes.length) cur.themes = themes;
    }
    if (s.rounds === 'default') cur.rounds = this.mixedRounds();
    else if (Array.isArray(s.rounds)) {
      cur.rounds = s.rounds.filter((r) => r && (r.type === 'mix' || Object.hasOwn(ROUNDS, r.type))).slice(0, 20)
        .map((r) => ({ type: r.type, count: Math.min(50, Math.max(1, Math.floor(r.count) || QUESTIONS_PER_ROUND)) }));
    }
    if (before !== `${cur.mode}${cur.teamCount}${cur.teamAssign}`) {
      for (const p of this.players.values()) {
        if (cur.mode === 'solo') p.team = null;
        else if (p.team !== null && p.team >= cur.teamCount) p.team = null;
      }
      if (cur.mode === 'teams' && cur.teamAssign === 'random') this.shuffleTeams();
    }
    this.changed();
  }

  setAuto(on) {
    this.settings.auto = !!on;
    const auto = AUTO[this.phase];
    if (auto && on && !this.clock) this.startClock(this.autoDelay(), () => this.next(), true);
    if (auto && !on && this.clock?.auto) this.stopClock();
    this.changed();
  }

  /** Le rythme se change même en cours de partie : il vaut dès l'étape suivante. */
  setPace(name) {
    if (!Object.hasOwn(RYTHMES, name)) return;
    this.settings.rythme = name;
    this.changed();
  }

  setVolumes(d = {}) {
    for (const k of Object.keys(this.settings.sons)) if (d[k] >= 0 && d[k] <= 150) this.settings.sons[k] = Math.round(d[k]);
    this.changed();
  }

  // ---------- Chrono ----------

  startClock(seconds, done, auto = false) {
    this.stopClock();
    const total = seconds * 1000 * this.timeScale;
    this.clock = { total, left: total, endsAt: 0, handle: null, done, auto };
    this.thaw();
  }

  thaw() {
    const c = this.clock;
    if (!c || c.handle || this.paused || this.buzz) return;
    c.endsAt = Date.now() + c.left;
    c.handle = setTimeout(() => {
      this.clock = null;
      c.done();
    }, c.left);
  }

  freeze() {
    const c = this.clock;
    if (!c?.handle) return;
    clearTimeout(c.handle);
    c.handle = null;
    c.left = Math.max(0, c.endsAt - Date.now());
  }

  get pace() {
    return RYTHMES[this.settings.rythme];
  }

  autoDelay() {
    return this.pace * ((this.phase === 'reveal' && REVEAL[this.question.type]) || AUTO[this.phase]);
  }

  /** Étape qui passe seule à la suivante ? */
  autoplays() {
    return this.settings.auto;
  }

  stopClock() {
    if (this.clock?.handle) clearTimeout(this.clock.handle);
    this.clock = null;
  }

  clockView() {
    const c = this.clock;
    if (!c) return null;
    return { total: c.total, left: c.handle ? Math.max(0, c.endsAt - Date.now()) : c.left, running: !!c.handle, auto: c.auto };
  }

  /** Part du temps déjà écoulée, de 0 à 1. */
  elapsedPart() {
    const c = this.clockView();
    return c ? 1 - c.left / c.total : 1;
  }

  setPaused(on) {
    if (this.phase === 'lobby' || this.phase === 'podium') return;
    this.paused = !!on;
    if (on) this.freeze(); else this.thaw();
    this.changed();
  }

  // ---------- Déroulé ----------

  setPhase(phase) {
    clearInterval(this.speller);
    this.stopClock();
    this.phase = phase;
    this.paused = false;
    this.step++;
    const auto = AUTO[phase];
    if (auto && this.autoplays(phase)) this.startClock(this.autoDelay(), () => this.next(), true);
    this.changed();
  }

  effect(type) {
    this.fx = { n: this.fx.n + 1, type };
  }

  get question() {
    return this.plan[this.index] ?? null;
  }

  resetQuestion() {
    this.answers = new Map();
    this.blocked = new Set();
    this.misses = new Map(); // au buzzer : moment de chaque erreur
    this.buzz = null;
    this.reveal = null;
    this.taps = new Map();
  }

  toLobby() {
    this.plan = [];
    this.index = -1;
    this.wagers = new Map();
    this.roundWinner = null;
    this.rules = []; // épreuves dont la règle reste à montrer, dans l'ordre
    this.rule = 0;
    this.told = false;
    this.resetQuestion();
    this.setPhase('lobby');
  }

  newGame({ removePlayers = false } = {}) {
    if (removePlayers) this.players.clear();
    this.banned.clear();
    this.keepScores = false;
    for (const p of this.players.values()) Object.assign(p, { score: 0, prevScore: 0, prevRank: 0, roundPts: 0, result: null, streak: 0, stats: newStats() });
    this.toLobby();
  }

  start() {
    if (this.phase !== 'lobby') return { error: 'La partie est déjà lancée.' };
    const plan = this.buildPlan();
    if (!plan.length) return { error: 'Aucune question disponible : vérifiez les manches et les médias.' };
    this.plan = plan;
    for (const p of this.players.values()) {
      if (!this.keepScores) p.score = 0;
      Object.assign(p, { prevScore: p.score, prevRank: 0, roundPts: 0, result: null, streak: 0, stats: newStats() });
      if (this.settings.mode === 'teams' && p.team === null) p.team = this.smallestTeam(p);
    }
    this.keepScores = false;
    this.index = 0;
    this.enterRound();
    return { ok: true };
  }

  buildPlan() {
    const plan = [];
    const current = new Set(); // questions déjà placées dans cette partie
    const rounds = this.settings.rounds;
    let round = 0;
    rounds.forEach(({ type, count }, r) => {
      const mixed = type === 'mix';
      const list = mixed ? this.mixRound(count, r === rounds.length - 1, current) : this.pick(type, count, current);
      if (!list.length) return;
      const def = mixed ? { ...MIX_ROUND, nom: rounds.length === 1 ? ONE_ROUND : r === rounds.length - 1 ? 'La grande finale' : MIX_NAMES[r % MIX_NAMES.length] } : ROUNDS[type];
      const music = list.filter((x) => x.type === 'blindtest');
      // Une question en or pour quinze questions environ.
      const gold = mixed ? shuffle(list.filter((x) => x.type !== 'finale').slice(2)).slice(0, Math.max(1, Math.round(count / 15))) : [];
      list.forEach((x, i) => {
        const speed = SPEEDS[Math.min(2, Math.floor((music.indexOf(x) * 3) / Math.max(3, music.length)))];
        const q = this.makeQuestion(x.type, ROUNDS[x.type], x.src, i, list.length, round, speed);
        if (gold.includes(x)) Object.assign(q, { gold: true, mult: 2 });
        Object.assign(q, { roundName: def.nom, roundIcon: def.icone, roundRule: def.regle, mixed });
        plan.push(q);
      });
      round++;
    });
    return plan.map((q) => ({ ...q, rounds: round }));
  }

  pool(type) {
    if (type === 'blindtest' || type === 'quizson') return this.media.ready('audio', 'musiques');
    if (type === 'celebrite') return this.media.ready('image', 'celebrites');
    if (type === 'zoom') return this.media.ready('image', 'zooms');
    if (type === 'paroles') return this.content.paroles.filter((q) => this.media.songOf(q));
    return this.content[ROUNDS[type].source];
  }

  pick(type, n, current) {
    return n > 0 ? draw(this.pool(type), n, this.used, current).map((src) => ({ type, src })) : [];
  }

  /** Compose une manche variée ; la dernière se termine par des questions de finale. */
  mixRound(count, last, current) {
    const end = last && count >= 6 ? this.pick('finale', 3, current) : [];
    const n = count - end.length;
    const themes = this.settings.themes;
    const bag = [];
    while (bag.length < n) bag.push(...shuffle(themes.flatMap((t) => Array(MIX[t]).fill(t))));
    const list = [];
    for (const t of themes) list.push(...this.pick(t, bag.slice(0, n).filter((x) => x === t).length, current));
    // Complète les arrondis, et remplace un thème à court de questions.
    for (let left = themes; list.length < n && left.length;) {
      const [t] = shuffle(left);
      const extra = this.pick(t, 1, current);
      if (extra.length) list.push(...extra); else left = left.filter((x) => x !== t);
    }
    return [...spread(list), ...end];
  }

  makeQuestion(type, def, src, i, count, round, speed) {
    const q = {
      qid: uid(), type, kind: def.kind, round, n: i + 1, count, mult: def.mult ?? 1, info: src.info ?? '',
      duration: def.duree ?? this.settings.dureeQcm, text: src.question ?? '', secret: {}, src,
    };
    // Trois mauvaises réponses prises dans le même thème, donc toujours plausibles.
    const among = (good, all) => {
      q.options = shuffle([good, ...shuffle([...new Set(all)].filter((x) => x !== good)).slice(0, 3)]);
      q.secret = { ...q.secret, correct: q.options.indexOf(good), answer: good };
    };
    if (['qcm', 'culture', 'finale'].includes(type)) {
      q.options = shuffle([src.bonne, ...src.mauvaises]);
      q.secret = { correct: q.options.indexOf(src.bonne), answer: src.bonne };
    } else if (type === 'vraifaux') {
      q.options = ['Vrai', 'Faux'];
      q.secret = { correct: src.reponse ? 0 : 1, answer: src.reponse ? 'Vrai' : 'Faux' };
    } else if (type === 'gobelets') {
      q.options = ['Gauche', 'Milieu', 'Droite'];
      q.sled = src.icone;
      const swaps = [];
      const wanted = swapsFor(count > 1 ? i / (count - 1) : 0.5);
      while (swaps.length < wanted) {
        const pair = [[0, 1], [1, 2], [0, 2]][randomInt(3)];
        // Jamais deux fois le même échange : il s'annulerait.
        if (pair.join() !== swaps.at(-1)?.join()) swaps.push(pair);
      }
      q.cups = { start: randomInt(3), swaps };
      const correct = cupsAt(swaps, 1).cups[q.cups.start].x;
      q.secret = { correct, answer: q.options[correct] };
    } else if (type === 'plusmoins') {
      q.options = ['Plus', 'Moins'];
      const show = (n) => `${n.toLocaleString('fr-FR')} ${src.unite ?? ''}`.trim();
      q.repere = show(src.repere);
      q.secret = { correct: src.reponse > src.repere ? 0 : 1, value: src.reponse, answer: show(src.reponse) };
    } else if (type === 'expression') {
      q.text = 'Quelle est cette expression ?';
      q.letters = shuffle([...src.reponse].flatMap((c, k) => (/\p{L}/u.test(c) ? [k] : [])));
      q.secret = { answer: src.reponse };
      q.info = src.sens;
    } else if (type === 'paroles') {
      q.text = src.titre;
      q.start = src.chant;
      q.media = this.media.songOf(src);
      const { notes, coupe, elan } = src;
      q.tune = { notes, coupe, elan };
      q.options = shuffle([src.bonne, ...src.mauvaises]);
      q.secret = { correct: q.options.indexOf(src.bonne), answer: src.bonne, detail: src.artiste, tune: { notes, coupe, elan, bout: src.bout } };
    } else if (type === 'proche') {
      q.annee = !!src.annee;
      q.unit = src.unite ?? '';
      q.secret = { value: src.reponse, answer: `${q.annee ? src.reponse : src.reponse.toLocaleString('fr-FR')} ${q.unit}`.trim() };
    } else if (type === 'blindtest') {
      q.speed = speed;
      q.text = 'Quel est ce morceau ?';
      q.media = src.token;
      q.secret = { answer: src.titre, detail: src.artiste };
    } else if (type === 'celebrite') {
      q.text = 'Qui est-ce ?';
      q.media = src.token;
      q.secret = { credit: src.credit };
      among(src.nom, this.media.items.filter((x) => x.id.startsWith('celebrites') && x.genre === src.genre).map((x) => x.nom));
    } else if (type === 'quizson') {
      const others = this.media.items.filter((x) => x.kind === 'audio');
      const near = others.filter((x) => (x.categorie === 'Noël') === (src.categorie === 'Noël'));
      const who = src.categorie !== 'Dessins animés' && randomInt(2) === 0;
      q.text = who ? 'Qui chante ?' : 'Quel est ce titre ?';
      q.speed = SPEEDS[randomInt(SPEEDS.length)];
      q.media = src.token;
      if (who) among(src.artiste, near.filter((x) => x.categorie !== 'Dessins animés').map((x) => x.artiste)); else among(src.titre, near.map((x) => x.titre));
      q.secret = { ...q.secret, answer: src.titre, detail: src.artiste };
    } else if (type === 'turbo') {
      q.sled = src.icone;
    } else if (type === 'zoom') {
      q.text = 'Qu\'est-ce que c\'est ?';
      q.focus = src.centre;
      q.media = src.token;
      q.secret = { answer: src.nom, credit: src.credit };
    }
    return q;
  }

  enterRound() {
    this.resetQuestion();
    this.wagers = new Map();
    for (const p of this.players.values()) { p.roundPts = 0; p.result = null; }
    this.effect('intro');
    this.setPhase('intro');
  }

  beginQuestion() {
    this.resetQuestion();
    this.wagers = new Map();
    for (const p of this.players.values()) p.result = null;
    return this.enterQuestion();
  }

  /** Avant la toute première question : les règles de toutes les épreuves de la partie, à la suite. */
  tellRules() {
    const wanted = this.told ? [] : this.rulesToTell();
    this.told = true;
    if (!wanted.length) return this.beginQuestion();
    this.rules = wanted;
    this.rule = -1;
    return this.nextRule();
  }

  /** Une manche à thème unique donne déjà sa règle dans sa présentation. */
  rulesToTell() {
    const here = new Set(this.plan.filter((q) => q.mixed).map((q) => q.type));
    return Object.keys(ROUNDS).filter((t) => here.has(t));
  }

  nextRule() {
    if (this.rule >= this.rules.length - 1) return this.beginQuestion();
    this.rule++;
    this.setPhase('explain');
    this.startClock(EXPLAIN * this.pace, () => this.nextRule());
    return this.changed();
  }

  enterQuestion() {
    const { mise } = ROUNDS[this.question.type];
    if (!mise) return this.getReady();
    this.setPhase('wager');
    this.startClock(mise * this.pace, () => this.getReady());
    this.changed();
  }

  getReady() {
    const q = this.question;
    const { lecture } = ROUNDS[q.type];
    if (!lecture) return this.open(); // rien à lire : l'épreuve démarre aussitôt
    this.setPhase('ready');
    // Karaoké : on chante d'abord, on répond quand la musique laisse le blanc.
    this.startClock(q.tune ? songSeconds(q.tune) : lecture * this.pace, () => this.open());
    this.changed();
  }

  open() {
    const q = this.question;
    this.setPhase('question');
    if (q.letters) this.spell(q);
    this.startClock(q.duration, () => { this.effect(q.kind === 'tap' ? 'finish' : 'timeup'); this.doReveal(true); });
    this.changed();
  }

  /** Fait apparaître les lettres une à une : l'écran ne reçoit jamais celles qui sont encore cachées. */
  spell(q) {
    let last = '';
    this.speller = setInterval(() => {
      const now = this.spelled(q);
      if (now.letters + now.hint !== last) { last = now.letters + now.hint; this.changed(); }
    }, 200 * this.timeScale);
  }

  spelled(q) {
    const part = this.elapsedPart();
    const n = Math.floor(q.letters.length * LETTERS.shown * Math.min(1, part / LETTERS.until));
    const seen = new Set(q.letters.slice(0, n));
    return { letters: [...q.secret.answer].map((c, i) => (/\p{L}/u.test(c) && !seen.has(i) ? '_' : c)).join(''), hint: part > LETTERS.hint ? q.info : '' };
  }

  /** Le bouton « Suivant » de l'admin : une seule action à retenir pour dérouler le jeu. */
  next() {
    if (this.paused) this.paused = false;
    switch (this.phase) {
      case 'intro': return this.tellRules();
      case 'explain': return this.nextRule();
      case 'wager': return this.getReady();
      case 'ready': return this.open();
      case 'question': return this.buzz ? undefined : this.doReveal();
      case 'reveal':
        if (this.keepsSuspense()) return this.toPodium();
        this.effect('board');
        return this.setPhase('board');
      case 'board': return this.endsRound() ? this.finishRound() : this.advance();
      case 'roundwin': return this.advance();
      default: return undefined;
    }
  }

  skip() {
    if (this.phase === 'lobby' || this.phase === 'podium') return;
    if (this.phase === 'explain') { this.beginQuestion(); return; }
    if (this.phase === 'intro') {
      // Avant la première question, « Passer » saute toute la manche.
      const { round } = this.question;
      while (this.plan[this.index + 1]?.round === round) this.index++;
    }
    if (['reveal', 'board'].includes(this.phase)) { this.next(); return; }
    this.advance();
  }

  /** Le classement suit chaque réponse, sauf la toute dernière : le podium garde la surprise. */
  keepsSuspense() {
    return this.index === this.plan.length - 1;
  }

  endsRound() {
    return this.plan[this.index + 1]?.round !== this.question.round;
  }

  advance() {
    if (this.index >= this.plan.length - 1) return this.toPodium();
    const { round } = this.question;
    this.index++;
    return this.question.round === round ? this.beginQuestion() : this.enterRound();
  }

  finishRound() {
    const best = (list, value) => list.map((x) => ({ x, v: value(x) })).sort((a, b) => b.v - a.v)[0];
    let win = null;
    if (this.settings.mode === 'teams') {
      const b = best(this.activeTeams(), (t) => Math.round(avg(this.members(t).map((m) => m.roundPts))));
      if (b?.v > 0) win = { name: TEAMS[b.x].nom, avatar: TEAMS[b.x].icone, color: TEAMS[b.x].couleur, pts: b.v };
    } else {
      const b = best([...this.players.values()], (p) => p.roundPts);
      if (b?.v > 0) win = { name: b.x.name, avatar: b.x.avatar, pts: b.v };
    }
    if (!win) return this.advance();
    this.roundWinner = win;
    this.effect('roundwin');
    return this.setPhase('roundwin');
  }

  toPodium() {
    this.resetQuestion();
    this.effect('podium');
    this.setPhase('podium');
  }

  activeTeams() {
    return Array.from({ length: this.settings.teamCount }, (_, t) => t).filter((t) => this.members(t).length);
  }

  /** Secondes écoulées depuis l'ouverture de la question. */
  seconds() {
    return this.elapsedPart() * this.question.duration;
  }

  // ---------- Actions des joueurs ----------

  tap(id, qid, count) {
    const p = this.players.get(id);
    if (!p || this.phase !== 'question' || this.paused || this.question.kind !== 'tap' || this.question.qid !== qid || !Number.isInteger(count)) return false;
    const limit = Math.ceil(this.seconds() * TAPS_PER_SECOND) + 5;
    this.taps.set(id, Math.max(this.taps.get(id) ?? 0, Math.min(limit, count)));
    return true;
  }

  wager(id, qid, percent) {
    const p = this.players.get(id);
    if (!p || this.phase !== 'wager' || this.paused || this.question.qid !== qid || !WAGERS.includes(percent)) return;
    this.wagers.set(id, { percent, amount: Math.floor((p.score * percent) / 100) });
    if (this.everyone((x) => this.wagers.has(x.id))) return this.getReady();
    this.changed();
  }

  answer(id, qid, value) {
    const q = this.question;
    if (!this.players.has(id) || this.phase !== 'question' || this.paused || q.qid !== qid || this.answers.has(id)) return;
    if (q.kind === 'choice') {
      if (!Number.isInteger(value) || value < 0 || value >= q.options.length) return;
    } else if (q.kind !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12) return;
    this.answers.set(id, { value, part: this.elapsedPart() });
    this.effect('answer');
    if (!this.checkComplete()) this.changed();
  }

  press(id, qid) {
    const p = this.players.get(id);
    const q = this.question;
    if (!p || this.phase !== 'question' || this.paused || q.kind !== 'buzzer' || q.qid !== qid) return;
    if (this.buzz || this.isBlocked(p)) return;
    this.buzz = { id, part: this.elapsedPart() };
    this.freeze();
    this.effect('buzz');
    this.changed();
  }

  isBlocked(p) {
    return this.blocked.has(p.id) || (p.team !== null && this.blocked.has(`team-${p.team}`));
  }

  judge(ok) {
    if (this.phase !== 'question' || !this.buzz) return;
    const p = this.players.get(this.buzz.id);
    if (ok) {
      this.answers.set(p.id, { ok: true, part: this.buzz.part });
      this.buzz = null;
      this.effect('good');
      this.doReveal();
      return;
    }
    this.blocked.add(p.id);
    this.misses.set(p.id, this.buzz.part);
    if (p.team !== null) this.blocked.add(`team-${p.team}`);
    this.buzz = null;
    this.effect('bad');
    if (this.checkComplete()) return;
    this.thaw();
    this.changed();
  }

  everyone(test) {
    const waited = [...this.players.values()].filter((p) => this.expected(p));
    return waited.length > 0 && waited.every(test);
  }

  /** Révèle sans attendre la fin du chrono si plus personne ne peut jouer. */
  checkComplete() {
    if (this.phase !== 'question' || this.buzz || this.question.kind === 'tap') return false;
    const done = this.question.kind === 'buzzer' ? (p) => this.isBlocked(p) : (p) => this.answers.has(p.id);
    if (!this.everyone(done)) return false;
    this.doReveal();
    return true;
  }

  // ---------- Points ----------

  doReveal(timeout = false) {
    if (this.phase !== 'question') return;
    const q = this.question;
    const ranks = this.ranking();
    for (const p of this.players.values()) {
      p.prevScore = p.score;
      p.prevRank = ranks.get(p.id);
      p.result = { ok: null, delta: 0 };
    }
    this.prevTeams = this.teamBoard();
    const results = this.results(q);
    this.streaks(q, results);
    for (const [id, r] of results) {
      const p = this.players.get(id);
      const score = Math.max(0, p.score + r.delta);
      p.result = { ok: r.ok, delta: score - p.score, rank: r.rank, streak: r.streak, time: this.timeOf(q, r) };
      if (r.ok !== null && r.ok !== undefined) p.stats[r.ok ? 'good' : 'bad']++;
      if (r.ok && Number.isFinite(p.result.time)) p.stats.best = Math.min(p.stats.best ?? Infinity, p.result.time);
      p.roundPts += score - p.score;
      p.score = score;
    }
    this.reveal = this.summary(q, results, timeout);
    if (!timeout && q.kind !== 'buzzer') this.effect('reveal');
    this.buzz = null;
    this.setPhase('reveal');
  }

  /** Temps de réponse en secondes, là où la rapidité compte. */
  timeOf(q, r) {
    return r.ok && ['choice', 'buzzer'].includes(q.kind) ? Math.round(r.part * q.duration * 10) / 10 : undefined;
  }

  results(q) {
    if (q.kind === 'number') return this.scoreNumbers(q);
    if (q.kind === 'tap') return this.scoreTaps(q);
    return this.scoreOthers(q);
  }

  /** Bonnes réponses d'affilée : la série ne compte que là où il y a une bonne réponse. */
  streaks(q, results) {
    if (!['choice', 'buzzer'].includes(q.kind)) return;
    for (const p of this.players.values()) {
      const r = results.get(p.id);
      // Au buzzer, on ne perd pas sa série parce qu'un autre a été plus rapide.
      if (q.kind === 'buzzer' && !r) continue;
      p.streak = r?.ok ? p.streak + 1 : 0;
      if (r?.ok && p.streak >= 3) Object.assign(r, { streak: p.streak, delta: r.delta + streakBonus(p.streak) });
    }
  }

  scoreTaps(q) {
    const list = [...this.taps].filter(([id, n]) => n > 0 && this.players.has(id)).sort((a, b) => b[1] - a[1]);
    const out = new Map();
    let rank = 0;
    list.forEach(([id, n], i) => {
      if (i === 0 || n !== list[i - 1][1]) rank = i + 1;
      out.set(id, { ok: rank === 1, delta: q.mult * rankPoints(rank), rank });
    });
    return out;
  }

  scoreOthers(q) {
    const out = new Map();
    for (const [id, a] of this.answers) {
      if (q.kind === 'buzzer') { out.set(id, { ok: true, delta: answerPoints(true, a.part, q.mult), part: a.part }); continue; }
      const ok = a.value === q.secret.correct;
      const stake = this.wagers.get(id)?.amount ?? 0;
      out.set(id, { ok, delta: answerPoints(ok, a.part, q.mult) + (ok ? stake : -stake), part: a.part });
    }
    // Finale : ne pas répondre fait perdre la mise, sinon miser serait sans risque.
    for (const [id, w] of this.wagers) if (!out.has(id) && w.amount && this.players.has(id)) out.set(id, { ok: false, delta: -w.amount, part: 1 });
    if (q.kind === 'buzzer') for (const [id, part] of this.misses) if (this.players.has(id)) out.set(id, { ok: false, delta: answerPoints(false, part), part });
    return out;
  }

  scoreNumbers(q) {
    const list = [...this.answers].map(([id, a]) => ({ id, gap: Math.abs(a.value - q.secret.value) })).sort((a, b) => a.gap - b.gap);
    const out = new Map();
    let rank = 0;
    list.forEach((e, i) => {
      if (i === 0 || e.gap !== list[i - 1].gap) rank = i + 1;
      out.set(e.id, { ok: rank === 1, delta: q.mult * rankPoints(rank), rank });
    });
    return out;
  }

  summary(q, results, timeout) {
    const who = (id) => { const p = this.players.get(id); return { pid: p.pid, name: p.name, avatar: p.avatar, team: p.team, delta: p.result.delta, time: p.result.time }; };
    const good = [...results].filter(([, r]) => r.ok).sort((a, b) => (a[1].part ?? 0) - (b[1].part ?? 0));
    const r = { ...q.secret, info: q.info, timeout, good: good.length, answered: this.answers.size, winner: good[0] ? who(good[0][0]) : null };
    if (good[0]) this.players.get(good[0][0]).result.first = q.kind === 'choice';
    if (q.kind === 'choice') r.next = good.slice(1, 3).map(([id]) => who(id));
    if (q.type === 'blindtest' || q.type === 'quizson') Object.assign(r, this.media.extras(q.src));
    if (q.kind === 'tap') {
      r.race = Object.fromEntries([...this.taps].filter(([id]) => this.players.has(id)).map(([id, n]) => [this.players.get(id).pid, n]));
      r.answer = r.winner?.name ?? 'Personne n\'a couru';
    }
    if (r.winner && results.get(good[0]?.[0])?.streak) r.winner.streak = results.get(good[0][0]).streak;
    if (q.kind === 'choice') r.counts = q.options.map((_, i) => [...this.answers.values()].filter((a) => a.value === i).length);
    if (q.kind === 'number') {
      r.closest = [...results].sort((a, b) => a[1].rank - b[1].rank).slice(0, 5)
        .map(([id, x]) => ({ ...who(id), rank: x.rank, value: this.answers.get(id).value }));
    }
    return r;
  }

  /** Rang de chaque joueur ; les ex æquo partagent la même place. */
  ranking() {
    const list = [...this.players.values()].sort((a, b) => b.score - a.score);
    const ranks = new Map();
    list.forEach((p, i) => ranks.set(p.id, i && list[i - 1].score === p.score ? ranks.get(list[i - 1].id) : i + 1));
    return ranks;
  }

  teamBoard() {
    if (this.settings.mode !== 'teams') return [];
    const list = this.activeTeams()
      .map((t) => ({ team: t, score: Math.round(avg(this.members(t).map((m) => m.score))) }))
      .sort((a, b) => b.score - a.score);
    list.forEach((t, i) => { t.rank = i && list[i - 1].score === t.score ? list[i - 1].rank : i + 1; });
    return list;
  }

  changed() {
    this.onChange();
  }
}

/** Mélange en évitant deux thèmes identiques à la suite. */
function spread(list) {
  const groups = new Map();
  for (const x of shuffle(list)) groups.set(x.type, [...(groups.get(x.type) ?? []), x]);
  const out = [];
  while (out.length < list.length) {
    const prev = out.at(-1)?.type;
    const open = [...groups.values()].filter((g) => g.length);
    const other = open.filter((g) => g[0].type !== prev);
    const from = other.length ? other : open;
    // Le thème le plus fourni passe en priorité dès qu'il risque de se retrouver seul.
    const left = list.length - out.length;
    const urgent = from.find((g) => g.length * 2 > left);
    // Sinon, tirage proportionnel à ce qu'il reste.
    const bag = shuffle(from.flatMap((g) => g.map(() => g)));
    out.push((urgent ?? bag[0]).pop());
  }
  return out;
}

const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);
