// Composition des parties : une manche de 50 questions, toutes différentes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadContent } from '../server/content.js';
import { Game } from '../server/game.js';
import { songBack, songSeconds, words } from '../public/js/chant.js';
import { ROUNDS } from '../server/rounds.js';
import { adminView, playerView, screenView } from '../server/views.js';
import { Media } from '../server/media.js';

const { content, problems } = loadContent();
const make = () => {
  const media = new Media(content, { dir: fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-')) });
  media.fake();
  return new Game({ content, media });
};

test('aucune question mal écrite', () => assert.deepEqual(problems, []));

test('50 questions variées, sans doublon, finale à la fin', () => {
  for (let k = 0; k < 40; k++) {
    const plan = make().buildPlan();
    assert.equal(plan.length, 50);
    assert.equal(new Set(plan.map((q) => q.src.id)).size, 50);
    assert.deepEqual(plan.slice(-3).map((q) => q.type), ['finale', 'finale', 'finale']);
    const hard = plan.filter((q) => q.type === 'difficile');
    assert.ok(hard.length >= 4 && hard.length <= 8, `${hard.length} questions difficiles`);
    assert.ok(plan.every((q) => q.mult === (['difficile', 'finale'].includes(q.type) ? 2 : 1)), 'seules les difficiles et la finale comptent double');
    assert.equal(new Set(plan.map((q) => q.type)).size, 15, 'tous les jeux sortent');
    assert.ok(plan.filter((q) => q.kind === 'buzzer').length <= 11, 'le buzzer reste minoritaire');
    for (let i = 1; i < 47; i++) assert.notEqual(plan[i].type, plan[i - 1].type, 'deux thèmes identiques à la suite');
  }
});

test('la deuxième partie pose d\'autres questions', () => {
  const g = make();
  const a = new Set(g.buildPlan().map((q) => q.src.id));
  const again = g.buildPlan().filter((q) => a.has(q.src.id));
  // Les musiques servent à deux jeux : elles seules peuvent revenir d'une partie à l'autre.
  assert.deepEqual(again.filter((q) => !q.src.id.startsWith('musiques')).map((q) => q.src.id), []);
});

test('toutes les règles s\'enchaînent avant la première question, puis plus jamais ; le classement suit chaque réponse', () => {
  const g = make();
  g.join('joueur-un', { name: 'A' });
  g.settings.auto = false;
  g.start();
  assert.equal(g.phase, 'intro');
  assert.ok(screenView(g).round.guide && playerView(g, 'joueur-un').round.guide, 'le jeu et les points sont expliqués d\'abord, partout');
  assert.equal(g.autoDelay(), 15);
  const seen = []; let boards = 0;
  for (let k = 0; k < 900 && g.phase !== 'podium'; k++) {
    if (g.phase === 'explain') {
      assert.equal(g.index, 0);
      assert.equal(boards, 0);
      assert.equal(g.clock.total, 8000);
      assert.equal(playerView(g, 'joueur-un').round.type, screenView(g).round.type);
      seen.push(screenView(g).round.type);
    }
    if (g.phase === 'board') boards++;
    g.next();
  }
  g.stopClock();
  assert.equal(g.phase, 'podium');
  assert.equal(seen.length, new Set(g.plan.map((q) => q.type)).size);
  assert.equal(new Set(seen).size, seen.length);
  assert.deepEqual(new Set(seen), new Set(g.plan.map((q) => q.type)));
  assert.equal(boards, 49, 'toutes les questions sauf la dernière, suivie du podium');
});

test('gobelets : la bonne réponse suit vraiment les échanges', () => {
  const g = make();
  for (let k = 0; k < 200; k++) {
    const q = g.makeQuestion('gobelets', ROUNDS.gobelets, content.gobelets[0], 0, 50, k % 50);
    let at = q.cups.start;
    for (const [a, b] of q.cups.swaps) at = at === a ? b : at === b ? a : at;
    assert.equal(q.secret.correct, at);
  }
});

test('expression : l\'écran ne reçoit que les lettres déjà sorties', () => {
  const g = make();
  g.configure({ rounds: [{ type: 'expression', count: 1 }] });
  g.join('joueur-un', { name: 'A' });
  g.start(); g.next();
  assert.equal(g.phase, 'question', 'rien à lire : l\'épreuve démarre tout de suite');
  const full = g.question.secret.answer;
  const { letters, hint } = screenView(g).question;
  assert.equal(letters.length, full.length);
  assert.ok(!/\p{L}/u.test(letters));
  assert.equal(hint, '');
  assert.ok(!JSON.stringify(screenView(g)).includes(full) && !JSON.stringify(playerView(g, 'joueur-un')).includes(full));
  g.freeze(); g.clock.left = g.clock.total * 0.3;
  const later = screenView(g).question;
  assert.ok(later.letters.includes('_') && /\p{L}/u.test(later.letters) && later.hint);
  g.toLobby();
});

test('karaoké : une syllabe par instant, dans l\'ordre, avant le blanc, dans un vrai enregistrement', () => {
  assert.ok(content.paroles.length > 30);
  const g = make();
  for (const p of content.paroles) {
    assert.equal(words(p.chant).flat().length, p.notes.length, p.chant);
    assert.ok(p.notes.at(-1) < p.coupe && p.coupe < p.bout && p.bout <= 30.5, p.chant);
    const long = songSeconds({ notes: p.notes, coupe: p.coupe });
    assert.ok(long > 2 && long < 16, `${p.chant} : ${long}`);
    assert.ok(songBack({ notes: p.notes, coupe: p.coupe }) < p.coupe);
    assert.ok(g.media.songOf(p));
  }
  g.media.songs[0].status = 'error';
  assert.ok(g.pool('paroles').length < content.paroles.length, 'une chanson absente ne sort jamais');
});

test('points en jeu : visibles dès la réponse, sans dire si elle est juste', () => {
  const g = make();
  g.configure({ rounds: [{ type: 'vraifaux', count: 1 }] });
  for (const id of ['joueur-un', 'joueur-deux', 'joueur-trois']) g.join(id, { name: id });
  g.start(); g.next(); while (g.phase !== 'question') g.next();
  const { correct } = g.question.secret;
  g.answer('joueur-un', g.question.qid, correct);
  g.answer('joueur-deux', g.question.qid, 1 - correct);
  const [a, b, c] = screenView(g).players;
  assert.ok(a.win > 900 && a.lose < -290 && b.win > 900 && b.lose < -290);
  assert.ok(!('win' in c) && !('ok' in a) && !('delta' in a));
  g.toLobby();
});

test('thèmes décochés ou médias absents : la manche reste complète', () => {
  const g = make();
  g.configure({ themes: ['qcm', 'zoom', 'vraifaux'] });
  assert.equal(g.buildPlan().length, 50);
  const h = make();
  [...h.media.items, ...h.media.songs].forEach((m) => { m.status = 'error'; });
  const plan = h.buildPlan();
  assert.ok(plan.length === 50 && plan.every((q) => !q.media));
});

test('énoncé : complet sur le grand écran, jamais sur les téléphones', () => {
  for (const type of ['qcm', 'plusmoins', 'paroles', 'proche', 'gobelets', 'vraifaux']) {
    const g = make();
    g.configure({ rounds: [{ type, count: 1 }] });
    g.join('joueur-un', { name: 'A' });
    g.start(); g.next();
    while (g.phase === 'explain') g.next();
    for (const phase of ['ready', 'question']) {
      assert.equal(g.phase, phase);
      const big = screenView(g).question; const small = playerView(g, 'joueur-un').question;
      assert.equal(big.text, g.question.text);
      assert.equal(adminView(g, {}).question.text, g.question.text);
      for (const k of ['text', 'repere', 'start']) assert.ok(!(k in small), `${type} ${phase} ${k}`);
      if (phase === 'question') { assert.deepEqual(small.options, g.question.options); assert.deepEqual(big.options, g.question.options); g.toLobby(); } else g.next();
    }
  }
});
