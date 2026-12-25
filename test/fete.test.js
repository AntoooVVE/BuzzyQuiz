// Les jeux d'ambiance : rapidité, course et séries.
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

test('le plus rapide est affiché avec son temps, à la réponse puis au classement', async () => {
  await go('qcm', 2);
  const { question: q } = await admin.toQuestion();
  await players[2].ask('answer', { qid: q.qid, value: q.correct });
  await wait(250);
  await players[0].ask('answer', { qid: q.qid, value: q.correct });
  await Promise.all([1, 3, 4, 5].map((i) => players[i].ask('answer', { qid: q.qid, value: (q.correct + 1) % 4 })));
  const { reveal, players: all } = await screen.phase('reveal');
  assert.equal(reveal.winner.name, players[2].name);
  // La carte « Résultats » : les gagnants et eux seuls, chacun avec son temps.
  const won = all.filter((p) => p.ok).sort((a, b) => a.time - b.time);
  assert.deepEqual(won.map((p) => p.name), [players[2].name, players[0].name]);
  assert.ok(won[0].time < won[1].time && won[1].time < 5);
  assert.ok(all.filter((p) => !p.ok).every((p) => p.time === undefined));
  assert.equal((await players[2].phase('reveal')).result.first, true);
  assert.ok(!players[0].state.result.first);
  await admin.admin('next');
  assert.equal((await screen.phase('board')).fastest.name, players[2].name);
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
