// Description des manches et barème. Toutes les durées sont en secondes.
export const ROUNDS = {
  qcm: {
    nom: 'Culture générale', icone: '🧠', kind: 'choice', source: 'qcm', duree: 20, lecture: 6,
    regle: 'Choisis la bonne réponse sur ton téléphone. Plus tu es rapide, plus tu gagnes. Une erreur coûte des points, surtout si elle est précipitée.',
  },
  blindtest: {
    nom: 'Blindtest', icone: '🎵', kind: 'buzzer', source: 'musiques', duree: 30, lecture: 5,
    regle: 'Buzze dès que tu reconnais le morceau et réponds à voix haute. Vitesse normale, puis au ralenti, puis en accéléré !',
  },
  celebrite: {
    nom: 'Célébrité floue', icone: '📸', kind: 'buzzer', source: 'celebrites', duree: 20, lecture: 5,
    regle: 'La photo devient nette en 20 secondes. Buzze dès que tu sais : plus tu es rapide, plus tu gagnes.',
  },
  zoom: {
    nom: 'Zoom mystère', icone: '🔎', kind: 'buzzer', source: 'zooms', duree: 20, lecture: 6,
    regle: 'Un détail énorme, puis l\'image recule. Buzze dès que tu reconnais ce que c\'est.',
  },
  vraifaux: {
    nom: 'Vrai ou faux de Noël', icone: '🎄', kind: 'choice', source: 'vraifaux', duree: 8, lecture: 5,
    regle: 'Vrai ou faux ? Tu as 8 secondes pour répondre.',
  },
  emojis: {
    nom: 'Emojis mystère', icone: '🕵️', kind: 'buzzer', source: 'emojis', duree: 30, lecture: 5,
    regle: 'Un film, une chanson ou une expression se cache derrière les emojis. Buzze et réponds à voix haute.',
  },
  proche: {
    nom: 'Le plus proche', icone: '🎯', kind: 'number', source: 'proche', duree: 30, lecture: 6,
    regle: 'Donne une estimation. Les plus proches de la vérité gagnent le plus de points.',
  },
  finale: {
    nom: 'La finale', icone: '🏆', kind: 'choice', source: 'finale', duree: 20, lecture: 6, mult: 2, mise: 12,
    regle: 'Les points comptent double. Avant chaque question, mise une partie de tes points : gagnée si tu as juste, perdue sinon.',
  },
};

/** Manche mélangée : combien de questions de chaque thème pour 15 questions. */
export const MIX = { qcm: 3, blindtest: 3, celebrite: 2, zoom: 2, vraifaux: 2, emojis: 2, proche: 1 };
export const MIX_ROUND = {
  nom: 'Grand mélange', icone: '🎲',
  regle: 'Tout se mélange : musique, images, questions, emojis… Garde ton téléphone en main, on ne sait jamais ce qui arrive !',
};
export const MIX_NAMES = ['L\'échauffement', 'Ça commence à glisser', 'La tempête de neige', 'Le grand froid', 'La nuit la plus longue'];

/** Le classement s'affiche toutes les 5 questions, pour garder le rythme. */
export const BOARD_EVERY = 5;

export const TEAMS = [
  { nom: 'Les Rennes', icone: '🦌', couleur: '#d6303f' },
  { nom: 'Les Lutins', icone: '🧝', couleur: '#1f9d55' },
  { nom: 'Les Flocons', icone: '❄️', couleur: '#2f7fe0' },
  { nom: 'Les Étoiles', icone: '⭐', couleur: '#e2a21b' },
  { nom: 'Les Cadeaux', icone: '🎁', couleur: '#8e4ec6' },
];

export const WAGERS = [0, 10, 25, 50];
export const SPEEDS = [1, 0.5, 2];

/** Part du temps écoulé, entre 0 (tout de suite) et 1 (dernière seconde). */
const clamp = (x) => Math.min(1, Math.max(0, x));

/** QCM : +1000 à +500 si juste, -400 à -100 si faux. Les réponses hâtives fausses coûtent le plus. */
export function choicePoints(ok, part, mult = 1) {
  const t = clamp(part);
  return mult * (ok ? Math.round(1000 - 500 * t) : -Math.round(400 - 300 * t));
}

/** Buzzer : la photo rapporte de 1000 à 300 selon la rapidité, les autres manches un montant fixe. */
export function buzzerPoints(type, part) {
  return type === 'celebrite' || type === 'zoom' ? Math.round(1000 - 700 * clamp(part)) : 800;
}

/** Le plus proche : points selon le rang. */
export function rankPoints(rank) {
  return [1000, 800, 650, 500, 400, 300, 250, 200, 150][rank - 1] ?? 100;
}
