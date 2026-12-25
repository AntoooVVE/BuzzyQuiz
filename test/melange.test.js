// Composition des parties : 5 manches de 15 questions, toutes différentes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadContent } from '../server/content.js';
import { Game } from '../server/game.js';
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

test('75 questions variées, sans doublon, finale à la fin', () => {
  for (let k = 0; k < 40; k++) {
    const plan = make().buildPlan();
    assert.equal(plan.length, 75);
    assert.equal(new Set(plan.map((q) => q.src.id)).size, 75);
    assert.deepEqual(plan.slice(-3).map((q) => q.type), ['finale', 'finale', 'finale']);
    for (let r = 0; r < 5; r++) {
      const list = plan.filter((q) => q.round === r);
      assert.equal(list.length, 15);
      assert.equal(list.filter((q) => q.gold).length, 1);
      assert.ok(new Set(list.map((q) => q.type)).size >= (r === 4 ? 8 : 13), 'manche variée');
      assert.ok(list.filter((q) => q.kind === 'buzzer').length <= 3, 'le buzzer reste minoritaire');
      for (let i = 1; i < 12; i++) assert.notEqual(list[i].type, list[i - 1].type, 'deux thèmes identiques à la suite');
    }
  }
});

test('la deuxième partie pose d\'autres questions', () => {
  const g = make();
  const a = new Set(g.buildPlan().map((q) => q.src.id));
  const again = g.buildPlan().filter((q) => a.has(q.src.id));
  // Les musiques servent à deux jeux : elles seules peuvent revenir d'une partie à l'autre.
  assert.deepEqual(again.filter((q) => !q.src.id.startsWith('musiques')).map((q) => q.src.id), []);
});

test('la règle d\'un jeu n\'est montrée qu\'à sa première apparition, le classement après chaque réponse', () => {
  const g = make();
  g.join('joueur-un', { name: 'A' });
  g.settings.auto = false;
  g.start();
  const seen = []; let boards = 0;
  for (let k = 0; k < 900 && g.phase !== 'podium'; k++) {
    if (g.phase === 'explain') seen.push(g.question.type);
    if (g.phase === 'board') boards++;
    g.next();
  }
  g.stopClock();
  assert.equal(g.phase, 'podium');
  assert.equal(seen.length, new Set(g.plan.map((q) => q.type)).size);
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(boards, 74, 'toutes les questions sauf la dernière, suivie du podium');
});

test('gobelets : la bonne réponse suit vraiment les échanges', () => {
  const g = make();
  for (let k = 0; k < 200; k++) {
    const q = g.makeQuestion('gobelets', ROUNDS.gobelets, content.gobelets[0], 0, 1, k % 5);
    let at = q.cups.start;
    for (const [a, b] of q.cups.swaps) at = at === a ? b : at === b ? a : at;
    assert.equal(q.secret.correct, at);
  }
});

test('expression : l\'écran ne reçoit que les lettres déjà sorties', () => {
  const g = make();
  g.configure({ rounds: [{ type: 'expression', count: 1 }] });
  g.join('joueur-un', { name: 'A' });
  g.start(); g.next(); g.next();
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

test('paroles : chaque air est lisible', () => {
  for (const p of content.paroles) for (const a of [p.air, p.airFin]) if (a) for (const n of a.split(' ')) assert.match(n, /^[A-G][,']?(:[\d.]+)?$/);
});

test('thèmes décochés ou médias absents : la manche reste complète', () => {
  const g = make();
  g.configure({ themes: ['qcm', 'zoom', 'vraifaux'] });
  assert.equal(g.buildPlan().length, 75);
  const h = make();
  h.media.items.forEach((m) => { m.status = 'error'; });
  const plan = h.buildPlan();
  assert.ok(plan.length > 60 && plan.every((q) => !q.media));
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
