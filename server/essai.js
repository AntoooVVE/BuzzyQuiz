// Partie d'essai de la page /test : un seul mini-jeu à la fois, avec des robots pour adversaires.
// Elle est totalement séparée de la vraie partie.
import { Game } from './game.js';
import { ROUNDS, SPEEDS, WAGERS } from './rounds.js';

const ROBOTS = [['Mamie', '👵'], ['Tonton', '🦌'], ['Léa', '🦊'], ['Hugo', '⛄'], ['Papi', '🎅'], ['Zoé', '🍪']]
  .map(([name, avatar], i) => ({ id: `robot-essai-${i}`, name, avatar }));
const TICK = 150;
const between = (a, b) => a + Math.random() * (b - a);
const oneOf = (list) => list[Math.floor(Math.random() * list.length)];

export class Essai extends Game {
  constructor(opts) {
    super(opts);
    this.settings.auto = false;
    this.options = { vitesse: 0, scene: 'robot', robots: true };
    this.watched = () => false; // branché par le réseau : quelqu'un regarde-t-il la page ?
    this.onRace = () => {};
    this.moves = new Map();
    this.seat();
    setInterval(() => { if (this.watched()) this.play(); }, TICK).unref();
  }

  seat() {
    for (const r of ROBOTS) {
      if (!this.players.has(r.id)) this.join(r.id, r);
      this.players.get(r.id).sockets.add('robot');
    }
  }

  isRobot(id) { return id.startsWith('robot-essai-'); }

  /** Lance directement la question d'un mini-jeu. « encore » reprend la même. */
  launch({ type, vitesse, scene, robots, encore } = {}) {
    if (typeof type !== 'string' || !Object.hasOwn(ROUNDS, type)) return { error: 'Mini-jeu inconnu.' };
    const again = encore && this.last?.type === type ? this.last : null;
    this.options = { vitesse: SPEEDS.includes(vitesse) ? vitesse : 0, scene: scene === 'moi' ? 'moi' : 'robot', robots: robots !== false, again };
    this.newGame();
    this.seat();
    this.configure({ mode: 'solo', rounds: [{ type, count: 1 }] });
    const r = this.start();
    if (r.error) return { error: 'Les musiques et les photos se préparent encore. Réessaie dans un instant.' };
    this.last = this.question;
    // Des scores de départ, pour que les mises et le classement aient un sens.
    for (const p of this.players.values()) p.score = p.prevScore = 1000 + Math.floor(Math.random() * 20) * 100;
    this.next();
    return { ok: true };
  }

  pool(type) {
    return this.options.again ? [this.options.again.src] : super.pool(type);
  }

  makeQuestion(...args) {
    const q = super.makeQuestion(...args);
    if (q.speed) q.speed = this.options.vitesse || this.options.again?.speed || oneOf(SPEEDS);
    return q;
  }

  /** La règle est montrée à chaque essai, sauf quand on rejoue la même question. */
  needsRule() { return !this.options.again; }

  /** Un essai enchaîne la réponse et le classement, puis attend. */
  autoplays(phase) { return phase === 'reveal'; }

  keepsSuspense() { return false; }

  /** Monte sur scène le testeur ou un robot, selon le réglage. */
  castActor() {
    const wanted = [...this.players.values()].filter((p) => this.expected(p) && !this.passed.has(p.id) && p.id !== this.actor
      && this.isRobot(p.id) === (this.options.scene === 'robot'));
    if (!wanted.length) { super.castActor(); return; }
    this.actor = oneOf(wanted).id;
  }

  robotBuzz() {
    const free = ROBOTS.filter((r) => this.players.has(r.id) && !this.isBlocked(this.players.get(r.id)));
    if (free.length) this.press(oneOf(free).id, this.question?.qid);
  }

  // ---------- Robots ----------

  play() {
    if (!this.options.robots || this.paused || !['wager', 'question'].includes(this.phase)) return;
    const q = this.question;
    const { step } = this;
    if (this.moves.step !== step) {
      this.moves = new Map(ROBOTS.map((r) => [r.id, { at: this.phase === 'wager' ? between(0.1, 0.4) : between(0.15, 0.7), taps: 0, pace: between(0.5, 1.4) }]));
      this.moves.step = step;
    }
    let ran = false;
    for (const [id, m] of this.moves) {
      if (this.step !== step) return; // la dernière réponse a fait avancer le jeu
      if (!this.players.has(id)) continue;
      if (this.phase === 'question' && q.kind === 'tap') {
        m.taps += Math.random() * 2 * m.pace;
        ran = this.tap(id, q.qid, Math.floor(m.taps)) || ran;
      } else if (this.elapsedPart() > m.at) {
        if (this.phase === 'wager') { if (!this.wagers.has(id)) this.wager(id, q.qid, oneOf(WAGERS)); } else if (!this.answers.has(id)) this.answer(id, q.qid, this.guess(q));
      }
    }
    if (ran) this.onRace();
  }

  guess(q) {
    if (q.kind === 'number') return Math.round(q.secret.value * (q.annee ? between(0.99, 1.01) : between(0.6, 1.5)));
    if (Number.isInteger(q.secret.correct) && Math.random() < 0.6) return q.secret.correct;
    return Math.floor(Math.random() * (q.options?.length ?? 1));
  }
}
