// Ce que chaque page a le droit de voir. La réponse (question.secret) ne sort d'ici
// que pour l'admin, ou pour tous une fois la question révélée.
import { answerPoints, MIX, MIX_ROUND, ROUNDS, TEAMS, WAGERS } from './rounds.js';

const REVEALED = new Set(['reveal']);
const IN_QUESTION = new Set(['wager', 'ready', 'question', 'reveal']);

function base(g) {
  const q = g.question;
  return {
    phase: g.phase, step: g.step, paused: g.paused, clock: g.clockView(), mode: g.settings.mode,
    teams: g.settings.mode === 'teams' ? TEAMS.slice(0, g.settings.teamCount) : [],
    teamAssign: g.settings.teamAssign,
    round: q && g.phase !== 'podium' ? roundView(q, g) : null,
  };
}

function roundView(q, g) {
  const type = g.phase === 'explain' ? g.rules[g.rule] : q.type;
  const { nom, icone, kind, consigne, etapes } = ROUNDS[type];
  return {
    ...(g.phase === 'explain' && { rule: g.rule + 1, rules: g.rules.length }),
    ...(g.showsGuide() && { guide: true }),
    type, kind, theme: nom, themeIcon: icone, consigne, etapes, nom: q.roundName, icone: q.roundIcon, regle: q.roundRule, mixed: q.mixed,
    themes: [...new Set(g.plan.filter((x) => x.round === q.round).map((x) => x.type))].map((t) => ({ type: t, nom: ROUNDS[t].nom, icone: ROUNDS[t].icone })),
    n: q.round + 1, total: q.rounds, q: q.n, count: q.count, index: g.index + 1, all: g.plan.length,
  };
}

/** L'énoncé va au grand écran et à l'animateur ; les téléphones ne reçoivent que de quoi répondre. */
const statement = (q) => Object.fromEntries(['text', 'focus', 'speed', 'repere', 'start', 'media'].filter((k) => q[k]).map((k) => [k, q[k]]));

function questionView(q, { withOptions }) {
  const v = { qid: q.qid, type: q.type, kind: q.kind, mult: q.mult };
  if (q.options) v.options = withOptions ? q.options : null;
  if (q.unit) v.unit = q.unit;
  if (q.annee) v.annee = true;
  if (q.sled) v.sled = q.sled;
  return v;
}

const buzzView = (g) => {
  const p = g.buzz && g.players.get(g.buzz.id);
  return p ? { pid: p.pid, name: p.name, avatar: p.avatar, team: p.team } : null;
};

export function playerView(g, id) {
  const p = g.players.get(id);
  const v = base(g);
  if (!p) return { ...v, me: null };
  const ranks = g.ranking();
  const team = g.teamBoard().find((t) => t.team === p.team);
  v.me = {
    name: p.name, avatar: p.avatar, team: p.team, score: p.score, rank: ranks.get(id), players: g.players.size,
    teamScore: team?.score, teamRank: team?.rank,
  };
  if (!IN_QUESTION.has(g.phase)) {
    v.last = p.result;
    if (g.phase === 'board') {
      const ahead = [...g.players.values()].filter((x) => x.score > p.score).sort((a, b) => a.score - b.score)[0];
      if (ahead) v.ahead = { name: ahead.name, avatar: ahead.avatar, gap: ahead.score - p.score };
    }
    return v;
  }
  const q = g.question;
  if (g.phase !== 'wager') v.question = questionView(q, { withOptions: g.phase !== 'ready' });
  else v.question = { qid: q.qid };
  if (g.phase === 'wager') v.wagers = WAGERS.map((percent) => ({ percent, amount: Math.floor((p.score * percent) / 100) }));
  v.wager = g.wagers.get(id) ?? null;
  const a = g.answers.get(id);
  v.answer = a ? { value: a.value } : null;
  v.buzz = buzzView(g);
  if (v.buzz) v.buzz.mine = g.buzz.id === id;
  v.blocked = g.isBlocked(p);
  if (REVEALED.has(g.phase)) {
    v.result = p.result;
    v.reveal = { answer: g.reveal.answer, detail: g.reveal.detail, correct: g.reveal.correct };
  }
  return v;
}

export function boardRows(g) {
  const ranks = g.ranking();
  return [...g.players.values()]
    .map((p) => ({ pid: p.pid, name: p.name, avatar: p.avatar, team: p.team, score: p.score, prevScore: p.prevScore, prevRank: p.prevRank, rank: ranks.get(p.id), delta: p.result?.delta ?? 0 }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'fr'));
}

