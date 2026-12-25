import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { party, startServer } from './outils/client.js';

let server; let admin; let screen; let players;
before(async () => { server = await startServer(); ({ admin, screen, players } = await party(server, 20)); });
after(() => server.stop());

test('choix de l\'équipe, puis placement automatique des indécis', async () => {
  await admin.admin('configure', { mode: 'teams', teamCount: 4, teamAssign: 'choice', rounds: [{ type: 'blindtest', count: 1 }, { type: 'qcm', count: 1 }] });
  await players[0].until((s) => s.teams.length === 4);
  await Promise.all(players.slice(0, 8).map((p) => p.ask('team', { team: 0 })));
  await players[8].ask('team', { team: 9 });
  await admin.until((s) => s.players.filter((p) => p.team === 0).length === 8);
  assert.equal(admin.state.players.filter((p) => p.team === null).length, 12);
  await admin.admin('start');
  const s = await admin.phase('intro');
  assert.deepEqual([0, 1, 2, 3].map((t) => s.players.filter((p) => p.team === t).length), [8, 4, 4, 4]);
});

let average;
test('un buzz faux bloque toute l\'équipe', async () => {
  const { question: q } = await admin.toQuestion();
  const [a, b] = players;
  await a.ask('buzz', { qid: q.qid });
  const { buzz } = await admin.until((s) => s.buzz);
  await admin.admin('judge', { ok: false, pid: buzz.pid });
  await b.until((s) => s.blocked);
  await b.ask('buzz', { qid: q.qid });
  assert.equal(admin.state.buzz, null);
  const other = players.find((p) => p.state.me.team === 1);
  assert.equal(other.state.blocked, false);
  await other.ask('buzz', { qid: q.qid });
  const s = await admin.until((x) => x.buzz);
  await admin.admin('judge', { ok: true, pid: s.buzz.pid });
  const r = await admin.phase('reveal');
  assert.equal(r.teamBoard[0].team, 1);
  average = r.teamBoard[0].score;
  assert.ok(average > 225 && average <= 250, 'moyenne de presque 1000 points sur 4 membres');
});

test('un retardataire arrive à la moyenne de son équipe', async () => {
  const late = await server.client('player', { name: 'Tardif', team: 1 });
  const s = await late.until((x) => x.me);
  assert.equal(s.me.team, 1);
  assert.equal(s.me.score, average);
  assert.equal(s.me.teamScore, average);
  players.push(late);
});

test('mélange au hasard : équipes équilibrées', async () => {
  await admin.admin('newGame');
  await admin.phase('lobby');
  await admin.admin('configure', { teamCount: 5, teamAssign: 'random' });
  const s = await admin.until((x) => x.settings.teamCount === 5 && x.players.every((p) => p.team !== null));
  const sizes = [0, 1, 2, 3, 4].map((t) => s.players.filter((p) => p.team === t).length);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, sizes.join());
  await players[0].ask('team', { team: 2 });
  assert.equal((await screen.phase('lobby')).teams.length, 5);
});

test('redémarrage : la copie de l\'admin rend les scores', async () => {
  const copy = admin.state.players.map((p, i) => ({ ...p, score: i * 100 }));
  const other = await startServer();
  try {
    const boss = await other.client('admin');
    await boss.admin('restore', { players: copy });
    await boss.until((s) => s.players.length === copy.length);
    const back = await other.client('player', { id: copy[5].id });
    assert.equal(back.hello.known, true);
    await boss.admin('start');
    await boss.phase('intro');
    assert.equal((await back.phase('intro')).me.score, 500);
  } finally { other.stop(); }
});

test('aucune erreur dans le journal du serveur', () => assert.deepEqual(server.errors(), []));
