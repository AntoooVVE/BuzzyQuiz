// Parties complètes en accéléré, avec 20 joueurs imprévisibles et des coupures réseau.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { party, startServer, wait } from './outils/client.js';

const TYPES = ['mix', 'karaoke', 'quizson', 'quidenous', 'majorite', 'turbo', 'mime', 'zoom', 'qcm', 'blindtest', 'celebrite', 'vraifaux', 'emojis', 'proche', 'finale'];

test('soirées complètes', { concurrency: true, timeout: 60000 }, (t) => Promise.all(['solo', 'teams'].map((mode) => (
  t.test(`mode ${mode}`, async () => {
    const server = await startServer({ scale: 0.03 });
    try {
      const { admin, screen, players } = await party(server, 20);
      await admin.admin('configure', { mode, teamCount: 3, teamAssign: 'random', rounds: TYPES.map((type) => ({ type, count: type === 'mix' ? 15 : 3 })) });
      await admin.admin('auto', { on: true });
      await admin.until((s) => s.settings.auto && s.settings.rounds.length === TYPES.length);
      const names = players.map((p) => p.name).sort();

      let over = false;
      const phone = async (i) => {
        let done = '';
        while (!over) {
          await wait(4 + Math.random() * 25);
          const p = players[i];
          const s = p.state;
          const { qid, kind, options } = s?.question ?? {};
          if (Math.random() < 0.004) {
            p.socket.disconnect();
            await wait(Math.random() * 120);
            const back = await server.client('player', { id: p.id });
            assert.equal(back.hello.known, true);
            back.name = p.name;
            players[i] = back;
          } else if (s?.phase === 'wager' && !s.wager) p.socket.emit('wager', { qid, percent: [0, 10, 25, 50][i % 4] });
          else if (s?.phase === 'question' && done !== qid) {
            if (kind === 'choice') p.socket.emit('answer', { qid, value: Math.floor(Math.random() * options.length) });
            if (kind === 'number') p.socket.emit('answer', { qid, value: Math.random() * 1000 });
            if (kind === 'buzzer' && Math.random() < 0.1) p.socket.emit('buzz', { qid });
            if (kind === 'tap') { p.taps = (p.taps ?? 0) + 3; p.socket.emit('tap', { qid, count: p.taps }); }
            if (kind === 'sing') p.socket.emit('answer', { qid, value: 1 + (i % 5) });
            if (Math.random() < 0.05) p.socket.emit('react', { i: i % 5 });
            if (!['buzzer', 'tap', 'sing'].includes(kind)) done = qid;
          }
        }
      };
      const host = async () => {
        while (admin.state.phase !== 'podium') {
          await wait(10);
          const { buzz, step } = admin.state;
          if (buzz) await admin.ask('admin:judge', { step, pid: buzz.pid, ok: Math.random() < 0.35 });
        }
        over = true;
      };
      await admin.admin('start');
      await Promise.all([host(), ...players.map((_, i) => phone(i))]);

      const end = await screen.phase('podium');
      assert.deepEqual(end.board.map((p) => p.name).sort(), names);
      assert.ok(end.board.every((p) => Number.isInteger(p.score) && p.score >= 0));
      assert.ok(end.board[0].score > 0);
      assert.equal(end.teamBoard.length, mode === 'teams' ? 3 : 0);
      const played = new Set(screen.seen.filter((s) => s.phase === 'reveal').map((s) => s.question.qid));
      assert.equal(played.size, 15 + 14 * 3);
      // Avant chaque révélation, rien ne doit trahir la réponse.
      for (const s of screen.seen.filter((x) => x.phase !== 'reveal')) assert.ok(!('reveal' in s) && !JSON.stringify(s).includes('"credit"'));
      assert.deepEqual(server.errors(), []);
    } finally { server.stop(); }
  })
))));
