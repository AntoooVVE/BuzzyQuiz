// Chargement, contrôle et tirage des questions.
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { plainText, words } from '../public/js/chant.js';

export const ROOT = path.resolve(import.meta.dirname, '..');
const FILE = path.join(ROOT, 'data', 'questions.json');

const text = (v) => typeof v === 'string' && v.trim() !== '';
const choice = (q) =>
  text(q.question) && text(q.bonne) && Array.isArray(q.mauvaises) && q.mauvaises.length === 3 &&
  q.mauvaises.every(text) && new Set([q.bonne, ...q.mauvaises]).size === 4;

// Karaoké : chaque syllabe a son instant dans le vrai enregistrement, dans l'ordre, avant le blanc.
const rising = (t) => t.every((x, i) => Number.isFinite(x) && x >= 0 && (!i || x > t[i - 1]));
const sung = (q) => text(q.chant) && text(q.artiste) && (q.deezerId || q.itunesId) && Array.isArray(q.notes) &&
  words(q.chant).flat().length === q.notes.length && rising([...q.notes, q.coupe, q.bout]) && q.bout <= 30.5;
/** Un même enregistrement peut servir à plusieurs questions. */
export const songId = (q) => `paroles-${q.itunesId ?? q.deezerId}`;

const RULES = {
  qcm: choice,
  insolite: choice,
  finale: choice,
  difficiles: choice,
  vraifaux: (q) => text(q.question) && typeof q.reponse === 'boolean',
  proche: (q) => text(q.question) && Number.isFinite(q.reponse),
  musiques: (q) => text(q.titre) && text(q.artiste),
  celebrites: (q) => text(q.nom),
  zooms: (q) => text(q.nom),
  gobelets: (q) => text(q.question) && text(q.icone),
  plusmoins: (q) => text(q.question) && Number.isFinite(q.reponse) && Number.isFinite(q.repere) && q.reponse !== q.repere,
  expressions: (q) => text(q.reponse) && text(q.sens),
  paroles: (q) => text(q.titre) && sung(q) && choice({ ...q, question: plainText(q.chant) }),
  turbo: (q) => text(q.question) && text(q.icone),
};

/** Lit le fichier. Une question mal écrite est ignorée et signalée, sans bloquer le jeu. */
export function loadContent(file = FILE) {
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`data/questions.json est illisible : ${e.message}`);
  }
  const content = {};
  const problems = [];
  for (const [key, valid] of Object.entries(RULES)) {
    content[key] = [];
    (raw[key] ?? []).forEach((q, i) => {
      if (valid(q)) content[key].push({ ...q, id: `${key}-${i}` });
      else problems.push(`${key}, élément n° ${i + 1} : ${JSON.stringify(q).slice(0, 100)}`);
    });
  }
  return { content, problems };
}

export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Tire n questions en alternant les niveaux. Une question ne revient jamais dans la même partie,
 *  et seulement quand tout le thème a été épuisé d'une partie à l'autre. */
export function draw(pool, n, used, current = new Set()) {
  let free = pool.filter((q) => !used.has(q.id));
  if (free.length < n) {
    pool.forEach((q) => { if (!current.has(q.id)) used.delete(q.id); });
    free = pool.filter((q) => !used.has(q.id));
  }
  const byLevel = new Map();
  for (const q of shuffle(free)) {
    const level = q.niveau ?? q.categorie ?? 'tous';
    if (!byLevel.has(level)) byLevel.set(level, []);
    byLevel.get(level).push(q);
  }
  const groups = shuffle([...byLevel.values()]);
  const picked = [];
  while (picked.length < n && groups.some((g) => g.length)) {
    for (const g of groups) if (g.length && picked.length < n) picked.push(g.pop());
  }
  picked.forEach((q) => { used.add(q.id); current.add(q.id); });
  return picked;
}
