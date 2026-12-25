// Les jeux d'ambiance : mime, course et séries.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { party, startServer, wait } from './outils/client.js';

let server; let admin; let screen; let players;
before(async () => { server = await startServer(); ({ admin, screen, players } = await party(server, 6)); });
after(() => server.stop());
const go = async (type, count = 1) => {
  await admin.admin('newGame'); await admin.phase('lobby');
  await admin.admin('configure', { mode: 'solo', rounds: [{ type, count }] });
  await admin.admin('start'); await admin.phase('intro');
};
const row = (s, p) => s.players.find((x) => x.name === p.name);

test('mime : le mot reste secret, le mime ne répond pas, il gagne si on trouve', async () => {
  await go('mime');
  await admin.admin('next'); await admin.phase('ready');
  await wait(50);
  const actor = players.find((p) => p.state.actor?.mine);
  assert.ok(actor.state.word);
  await admin.toQuestion(); await wait(50);
  for (const c of [screen, ...players.filter((p) => p !== actor)]) assert.ok(!c.seen.some((s) => s.word || s.question?.word || s.phase !== 'reveal' && JSON.stringify(s).includes('"correct"')));
  const { question: q } = admin.state;
  assert.equal(q.options[q.correct], actor.state.word);
  await actor.ask('answer', { qid: q.qid, value: q.correct });
  assert.equal(admin.state.phase, 'question');
  const others = players.filter((p) => p !== actor);
  await Promise.all(others.map((p, i) => p.ask('answer', { qid: q.qid, value: i ? q.correct : (q.correct + 1) % 4 })));
  const s = await admin.phase('reveal');
  assert.equal(row(s, actor).score, 800);
  assert.equal((await screen.phase('reveal')).reveal.good, 4);
});

test('passer son tour : un autre monte sur scène, l\'ancien mime ne peut pas répondre', async () => {
  await go('mime');
  await admin.admin('next'); await admin.phase('ready'); await wait(50);
  const first = players.find((p) => p.state.actor?.mine);
  await first.ask('pass');
  await first.until((s) => s.actor && !s.actor.mine);
  const second = players.find((p) => p.state.actor?.mine);
  assert.notEqual(first, second);
  await admin.toQuestion();
  const { question: q } = admin.state;
  await first.ask('answer', { qid: q.qid, value: q.correct });
  assert.equal(row(admin.state, first).answered, false);
  await Promise.all(players.filter((p) => p !== first && p !== second).map((p) => p.ask('answer', { qid: q.qid, value: q.correct })));
  await admin.phase('reveal');
});

test('course : seuls les appuis plausibles comptent', async () => {
  await go('turbo');
  const { question: q } = await admin.toQuestion();
  await wait(300);
  await Promise.all(players.map((p, i) => p.ask('tap', { qid: q.qid, count: i === 0 ? 99999 : i })));
  await admin.admin('next');
  const { reveal } = await screen.phase('reveal');
  assert.equal(reveal.winner.name, players[0].name);
  assert.ok(Math.max(...Object.values(reveal.race)) < 40);
  assert.equal(row(await admin.phase('reveal'), players[0]).score, 1000);
});

test('série : bonus à la troisième bonne réponse', async () => {
  await go('qcm', 3);
  for (let i = 0; i < 3; i++) {
    const { question: q } = await admin.toQuestion();
    await Promise.all(players.map((p, k) => p.ask('answer', { qid: q.qid, value: k ? (q.correct + 1) % 4 : q.correct })));
    await admin.phase('reveal');
    if (i < 2) { await admin.admin('next'); await admin.phase('board'); assert.equal((await screen.phase('board')).board.length, 6); await admin.admin('next'); await admin.until((s) => s.phase !== 'board'); }
  }
  const { reveal } = await screen.phase('reveal');
  assert.equal(reveal.winner.streak, 3);
  assert.ok(reveal.winner.delta > 1000);
});

test('aucune erreur dans le journal du serveur', () => assert.deepEqual(server.errors(), []));
