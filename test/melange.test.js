// Composition des parties : 5 manches de 15 questions, toutes différentes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { loadContent } from '../server/content.js';
import { Game } from '../server/game.js';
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
      assert.ok(new Set(list.map((q) => q.type)).size >= 8, 'manche variée');
      assert.ok(list.filter((q) => q.kind === 'buzzer').length <= 3, 'le buzzer reste minoritaire');
      for (let i = 1; i < 12; i++) assert.notEqual(list[i].type, list[i - 1].type, 'deux thèmes identiques à la suite');
    }
  }
});

test('la deuxième partie pose d\'autres questions', () => {
  const g = make();
  const a = new Set(g.buildPlan().map((q) => q.src.id));
  const again = g.buildPlan().filter((q) => a.has(q.src.id));
  // Les musiques servent à trois jeux : elles seules peuvent revenir d'une partie à l'autre.
  assert.deepEqual(again.filter((q) => !q.src.id.startsWith('musiques')).map((q) => q.src.id), []);
});

test('thèmes décochés ou médias absents : la manche reste complète', () => {
  const g = make();
  g.configure({ themes: ['qcm', 'emojis', 'vraifaux'] });
  assert.equal(g.buildPlan().length, 75);
  const h = make();
  h.media.items.forEach((m) => { m.status = 'error'; });
  const plan = h.buildPlan();
  assert.ok(plan.length > 60 && plan.every((q) => !q.media));
});
