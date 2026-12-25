import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { party, startServer, wait } from './outils/client.js';

let server; let admin; let screen; let players;
before(async () => { server = await startServer(); ({ admin, screen, players } = await party(server, 20)); });
after(() => server.stop());

const rounds = (...types) => admin.admin('configure', { mode: 'solo', rounds: types.map((type) => ({ type, count: 2 })) });
const restart = async (...types) => { await admin.admin('newGame'); await admin.phase('lobby'); await rounds(...types); await admin.admin('start'); await admin.phase('intro'); };

test('accès admin refusé sans le bon code', async () => {
  const p = await server.client('player', {});
  assert.ok((await p.ask('admin:login', { code: 'faux' })).error);
  assert.ok((await p.ask('admin:next', { step: 0 })).error);
  assert.equal((await fetch(`${server.url}/api/medias`, { headers: { 'x-admin-code': 'faux' } })).status, 403);
  p.socket.disconnect();
});

test('QCM à 20 : points, pertes et aucune fuite de la réponse', async () => {
  await restart('qcm');
  const { question: q } = await admin.toQuestion();
  await Promise.all(players.map((p) => p.phase('question')));
  assert.ok(Number.isInteger(q.correct));
  for (const c of [...players, screen]) {
    const all = JSON.stringify(c.seen);
    assert.ok(!all.includes('"correct"') && !all.includes('"answer":"') && !all.includes('"secret"'), 'réponse visible avant la révélation');
  }
  const wrong = (q.correct + 1) % 4;
  await Promise.all(players.map((p, i) => p.ask('answer', { qid: q.qid, value: i < 10 ? q.correct : wrong })));
  const s = await admin.phase('reveal');
  assert.equal(s.players.filter((p) => p.score > 900 && p.score <= 1000).length, 10);
  assert.equal(s.players.filter((p) => p.score === 0).length, 10);
  assert.equal((await screen.phase('reveal')).reveal.counts[q.correct], 10);
  assert.equal((await players[0].phase('reveal')).reveal.correct, q.correct);
});

test('barème : gain décroissant avec le temps, erreur toujours payante', async () => {
  const { answerPoints } = await import('../server/rounds.js');
  assert.deepEqual([0, 0.5, 1].map((t) => answerPoints(true, t)), [1000, 600, 200]);
  assert.deepEqual([0, 0.5, 1].map((t) => answerPoints(false, t)), [-300, -200, -100], 'plus on se trompe vite, plus on perd');
  assert.equal(answerPoints(false, 0, 2), -300, 'la perte n\'est jamais doublée');
});

test('double réponse, question périmée et valeurs folles sont ignorées', async () => {
  await restart('qcm');
  const { question: q } = await admin.toQuestion();
  const p = players[0];
  for (const value of [-1, 4, 1.5, 'x', null, {}]) await p.ask('answer', { qid: q.qid, value });
  await p.ask('answer', { qid: 'ancienne', value: q.correct });
  await p.ask('answer');
  assert.equal(p.state.answer, null);
  await p.ask('answer', { qid: q.qid, value: q.correct });
  await p.ask('answer', { qid: q.qid, value: (q.correct + 1) % 4 });
  await p.until((s) => s.answer?.value === q.correct);
});

test('buzz simultanés : un seul gagnant, exclusion puis reprise', async () => {
  await restart('blindtest');
  const { question: q } = await admin.toQuestion();
  assert.ok(!JSON.stringify(screen.seen).includes(JSON.stringify(q.answer)));
  await Promise.all(players.map((p) => p.ask('buzz', { qid: q.qid })));
  let s = await admin.until((x) => x.buzz);
  const first = players.find((p) => p.state.buzz?.mine);
  await admin.admin('adjust', { pid: s.buzz.pid, delta: 1000 });
  assert.equal(players.filter((p) => p.state.buzz?.mine).length, 1);
  assert.equal(first.name, s.buzz.name);
  const { left } = s.clock;
  assert.equal(s.clock.running, false);
  await wait(200);
  await admin.admin('judge', { ok: false, pid: s.buzz.pid });
  s = await admin.until((x) => !x.buzz && x.clock.running);
  assert.ok(Math.abs(s.clock.left - left) < 100, 'le chrono reprend où il s\'était arrêté');
  await first.ask('buzz', { qid: q.qid });
  assert.equal(admin.state.buzz, null, 'le joueur exclu ne peut plus buzzer');
  const second = players.find((p) => p !== first);
  await second.ask('buzz', { qid: q.qid });
  s = await admin.until((x) => x.buzz);
  assert.equal(s.buzz.name, second.name);
  await admin.admin('judge', { ok: true, pid: s.buzz.pid });
  s = await admin.phase('reveal');
  const won = s.players.find((p) => p.name === second.name).score;
  assert.ok(won > 900 && won <= 1000);
  assert.equal(s.players.find((p) => p.name === first.name).score, 700, 'un buzz faux coûte 300 points');
  assert.equal(s.players.filter((p) => p.score > 0).length, 2);
});

