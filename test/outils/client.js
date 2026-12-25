// Lance un vrai serveur et de faux téléphones connectés par le réseau.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

export const CODE = 'code-de-test';
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startServer({ scale = 1 } = {}) {
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-'));
  const child = spawn(process.execPath, ['server/index.js'], {
    cwd: path.resolve(import.meta.dirname, '../..'),
    env: { ...process.env, PORT: '0', ADMIN_CODE: CODE, QUIZ_TEST: '1', QUIZ_CACHE: cache, TIME_SCALE: String(scale) },
  });
  let log = '';
  const port = await new Promise((resolve, reject) => {
    const read = (d) => { log += d; const m = log.match(/port (\d+)/); if (m) resolve(m[1]); };
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.on('exit', () => reject(new Error(log)));
  });
  const clients = [];
  const url = `http://127.0.0.1:${port}`;
  return {
    url,
    errors: () => log.split('\n').filter((l) => /erreur/i.test(l)),
    client: async (role, opts) => { const c = await new Client(url, role, opts).open(); clients.push(c); return c; },
    stop() { clients.forEach((c) => c.socket.disconnect()); child.kill(); fs.rmSync(cache, { recursive: true, force: true }); },
  };
}

export class Client {
  constructor(url, role, { name, id = randomBytes(8).toString('hex'), team } = {}) {
    Object.assign(this, { url, role, name, id, team, state: null, seen: [] });
  }

  async open() {
    this.socket = io(this.url, { forceNew: true, transports: ['websocket'] });
    this.socket.on('state', (s) => { this.state = s; this.seen.push(s); });
    this.socket.on('kicked', () => { this.kicked = true; });
    await new Promise((r) => { this.socket.once('connect', r); });
    if (this.role === 'admin') this.login = await this.ask('admin:login', { code: CODE });
    else {
      this.hello = await this.ask('hello', { role: this.role, id: this.id });
      if (this.role === 'player' && this.name) this.joined = await this.ask('join', { id: this.id, name: this.name, avatar: '🎅', team: this.team });
    }
    return this;
  }

  ask(event, data = {}) { return this.socket.timeout(4000).emitWithAck(event, data); }

  admin(event, data = {}) { return this.ask(`admin:${event}`, { step: this.state.step, ...data }); }

  async until(test, label = String(test), ms = 8000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (this.state && test(this.state)) return this.state;
      await wait(5);
    }
    throw new Error(`Attente dépassée : ${label} (étape ${this.state?.phase})`);
  }

  phase(p) { return this.until((s) => s.phase === p, p); }

  /** Avance jusqu'à la question ouverte. */
  async toQuestion() {
    for (let i = 0; i < 12 && this.state.phase !== 'question'; i++) {
      const { step } = this.state;
      await this.admin('next');
      await this.until((s) => s.step !== step, 'étape suivante');
    }
    return this.state;
  }
}

export async function party(server, n, opts = () => ({})) {
  const admin = await server.client('admin');
  const screen = await server.client('screen');
  const players = await Promise.all(Array.from({ length: n }, (_, i) => server.client('player', { name: `Joueur ${i + 1}`, ...opts(i) })));
  await admin.until((s) => s.players.length === n, 'tous inscrits');
  await admin.admin('auto', { on: false });
  return { admin, screen, players };
}
