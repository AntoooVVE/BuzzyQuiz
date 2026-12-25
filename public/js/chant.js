// Karaoké : découpage des paroles et des notes. Le même calcul sert au contrôle des questions et au grand écran.

/** « Au clair de la lu|ne » : un « | » coupe un mot en syllabes. Rend la liste des mots, chacun en syllabes. */
export const words = (chant) => chant.replace(/ ([?!:»])/g, '\u00a0$1').split(' ').map((w) => w.split('|'));
export const plainText = (chant) => chant.replaceAll('|', '');

const TONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const NOTE = /^([A-G])(#?)([,']?)(?::([\d.]+))?$/;
export const isTune = (v) => typeof v === 'string' && v.split(' ').every((n) => NOTE.test(n));

/** « G,:.5 A' C:2 » : note, « , » pour l'octave du dessous, « ' » pour celle du dessus, et durée en temps. */
export function readTune(text) {
  let at = 0;
  return text.split(' ').map((n) => {
    const [, l, sharp, oct, len] = n.match(NOTE);
    const note = { tone: TONES[l] + (sharp ? 1 : 0) + (oct === ',' ? -12 : oct ? 12 : 0), at, len: Number(len ?? 1) };
    at += note.len;
    return note;
  });
}

const MAJOR = [[0, 4, 7], [5, 9, 0], [7, 11, 2]];
const MINOR = [[9, 0, 4], [2, 5, 9], [4, 8, 11]];

/** Choisit l'accord qui va le mieux à chaque mesure. `levee` : temps chantés avant le premier temps fort. */
export function harmony(notes, { size, levee = 0, mineur = false }) {
  const family = mineur ? MINOR : MAJOR;
  const end = notes.at(-1).at + notes.at(-1).len - levee;
  const out = [];
  for (let from = 0; from < end - 0.01; from += size) {
    const score = family.map((chord, i) => notes.reduce((sum, n) => {
      const start = n.at - levee;
      const common = Math.min(start + n.len, from + size) - Math.max(start, from);
      const strong = Math.abs(start - from) < 0.01 ? 1.5 : 1;
      return common > 0 && chord.includes((n.tone + 24) % 12) ? sum + common * strong : sum;
    }, i === 0 ? size * 0.12 : 0));
    out.push(family[score.indexOf(Math.max(...score))]);
  }
  return out;
}
export const vamp = (mineur) => { const [a, b, c] = mineur ? MINOR : MAJOR; return [a, b, c, a]; };