test('tout le monde se trompe au buzzer : la réponse s\'affiche', async () => {
  await restart('blindtest');
  const { question: q } = await admin.toQuestion();
  for (const p of players) {
    await p.ask('buzz', { qid: q.qid });
    const s = await admin.until((x) => x.buzz?.name === p.name);
    await admin.admin('judge', { ok: false, pid: s.buzz.pid });
  }
  await admin.phase('reveal');
});

test('pause : chrono figé et réponses refusées', async () => {
  await restart('qcm');
  const { question: q } = await admin.toQuestion();
  await admin.admin('pause', { on: true });
  const { clock } = await admin.until((s) => s.paused);
  await players[0].ask('answer', { qid: q.qid, value: q.correct });
  await wait(300);
  await admin.admin('pause', { on: false });
  const s = await admin.until((x) => !x.paused);
  assert.ok(Math.abs(s.clock.left - clock.left) < 100);
  assert.equal(players[0].state.answer, null);
});

test('rechargement : pseudo et score conservés, réponse déjà donnée aussi', async () => {
  await restart('qcm');
  const { question: q } = await admin.toQuestion();
  const old = players[3];
  await admin.admin('adjust', { pid: admin.state.players.find((p) => p.name === old.name).pid, delta: 1234 });
  await old.ask('answer', { qid: q.qid, value: q.correct });
  old.socket.disconnect();
  await admin.until((s) => s.players.some((p) => p.name === old.name && !p.on));
  const back = await server.client('player', { id: old.id });
  assert.equal(back.hello.known, true);
  const s = await back.until((x) => x.me);
  assert.equal(s.me.name, old.name);
  assert.equal(s.me.score, 1234);
  assert.equal(s.answer.value, q.correct);
  players[3] = back;
  back.name = old.name;
});

test('double appui sur Suivant : une seule étape', async () => {
  await restart('qcm');
  const { step } = admin.state;
  await Promise.all([admin.ask('admin:next', { step }), admin.ask('admin:next', { step }), admin.ask('admin:next', { step })]);
  await wait(50);
  assert.equal(admin.state.phase, 'ready');
});

test('le plus proche : classement et ex æquo', async () => {
  await restart('proche');
  const { question: q } = await admin.toQuestion();
  await Promise.all(players.map((p, i) => p.ask('answer', { qid: q.qid, value: q.value + Math.floor(i / 2) })));
  const s = await admin.phase('reveal');
  const score = (i) => s.players.find((p) => p.name === players[i].name).score;
  assert.deepEqual([score(0), score(1), score(2), score(3)], [1000, 1000, 650, 650]);
  assert.equal(score(19), 100);
});

test('finale : mises, points doublés, mise perdue sans réponse', async () => {
  await restart('finale');
  for (const p of admin.state.players) await admin.admin('adjust', { pid: p.pid, delta: 1000 });
  await admin.admin('next');
  const { question } = await players[0].phase('wager');
  await Promise.all(players.map((p) => p.ask('wager', { qid: question.qid, percent: 50 })));
  await admin.phase('ready');
  const { question: q } = await admin.toQuestion();
  await Promise.all(players.slice(0, 19).map((p, i) => p.ask('answer', { qid: q.qid, value: i ? (q.correct + 1) % 4 : q.correct })));
  await admin.admin('next');
  const s = await admin.phase('reveal');
  const score = (i) => s.players.find((p) => p.name === players[i].name).score;
  assert.ok(score(0) > 3300 && score(0) <= 3500, `gagnant à ${score(0)}`);
  assert.ok(score(1) >= 200 && score(1) < 260, `mise et erreur très rapide : ${score(1)}`);
  assert.equal(score(19), 500);
});

test('arrivée en cours de partie, doublon de pseudo et exclusion', async () => {
  await restart('qcm');
  await admin.toQuestion();
  const late = await server.client('player', { name: 'joueur 1' });
  const s = await late.until((x) => x.me && x.phase === 'question');
  assert.equal(s.me.name, 'joueur 1 2');
  await admin.until((x) => x.players.length === 21);
  await admin.admin('kick', { pid: admin.state.players.find((p) => p.name === 'joueur 1 2').pid });
  await admin.until((x) => x.players.length === 20);
  await wait(50);
  assert.ok(late.kicked);
  assert.ok((await late.ask('join', { id: late.id, name: 'retour' })).error);
});

test('aucune erreur dans le journal du serveur', () => assert.deepEqual(server.errors(), []));
