// La page de test : partie séparée, chaque mini-jeu se lance, et les courbes n'ont pas de palier.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { io } from 'socket.io-client';
import { blurAt, played, speedAt } from '../public/js/progression.js';
import { ROUNDS } from '../server/rounds.js';
import { CODE, Client, party, startServer, wait } from './outils/client.js';

let server; let real; let admin; let me;
before(async () => {
  server = await startServer({ scale: 0.06 });
  real = await party(server, 2);
  const url = `${server.url}/essai`;
  admin = await new Client(url, 'admin').open();
  me = await new Client(url, 'player', { name: 'Toi' }).open();
});
after(() => { admin.socket.disconnect(); me.socket.disconnect(); server.stop(); });

test('la page de test exige le code, et la vraie partie n\'a pas ses commandes', async () => {
  const s = io(`${server.url}/essai`, { forceNew: true, transports: ['websocket'] });
  await new Promise((r) => { s.once('connect', r); });
  assert.equal((await s.emitWithAck('admin:login', { code: `${CODE}x` })).ok, false);
  assert.ok((await s.emitWithAck('admin:essai', { type: 'qcm' })).error);
  s.disconnect();
  await assert.rejects(real.admin.socket.timeout(300).emitWithAck('admin:essai', { type: 'qcm' }));
});

test('chaque mini-jeu se lance et va jusqu\'à la réponse sans toucher à la vraie partie', async () => {
  for (const type of Object.keys(ROUNDS)) {
    assert.deepEqual(await admin.ask('admin:essai', { type }), { ok: true }, type);
    await admin.until((s) => s.phase === 'question' && s.question.type === type, type);
    await admin.phase('reveal');
  }
  await wait(50);
  assert.equal(real.admin.state.phase, 'lobby');
  assert.equal(real.admin.state.players.length, 2);
  assert.deepEqual(server.errors(), []);
});

test('réglages : vitesse choisie, même question, testeur sur scène, buzz d\'un robot', async () => {
  await admin.ask('admin:essai', { type: 'blindtest', vitesse: 0.5 });
  const { question: a } = await admin.phase('question');
  assert.equal(a.speed, 0.5);
  await admin.ask('admin:robotBuzz');
  await admin.until((s) => s.buzz, 'buzz');
  await admin.ask('admin:essai', { type: 'blindtest', encore: true });
  const { question: b } = await admin.until((s) => s.question?.qid !== a.qid && s.phase === 'question', 'même question');
  assert.equal(b.answer, a.answer);
  assert.equal(b.speed, 0.5);
  await admin.ask('admin:essai', { type: 'mime', scene: 'moi' });
  assert.ok((await me.until((s) => s.actor, 'acteur')).actor.mine);
});

test('vitesse et flou évoluent en continu jusqu\'à la normale', () => {
  for (const from of [0.5, 2]) {
    assert.equal(speedAt(from, 1), from);
    assert.equal(speedAt(from, 0.2), 1);
    for (let p = 1; p > 0; p -= 0.01) {
      const d = (speedAt(from, p - 0.01) - speedAt(from, p)) * (from < 1 ? 1 : -1);
      assert.ok(d >= 0 && d < 0.02);
    }
  }
  assert.ok(Math.abs(played(1, 0) - 1) < 1e-9);
  assert.equal(blurAt(0), 0);
  for (let p = 1; p > 0.01; p -= 0.01) assert.ok(blurAt(p) > blurAt(p - 0.01) && blurAt(p) - blurAt(p - 0.01) < 0.003);
});
