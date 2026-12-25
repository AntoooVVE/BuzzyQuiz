// Point d'entrée : sert les pages, les médias et la partie.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { Server } from 'socket.io';
import { createAuth } from './auth.js';
import { ROOT, loadContent } from './content.js';
import { Essai } from './essai.js';
import { Game } from './game.js';
import { Media } from './media.js';
import { attachSockets } from './sockets.js';

const PORT = Number(process.env.PORT ?? 3000);
const TEST = process.env.QUIZ_TEST === '1';
const auth = createAuth(process.env.ADMIN_CODE);

const { content, problems } = loadContent();
problems.forEach((p) => console.warn(`Question ignorée : ${p}`));

let broadcast = () => {};
let broadcastEssai = () => {};
const media = new Media(content, { onChange: () => { broadcast(); broadcastEssai(); }, ...(TEST && { dir: process.env.QUIZ_CACHE }) });
const game = new Game({ content, media, onChange: () => broadcast(), timeScale: Number(process.env.TIME_SCALE) || 1 });
const essai = new Essai({ content, media, onChange: () => broadcastEssai(), timeScale: Number(process.env.TIME_SCALE) || 1 });

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const server = http.createServer(app);
// Battement de cœur rapproché : un téléphone en veille est repéré en une quinzaine de secondes.
const io = new Server(server, { pingInterval: 8000, pingTimeout: 8000, maxHttpBufferSize: 1e5 });
broadcast = attachSockets(io.of('/'), { game, media, auth });
// Sur ce PC, la page de test s'ouvre sans code : elle ne touche jamais à la vraie partie.
const open = { check: () => ({ ok: true }) };
broadcastEssai = attachSockets(io.of('/essai'), { game: essai, media, auth: process.env.RENDER || TEST ? auth : open, essai: true });

// --- Pages ---
const pub = path.join(ROOT, 'public');
const page = (file) => (req, res) => res.sendFile(file, { root: pub, headers: { 'Cache-Control': 'no-cache' } });
app.get('/', page('index.html'));
app.get('/ecran', page('ecran.html'));
app.get('/admin', page('admin.html'));
app.get('/test', page('test.html'));
const fonts = { immutable: true, maxAge: '30d' };
app.use('/fonts', express.static(path.join(ROOT, 'node_modules/@fontsource-variable/anybody/files'), fonts));
app.use('/fonts', express.static(path.join(ROOT, 'node_modules/@fontsource-variable/figtree/files'), fonts));
app.use(express.static(pub, { index: false, setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));
app.get('/healthz', (req, res) => res.json({ ok: true }));

// --- Adresse et QR code pour rejoindre ---
function joinUrl(req) {
  const host = req.get('host') ?? '';
  const [name, port] = host.split(':');
  // Ouvert en local, l'écran doit donner l'adresse du PC sur le réseau, pas « localhost ».
  if (['localhost', '127.0.0.1'].includes(name)) return `http://${lanAddress() ?? name}:${port ?? 80}`;
  return `${req.protocol}://${host}`;
}
function lanAddress() {
  const all = Object.entries(os.networkInterfaces())
    .filter(([name]) => !/vEthernet|WSL|VirtualBox|VMware|Docker|Tailscale|Hamachi/i.test(name))
    .flatMap(([, list]) => list).filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'));
  return (all.find((i) => i.address.startsWith('192.168.')) ?? all[0])?.address;
}
app.get('/api/rejoindre', async (req, res) => {
  const url = joinUrl(req);
  res.json({ url, qr: await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) });
});

// --- Médias ---
app.get('/media/:token', (req, res) => {
  const m = media.byToken(req.params.token);
  if (!m) return res.sendStatus(404);
  if (m.url) return res.set('Cache-Control', 'no-store').redirect(m.url); // clip, lu depuis son serveur d'origine
  res.type(m.mime);
  res.set({ 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
  return res.sendFile(path.basename(m.file), { root: path.dirname(m.file), cacheControl: false });
});

const api = express.Router();
api.use((req, res, next) => {
  let code = '';
  try { code = decodeURIComponent(req.get('x-admin-code') ?? ''); } catch { /* code mal encodé : refusé */ }
  const r = auth.check(code, req.ip);
  return r.ok ? next() : res.status(403).json(r);
});
const attempt = (fn) => async (req, res) => {
  try { res.json((await fn(req)) ?? { ok: true }); } catch (e) { res.status(400).json({ error: e.message }); }
};
api.get('/', attempt(async () => media.list()));
api.get('/recherche', attempt((req) => media.search(req.query.kind, req.query.q)));
api.post('/:id/choisir', express.json(), attempt((req) => media.replaceFromSearch(req.params.id, req.body?.resultId)));
api.post('/:id/retablir', attempt((req) => media.reset(req.params.id)));
api.post('/:id/fichier', express.raw({ type: () => true, limit: '15mb' }), attempt(async (req) => (
  media.replaceFromFile(req.params.id, req.body, (req.get('content-type') ?? '').split(';')[0], req.query))));
app.use('/api/medias', api);

app.use((req, res) => res.redirect('/'));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (res.headersSent) return;
  const tooBig = err.type === 'entity.too.large';
  res.status(err.status ?? 500).json({ error: tooBig ? 'Fichier trop lourd (15 Mo maximum).' : 'Erreur du serveur.' });
});

// Une erreur imprévue est notée, mais la soirée continue.
process.on('uncaughtException', (e) => {
  console.error('Erreur imprévue', e);
  if (e.code === 'EADDRINUSE') process.exit(1);
});
process.on('unhandledRejection', (e) => console.error('Erreur imprévue', e));

server.listen(PORT, () => {
  const port = server.address().port;
  console.log(`Quiz prêt sur le port ${port}`);
  if (!process.env.RENDER) {
    console.log(`  Écran :      http://localhost:${port}/ecran`);
    console.log(`  Admin :      http://localhost:${port}/admin`);
    console.log(`  Test des jeux : http://localhost:${port}/test`);
    console.log(`  Téléphones : http://${lanAddress() ?? 'localhost'}:${port}`);
  }
  if (auth.generated) console.log(`  Code admin provisoire : ${auth.secret} (à définir avec ADMIN_CODE)`);
  if (TEST) media.fake();
  else media.init().catch((e) => console.error('Préparation des médias', e));
});