/** Dès qu'un joueur répond, ce qu'il a mis en jeu ; après un buzz raté, ce qu'il a perdu. Rien ici ne dit si la réponse est bonne. */
function stakeOf(g, p) {
  const q = g.question;
  if (g.phase !== 'question') return null;
  if (g.misses.has(p.id)) return { lose: answerPoints(false, g.misses.get(p.id)) };
  const a = q.kind === 'choice' && g.answers.get(p.id);
  return a ? { win: answerPoints(true, a.part, q.mult), lose: answerPoints(false, a.part) } : null;
}

export function screenView(g) {
  const v = base(g);
  v.fx = g.fx;
  v.sons = g.settings.sons;
  v.players = [...g.players.values()].map((p) => ({
    pid: p.pid, name: p.name, avatar: p.avatar, team: p.team, on: p.sockets.size > 0,
    done: g.phase === 'wager' ? g.wagers.has(p.id) : g.answers.has(p.id), blocked: g.isBlocked(p),
    ...stakeOf(g, p),
    ...(g.phase === 'reveal' && {
      ok: p.result?.ok ?? null, delta: p.result?.delta ?? 0, rank: p.result?.rank, time: p.result?.time,
      guess: g.question.kind === 'number' ? g.answers.get(p.id)?.value : undefined,
    }),
  }));
  v.preload = g.plan.slice(Math.max(0, g.index), g.index + 6).filter((q) => q.media).map((q) => q.media);
  // La prochaine photo floue se prépare pendant le classement ou les règles.
  const next = g.plan[g.index + (g.phase === 'board' ? 1 : 0)];
  if (next?.type === 'celebrite') v.blur = next.media;
  // Le clip et la pochette se chargent pendant la question, sous un nom opaque ; ils ne sont montrés qu'à la révélation.
  if (['blindtest', 'quizson'].includes(g.question?.type) && IN_QUESTION.has(g.phase)) v.soon = g.media.extras(g.question.src);
  // Les clips des deux morceaux suivants aussi : un clip n'est montré qu'une fois entièrement chargé, il ne peut donc plus se figer.
  v.ahead = g.plan.slice(Math.max(0, g.index + 1)).filter((x) => ['blindtest', 'quizson'].includes(x.type)).slice(0, 2).map((x) => g.media.extras(x.src));
  if (IN_QUESTION.has(g.phase)) {
    const q = g.question;
    if (g.phase !== 'wager') {
      v.question = { ...questionView(q, { withOptions: g.phase !== 'ready' }), ...statement(q) };
      if (q.cups) v.question.cups = q.cups;
      if (q.tune) v.question.tune = q.tune;
      if (q.letters && g.phase === 'question') Object.assign(v.question, g.spelled(q));
    }
    v.buzz = buzzView(g);
    if (REVEALED.has(g.phase)) v.reveal = g.reveal;
  }
  if (g.phase === 'board' || g.phase === 'podium') {
    v.board = boardRows(g);
    if (g.phase === 'podium') v.board = v.board.map((r) => ({ ...r, ...g.byPid(r.pid).stats }));
    v.teamBoard = g.teamBoard().map((t) => {
      const prev = g.prevTeams?.find((x) => x.team === t.team);
      return { ...t, prevScore: prev?.score ?? t.score, prevRank: prev?.rank ?? t.rank };
    });
  }
  if (g.phase === 'board' && g.question.kind !== 'tap') {
    v.recap = g.reveal.answer;
    if (g.reveal.winner?.time !== undefined) v.fastest = g.reveal.winner;
  }
  if (g.phase === 'roundwin') v.winner = g.roundWinner;
  return v;
}

export function adminView(g, extra) {
  const q = g.question;
  const v = { ...base(g), ...extra, settings: g.settings, mixThemes: Object.keys(MIX), roundTypes: Object.fromEntries([['mix', { nom: MIX_ROUND.nom, icone: MIX_ROUND.icone }], ...(Object.entries(ROUNDS).map(([k, r]) => [k, { nom: r.nom, icone: r.icone }]))]) };
  v.players = boardRows(g).map((r) => {
    const p = g.byPid(r.pid);
    const a = g.answers.get(p.id);
    return {
      ...r, id: p.id, on: p.sockets.size > 0, blocked: g.isBlocked(p), answered: !!a,
      answer: a && q ? (q.options ? q.options[a.value] : a.value) : undefined, wager: g.wagers.get(p.id)?.percent,
    };
  });
  v.teamBoard = g.teamBoard();
  v.buzz = buzzView(g);
  if (q && g.phase !== 'podium') v.question = { ...questionView(q, { withOptions: true }), ...statement(q), info: q.info, ...q.secret };
  return v;
}
