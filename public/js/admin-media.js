// Page « Vérifier les médias » : écouter, regarder, remplacer.
import { $, h } from './common.js';

let ctx; let items = []; let loaded = false; let sign = '';
const player = new Audio();
let playing = null;

export function initMedia(c) { ctx = c; }

async function call(path = '', opts = {}) {
  const res = await fetch(`/api/medias${path}`, { ...opts, headers: { 'x-admin-code': encodeCode(), ...opts.headers } });
  const data = await res.json().catch(() => ({ error: 'Erreur du serveur.' }));
  if (!res.ok) throw new Error(data.error ?? 'Erreur du serveur.');
  return data;
}
const encodeCode = () => encodeURIComponent(ctx.getCode());

export async function openMedia() {
  loaded = true;
  try { items = await call(); draw(); } catch (e) { ctx.toast(e.message); }
}
export function refreshMedia(m) {
  const next = JSON.stringify(m);
  if (loaded && next !== sign && !$('#media').hidden) openMedia();
  sign = next;
}

function listen(url, btn) {
  if (playing === btn) { player.pause(); reset(); return; }
  reset();
  playing = btn;
  btn.textContent = 'Arrêter';
  player.src = url;
  player.play().catch(() => { ctx.toast('Lecture impossible.'); reset(); });
}
function reset() { if (playing) playing.textContent = 'Écouter'; playing = null; }
player.addEventListener('ended', reset);

function draw() {
  player.pause(); reset();
  const list = (kind) => items.filter((m) => m.kind === kind);
  $('#media').replaceChildren(
    h('p', { class: 'info' }, 'Les noms sont visibles ici : gardez cette page loin des joueurs. Un remplacement dure jusqu\'au redémarrage du serveur.'),
    ...[['celebrites', 'Célébrités'], ['zooms', 'Images à zoomer']].flatMap(([k, t]) => { const l = items.filter((m) => m.theme === k); return [h('h2', {}, `${t} (${l.length})`), h('ul', { class: 'photos' }, l.map(card))]; }),
    h('h2', {}, `Musiques (${list('audio').length})`), h('ul', { class: 'songs' }, list('audio').map(card)),
  );
}

function card(m) {
  const audio = m.kind === 'audio';
  const state = { ready: '', pending: 'En préparation…', error: `Indisponible : ${m.error}` }[m.status];
  return h('li', { class: m.status },
    !audio && (m.token ? h('img', { src: `/media/${m.token}`, alt: m.nom, loading: 'lazy' }) : h('div', { class: 'noimg' })),
    h('div', {}, h('b', {}, audio ? m.titre : m.nom), h('small', {}, audio ? `${m.artiste} (${m.categorie})` : m.credit ?? ''), state && h('small', { class: 'error' }, state), m.replaced && h('small', { class: 'new' }, 'Remplacé')),
    h('div', { class: 'row' },
      m.clip && h('button', { type: 'button', onclick: () => watch(m) }, 'Clip'),
      audio && m.token && h('button', { type: 'button', onclick: (e) => listen(`/media/${m.token}`, e.currentTarget) }, 'Écouter'),
      h('button', { type: 'button', onclick: () => replace(m) }, 'Remplacer'),
      m.replaced && h('button', { type: 'button', onclick: () => save(() => call(`/${m.id}/retablir`, { method: 'POST' }), 'Élément d\'origine rétabli') }, 'Rétablir')));
}

function watch(m) {
  const dialog = $('#dialog');
  dialog.replaceChildren(h('h2', {}, m.titre), h('video', { src: `/media/${m.clip}`, controls: true, autoplay: true, playsInline: true }), h('button', { type: 'button', onclick: () => { dialog.replaceChildren(); dialog.close(); } }, 'Fermer'));
  dialog.showModal();
}

async function save(fn, done) {
  try { await fn(); $('#dialog').close(); ctx.toast(done); await openMedia(); } catch (e) { ctx.toast(e.message); }
}

function replace(m) {
  const audio = m.kind === 'audio';
  const dialog = $('#dialog');
  const q = h('input', { type: 'search', id: 'q', placeholder: audio ? 'Titre et artiste' : 'Nom à chercher' });
  const results = h('ul', { class: 'results' });
  const search = async (e) => {
    e.preventDefault();
    results.replaceChildren(h('li', {}, 'Recherche…'));
    try {
      const list = await call(`/recherche?kind=${m.kind}&q=${encodeURIComponent(q.value)}`);
      results.replaceChildren(...(list.length ? list.map((r) => h('li', {},
        !audio && h('img', { src: r.preview, alt: '' }),
        h('span', {}, h('b', {}, audio ? r.titre : r.nom), h('small', {}, audio ? r.artiste : r.credit)),
        audio && h('button', { type: 'button', onclick: (ev) => listen(r.preview, ev.currentTarget) }, 'Écouter'),
        h('button', { type: 'button', class: 'yes', onclick: (ev) => { ev.currentTarget.disabled = true; save(() => call(`/${m.id}/choisir`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resultId: r.id }) }), 'Élément remplacé'); } }, 'Choisir'))) : [h('li', {}, 'Aucun résultat. Essayez d\'autres mots.')]));
    } catch (err) { results.replaceChildren(h('li', { class: 'error' }, err.message)); }
  };
  const a = h('input', { id: 'fa', placeholder: audio ? 'Titre' : 'Nom', maxLength: 80 });
  const b = audio && h('input', { id: 'fb', placeholder: 'Artiste', maxLength: 80 });
  const file = h('input', { type: 'file', accept: audio ? 'audio/*' : 'image/*', 'aria-label': 'Fichier' });
  const upload = async (e) => {
    e.preventDefault();
    if (!file.files[0] || !a.value.trim()) { ctx.toast(audio ? 'Choisissez un fichier et écrivez le titre.' : 'Choisissez une photo et écrivez le nom.'); return; }
    save(async () => {
      const body = audio ? file.files[0] : await toJpeg(file.files[0]);
      if (body.size > 15 * 1024 * 1024) throw new Error('Fichier trop lourd (15 Mo maximum).');
      const labels = new URLSearchParams(audio ? { titre: a.value, artiste: b.value || ' ' } : { nom: a.value });
      await call(`/${m.id}/fichier?${labels}`, { method: 'POST', headers: { 'content-type': body.type || 'audio/mpeg' }, body });
    }, 'Élément remplacé');
  };
  dialog.replaceChildren(h('h2', {}, `Remplacer ${audio ? m.titre : m.nom}`),
    h('form', { onsubmit: search }, h('label', { htmlFor: 'q' }, audio ? 'Chercher un morceau' : 'Chercher sur Wikipédia'), h('div', { class: 'row' }, q, h('button', {}, 'Chercher'))), results,
    h('form', { onsubmit: upload }, h('p', {}, h('b', {}, 'Ou charger un fichier de cet appareil')), file, a, b || '', h('button', {}, 'Charger ce fichier')),
    h('button', { type: 'button', onclick: () => dialog.close() }, 'Annuler'));
  dialog.showModal();
}
$('#dialog').addEventListener('close', () => { player.pause(); reset(); $('#dialog video')?.pause(); });

/** Réduit la photo et la convertit dans un format lisible partout. */
async function toJpeg(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('Cette image n\'est pas lisible. Essayez en JPG ou PNG.'); }
  const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.88); });
}
