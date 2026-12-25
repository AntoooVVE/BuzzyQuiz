// Pont entre le réseau et le moteur : reçoit les actions, diffuse à chacun sa vue.
import { randomUUID } from 'node:crypto';
import { adminView, playerView, screenView } from './views.js';

export const REACTIONS = ['😂', '👏', '🔥', '😱', '❤️'];
const SNOW_PHASES = new Set(['lobby', 'intro', 'explain', 'reveal', 'board', 'roundwin', 'podium']);

/** Branche une partie sur un espace réseau : la vraie sur « / », l'essai sur « /essai ». */
export function attachSockets(io, { game, media, auth, essai = false }) {
  const bootId = randomUUID();
  let queued = false;

  const send = (socket) => {
    const { role, playerId } = socket.data;
    if (role === 'screen') socket.emit('state', screenView(game));
    else if (role === 'admin') socket.emit('state', adminView(game, { bootId, screens: count('screen'), media: mediaStatus() }));
    else socket.emit('state', playerView(game, playerId));
  };
  const count = (role) => [...io.sockets.values()].filter((s) => s.data.role === role).length;
  const mediaStatus = () => {
    const all = media.items;
    return { total: all.length, ready: all.filter((m) => m.status === 'ready').length, failed: all.filter((m) => m.status === 'error').length };
  };

  // Regroupe les changements d'un même instant en un seul envoi.
  const broadcast = () => {
    if (queued) return;
    queued = true;
    setImmediate(() => {
      queued = false;
      for (const s of io.sockets.values()) {
        try { send(s); } catch (e) { console.error('Envoi impossible', e); }
      }
    });
  };

  const toScreens = (event, data) => {
    for (const s of io.sockets.values()) if (s.data.role === 'screen') s.volatile.emit(event, data);
  };
  let racing = false;
  const race = () => {
    if (racing) return;
    racing = true;
    setTimeout(() => {
      racing = false;
      if (game.phase === 'question') toScreens('race', Object.fromEntries([...game.taps].map(([id, n]) => [game.players.get(id)?.pid, n])));
    }, 120);
  };

  io.on('connection', (socket) => {
    // Une erreur sur un message ne doit jamais arrêter la partie.
    const on = (event, fn) => socket.on(event, (...args) => {
      const ack = typeof args.at(-1) === 'function' ? args.pop() : () => {};
      try { ack(fn(args[0] ?? {}) ?? { ok: true }); } catch (e) {
        console.error(`Erreur sur ${event}`, e);
        ack({ error: 'Action impossible.' });
      }
    });
    const admin = (event, fn) => on(event, (data) => (socket.data.role === 'admin' ? fn(data) : { error: 'Accès refusé.' }));
    // Ignore un double appui : l'étape a déjà changé depuis l'affichage du bouton.
    const step = (event, fn) => admin(event, (d) => (d.step === game.step ? fn(d) : { ok: false }));

    // --- Écran et téléphones ---
    on('hello', ({ role, id }) => {
      if (role === 'screen') {
        socket.data.role = 'screen';
        broadcast();
        return { ok: true };
      }
      socket.data.role = 'player';
      if (typeof id === 'string' && game.connect(id, socket.id)) socket.data.playerId = id;
      send(socket);
      return { ok: true, known: !!socket.data.playerId, kicked: game.banned.has(id) };
    });
    on('join', (d) => {
      const r = game.join(d.id, d);
      if (r.ok) {
        socket.data.role = 'player';
        socket.data.playerId = d.id;
        game.connect(d.id, socket.id);
      }
      return r;
    });
    on('sync', () => { send(socket); });
    const me = () => socket.data.playerId;
    on('team', ({ team }) => game.chooseTeam(me(), team));
    on('wager', ({ qid, percent }) => game.wager(me(), qid, percent));
    on('answer', ({ qid, value }) => game.answer(me(), qid, value));
    on('buzz', ({ qid }) => game.press(me(), qid));
    on('pass', () => game.passStage(me() ?? ''));
    // La course n'envoie que des compteurs, et seulement au grand écran.
    on('tap', ({ qid, count: n }) => { if (game.tap(me(), qid, n)) race(); });
    on('react', ({ i }) => {
      const p = game.players.get(me());
      const now = Date.now();
      if (!p || !REACTIONS[i] || game.paused || now - (socket.data.reacted ?? 0) < 200) return;
      socket.data.reacted = now;
      toScreens('react', { emoji: REACTIONS[i], avatar: p.avatar });
    });
    // Boules de neige lancées sur le grand écran, hors des questions.
    on('snowball', () => {
      const p = game.players.get(me());
      const now = Date.now();
      if (!p || !SNOW_PHASES.has(game.phase) || game.paused || now - (socket.data.threw ?? 0) < 350) return;
      socket.data.threw = now;
      toScreens('snowball', { avatar: p.avatar, color: p.team });
    });
    socket.on('disconnect', () => {
      if (me()) game.disconnect(me(), socket.id);
      if (socket.data.role === 'screen') broadcast();
    });

    // --- Admin ---
    on('admin:login', ({ code }) => {
      const r = auth.check(code, socket.handshake.headers['x-forwarded-for']?.split(',')[0] ?? socket.handshake.address);
      if (r.ok) { socket.data.role = 'admin'; send(socket); }
      return r;
    });
    admin('admin:configure', (d) => game.configure(d));
    admin('admin:auto', ({ on: v }) => game.setAuto(v));
    admin('admin:pace', ({ rythme }) => game.setPace(rythme));
    admin('admin:volumes', (d) => game.setVolumes(d));
    admin('admin:shuffleTeams', () => { if (game.phase === 'lobby') game.shuffleTeams(); });
    step('admin:start', () => game.start());
    step('admin:next', () => { game.next(); });
    step('admin:skip', () => { game.skip(); });
    step('admin:pass', () => { game.passStage(); });
    step('admin:judge', ({ ok, pid }) => { if (game.players.get(game.buzz?.id)?.pid === pid) game.judge(!!ok); });
    admin('admin:pause', ({ on: v }) => game.setPaused(v));
    admin('admin:adjust', ({ pid, delta }) => game.adjust(pid, delta));
    admin('admin:moveTeam', ({ pid, team }) => game.moveTeam(pid, team));
    admin('admin:kick', ({ pid }) => {
      const p = game.kick(pid);
      if (p) for (const id of p.sockets) {
        const s = io.sockets.get(id);
        if (s) { s.data.playerId = null; s.emit('kicked'); }
      }
    });
    admin('admin:newGame', (d) => { game.newGame({ removePlayers: !!d.removePlayers }); });
    admin('admin:restore', ({ players }) => game.restore(players));
    if (essai) {
      admin('admin:essai', (d) => game.launch(d));
      admin('admin:robotBuzz', () => { game.robotBuzz(); });
    }
  });

  if (essai) {
    game.watched = () => count('admin') > 0;
    game.onRace = race;
  }
  return broadcast;
}
