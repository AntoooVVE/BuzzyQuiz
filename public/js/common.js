// Outils partagés par les trois pages.
import { io } from '/socket.io/socket.io.esm.min.js';

/** Crée un élément. Le texte passe toujours par textContent : aucun pseudo ne peut injecter de HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.entries(v).forEach(([p, x]) => el.style.setProperty(p, x));
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const nb = (n) => Math.round(n).toLocaleString('fr-FR');
export const points = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nb(Math.abs(n))}`;
export const rang = (n) => (n === 1 ? '1er' : `${n}e`);
export const pct = (x) => `${Math.round(x * 100)}%`;

/** Étoile, sapin, boule et cloche : une forme par couleur, pour ne pas dépendre de la couleur seule. */
const SHAPES = [
  'M50 6l13 28 31 4-23 21 6 31-27-15-27 15 6-31L6 38l31-4z',
  'M50 4L22 38h12L16 62h13L10 84h32v12h16V84h32L71 62h13L66 38h12z',
  'M42 6h16v12a36 36 0 1 1-16 0z',
  'M50 6a8 8 0 0 1 8 9c14 4 22 16 22 31 0 18 4 24 12 32H8c8-8 12-14 12-32 0-15 8-27 22-31a8 8 0 0 1 8-9zM38 83h24a12 12 0 0 1-24 0z',
];
export function shape(i) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('class', 'shape');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', SHAPES[i]);
  svg.append(p);
  return svg;
}

/** Vrai et plus = vert (1), faux et moins = rouge (0) ; sinon l'ordre des couleurs. */
export const colorOf = (type, i) => (type === 'vraifaux' || type === 'plusmoins' ? 1 - i : i);

/** La page de test et ses deux aperçus parlent à une partie séparée de la vraie. */
export const ESSAI = location.pathname === '/test' || new URLSearchParams(location.search).has('essai');

/** Connexion qui se rétablit seule, y compris au réveil du téléphone. */
export function connect({ hello, onState, onLink = () => {} }) {
  const socket = io(ESSAI ? '/essai' : '/', { reconnectionDelay: 400, reconnectionDelayMax: 2500, timeout: 8000 });
  socket.on('connect', () => { hello(socket); onLink(true); });
  socket.on('disconnect', (reason) => {
    onLink(false);
    if (reason === 'io server disconnect') socket.connect();
  });
  socket.on('state', (s) => {
    if (s.clock) s.clock.at = performance.now();
    onState(s);
  });
  const wake = () => {
    if (document.visibilityState !== 'visible') return;
    if (!socket.connected) { socket.connect(); return; }
    // Après une veille, la connexion peut sembler ouverte alors qu'elle est morte.
    socket.timeout(2500).emit('sync', {}, (err) => { if (err) socket.disconnect().connect(); });
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('pageshow', wake);
  window.addEventListener('online', wake);
  return socket;
}

/** Millisecondes restantes, calculées depuis la dernière valeur envoyée par le serveur. */
export function timeLeft(clock) {
  if (!clock) return 0;
  return Math.max(0, clock.running ? clock.left - (performance.now() - clock.at) : clock.left);
}

export async function keepAwake() {
  let lock = null;
  const ask = async () => {
    try { if (document.visibilityState === 'visible' && (!lock || lock.released)) lock = await navigator.wakeLock?.request('screen'); } catch { /* non pris en charge */ }
  };
  document.addEventListener('visibilitychange', ask);
  await ask();
}

/** Un temps de réponse, à la française : « 2,4 s ». */
export const seconds = (n) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
