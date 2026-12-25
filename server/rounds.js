// Description des manches et barème. Toutes les durées sont en secondes.
// kind : choice (choix sur le téléphone), buzzer, tap (course), sing (chanteur noté par la salle), number.
// poll : pas de bonne réponse, la majorité gagne. acteur : un joueur est appelé sur scène.
export const ROUNDS = {
  karaoke: {
    nom: 'Coupez le son !', icone: '🎤', kind: 'sing', source: 'musiques', duree: 28, lecture: 7, acteur: true,
    regle: 'Tout le monde chante avec la musique. Quand elle se coupe, le joueur désigné continue seul, et la salle lui donne une note !',
  },
  quizson: {
    nom: 'C\'est quoi, ce tube ?', icone: '🎧', kind: 'choice', source: 'musiques', duree: 15, lecture: 3,
    regle: 'Écoute et choisis la bonne réponse sur ton téléphone. Attention, la musique peut dérailler !',
  },
  blindtest: {
    nom: 'Blindtest', icone: '🎵', kind: 'buzzer', source: 'musiques', duree: 30, lecture: 4,
    regle: 'Buzze dès que tu reconnais le morceau et réponds à voix haute. Parti au ralenti ou en accéléré, il revient peu à peu à la vitesse normale.',
  },
  quidenous: {
    nom: 'Qui de nous ?', icone: '👀', kind: 'choice', source: 'quidenous', duree: 20, lecture: 4, poll: true,
    regle: 'Vote pour un joueur de la salle. Tu gagnes si tu votes comme la majorité, et la star du vote gagne aussi !',
  },
  majorite: {
    nom: 'Tous pareils ?', icone: '🐑', kind: 'choice', source: 'majorite', duree: 15, lecture: 4, poll: true,
    regle: 'Pas de bonne réponse : tu gagnes si tu choisis comme le plus grand nombre.',
  },
  turbo: {
    nom: 'Traîneau turbo', icone: '🛷', kind: 'tap', source: 'turbo', duree: 10, lecture: 5,
    regle: 'Tape sur ton téléphone le plus vite possible pendant 10 secondes !',
  },
  mime: {
    nom: 'Mime mystère', icone: '🤹', kind: 'choice', source: 'mimes', duree: 30, lecture: 9, acteur: true,
    regle: 'Un joueur reçoit un mot secret et le mime, sans parler. Les autres choisissent parmi quatre réponses.',
  },
  emojis: {
    nom: 'Emojis mystère', icone: '🕵️', kind: 'choice', source: 'emojis', duree: 15, lecture: 3,
    regle: 'Un film, une chanson ou une expression se cache derrière les emojis. Choisis vite !',
  },
  celebrite: {
    nom: 'Célébrité floue', icone: '📸', kind: 'choice', source: 'celebrites', duree: 15, lecture: 3,
    regle: 'La photo devient nette peu à peu. Plus tu réponds tôt, plus tu gagnes.',
  },
  zoom: {
    nom: 'Zoom mystère', icone: '🔎', kind: 'buzzer', source: 'zooms', duree: 20, lecture: 4,
    regle: 'Un détail énorme, puis l\'image recule. Buzze dès que tu reconnais ce que c\'est.',
  },
  qcm: {
    nom: 'Question insolite', icone: '🧠', kind: 'choice', source: 'insolite', duree: 15, lecture: 4,
    regle: 'Choisis la bonne réponse sur ton téléphone. Plus tu es rapide, plus tu gagnes. Une erreur coûte des points, surtout si elle est précipitée.',
  },
  culture: {
    nom: 'Culture générale', icone: '🎓', kind: 'choice', source: 'qcm', duree: 15, lecture: 5,
    regle: 'Choisis la bonne réponse sur ton téléphone. Une erreur coûte des points, surtout si elle est précipitée.',
  },
  vraifaux: {
    nom: 'Vrai ou faux de Noël', icone: '🎄', kind: 'choice', source: 'vraifaux', duree: 8, lecture: 5,
    regle: 'Vrai ou faux ? Tu as 8 secondes pour répondre.',
  },
  proche: {
    nom: 'Le plus proche', icone: '🎯', kind: 'number', source: 'proche', duree: 30, lecture: 6,
    regle: 'Donne une estimation. Les plus proches de la vérité gagnent le plus de points.',
  },
  finale: {
    nom: 'La finale', icone: '🏆', kind: 'choice', source: 'finale', duree: 20, lecture: 5, mult: 2, mise: 12,
    regle: 'Les points comptent double. Avant chaque question, mise une partie de tes points : gagnée si tu as juste, perdue sinon.',
  },
};

/** Manche mélangée : poids de chaque thème pour 15 questions. */
export const MIX = { karaoke: 2, quizson: 2, blindtest: 2, quidenous: 2, majorite: 1, turbo: 1, mime: 1, emojis: 1, celebrite: 1, zoom: 1, qcm: 1, culture: 1, vraifaux: 1, proche: 1 };
/** Trop scolaires pour une fête : décochés au départ, l'admin peut les remettre. */
export const DEFAULT_THEMES = Object.keys(MIX).filter((t) => !['culture', 'vraifaux', 'proche'].includes(t));
export const MIX_ROUND = {
  nom: 'Grand mélange', icone: '🎲',
  regle: 'On chante, on mime, on vote, on fait la course… Garde ton téléphone en main, on ne sait jamais ce qui arrive !',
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
/** Vitesse de départ des musiques ; elle glisse ensuite jusqu'à la vitesse normale. */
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

/** Vote : récompense de la majorité et de la star élue. */
export const POLL_POINTS = 600;
export const STAR_POINTS = 400;
/** Karaoké : la moyenne des notes (1 à 5) fait le score, et chaque juré est remercié. */
export const singPoints = (average) => Math.round(average * 200);
export const JURY_POINTS = 100;
/** Série de bonnes réponses : bonus à partir de la troisième. */
export const streakBonus = (n) => (n < 3 ? 0 : 100 * Math.min(3, n - 2));

/** Le plus proche et la course : points selon le rang. */
export function rankPoints(rank) {
  return [1000, 800, 650, 500, 400, 300, 250, 200, 150][rank - 1] ?? 100;
}
