// Karaoké : découpage des paroles en syllabes, et notes des airs joués en fond.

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

/** La vraie chanson démarre un peu avant la phrase, puis se tait au blanc. Instants en secondes dans l'extrait. */
export const songFrom = (tune) => Math.max(0, tune.notes[0] - (tune.elan ?? 1.8));
export const songSeconds = (tune) => tune.coupe - songFrom(tune);
/** À la réponse, on reprend les derniers mots pour retomber sur la fin. */
export const songBack = (tune) => Math.max(tune.notes[0], tune.coupe - 2.6);
