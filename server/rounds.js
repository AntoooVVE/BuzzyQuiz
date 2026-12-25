import { penalty, worth } from '../public/js/progression.js';

// Description des manches et barème. Toutes les durées sont en secondes.
// kind : choice (choix sur le téléphone), buzzer, tap (course), number.
// etapes : la règle en deux temps, montrée avant la première question du jeu. consigne : le rappel des fois suivantes.
export const ROUNDS = {
  quizson: {
    nom: 'C\'est quoi, ce tube ?', icone: '🎧', kind: 'choice', source: 'musiques', lecture: 0,
    regle: 'Écoute et choisis la bonne réponse sur ton téléphone. Attention, la musique peut dérailler !',
    consigne: 'Écoute, puis choisis sur ton téléphone.',
    etapes: [['👂', 'Écoute la musique'], ['📱', 'Choisis la réponse sur ton téléphone']],
  },
  blindtest: {
    nom: 'Blindtest', icone: '🎵', kind: 'buzzer', source: 'musiques', lecture: 0,
    regle: 'Buzz dès que tu reconnais le morceau et réponds à voix haute. Une erreur trop rapide coûte plus cher : de 300 à 100 points. Parti au ralenti ou en accéléré, il revient peu à peu à la vitesse normale.',
    consigne: 'Buzz dès que tu reconnais, puis réponds à voix haute.',
    etapes: [['👂', 'Écoute la musique'], ['🔴', 'Buzz dès que tu la reconnais, et réponds à voix haute']],
  },
  turbo: {
    nom: 'Traîneau turbo', icone: '🛷', kind: 'tap', source: 'turbo', duree: 10, lecture: 5,
    regle: 'Tape sur ton téléphone le plus vite possible pendant 10 secondes !',
    consigne: 'Tape sur ton téléphone le plus vite possible !',
    etapes: [['📱', 'Prends ton téléphone à deux mains'], ['👆', 'Tape l\'écran le plus vite possible pendant 10 secondes']],
  },
  celebrite: {
    nom: 'Célébrité floue', icone: '📸', kind: 'choice', source: 'celebrites', lecture: 0,
    regle: 'La photo devient nette peu à peu. Plus tu réponds tôt, plus tu gagnes.',
    consigne: 'La photo devient nette : trouve qui c\'est.',
    etapes: [['📸', 'La photo devient nette peu à peu'], ['📱', 'Choisis le nom sur ton téléphone']],
  },
  zoom: {
    nom: 'Zoom mystère', icone: '🔎', kind: 'buzzer', source: 'zooms', lecture: 0,
    regle: 'Un détail énorme, puis l\'image recule. Buzz dès que tu reconnais ce que c\'est. Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'Buzz dès que tu reconnais, puis réponds à voix haute.',
    etapes: [['🔎', 'Un détail énorme, puis l\'image recule'], ['🔴', 'Buzz dès que tu reconnais, et réponds à voix haute']],
  },
  qcm: {
    nom: 'Question insolite', icone: '🧠', kind: 'choice', source: 'insolite', lecture: 6,
    regle: 'Choisis la bonne réponse sur ton téléphone. Plus tu es rapide, plus tu gagnes. Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'Lis bien, puis choisis parmi quatre réponses.',
    etapes: [['👀', 'Lis la question sur l\'écran'], ['📱', 'Choisis parmi quatre réponses']],
  },
  culture: {
    nom: 'Culture générale', icone: '🎓', kind: 'choice', source: 'qcm', lecture: 6,
    regle: 'Choisis la bonne réponse sur ton téléphone. Plus tu es rapide, plus tu gagnes. Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'Lis bien, puis choisis parmi quatre réponses.',
    etapes: [['👀', 'Lis la question sur l\'écran'], ['📱', 'Choisis parmi quatre réponses']],
  },
  difficile: {
    nom: 'Question difficile', icone: '🔥', kind: 'choice', source: 'difficiles', lecture: 7, mult: 2,
    regle: 'Des questions corsées, et les points comptent double ! Une erreur ne coûte pas plus cher que d\'habitude.',
    consigne: 'Difficile, mais les points comptent double !',
    etapes: [['🔥', 'Une question plus difficile que les autres'], ['✌️', 'Bonne réponse : tes points sont doublés']],
  },
  vraifaux: {
    nom: 'Vrai ou faux', icone: '🤔', kind: 'choice', source: 'vraifaux', lecture: 6,
    regle: 'On te dit quelque chose d\'étonnant. À toi de décider : vrai ou faux ? Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'Vrai ou faux ? Réponds sur ton téléphone.',
    etapes: [['👀', 'Lis la phrase sur l\'écran'], ['🤔', 'Vrai ou faux ? Choisis sur ton téléphone']],
  },
  proche: {
    nom: 'Le plus proche', icone: '🎯', kind: 'number', source: 'proche', lecture: 6,
    regle: 'Donne une estimation. Les plus proches de la vérité gagnent le plus de points.',
    consigne: 'Écris ton estimation sur ton téléphone.',
    etapes: [['👀', 'Lis la question sur l\'écran'], ['🎯', 'Écris un nombre : le plus proche gagne']],
  },
  gobelets: {
    nom: 'Le jeu des gobelets', icone: '🥤', kind: 'choice', source: 'gobelets', lecture: 8,
    regle: 'Un cadeau est caché sous un gobelet, puis les gobelets se mélangent. Ne le quitte pas des yeux !',
    consigne: 'Ne le quitte pas des yeux !',
    etapes: [['🎁', 'Repère le gobelet qui cache le cadeau'], ['👀', 'Suis-le des yeux, puis choisis le bon']],
  },
  plusmoins: {
    nom: 'Plus ou moins', icone: '⚖️', kind: 'choice', source: 'plusmoins', lecture: 6,
    regle: 'Un nombre s\'affiche. La vraie réponse est-elle plus grande ou plus petite ? Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'La vraie réponse est-elle au-dessus ou en dessous ?',
    etapes: [['🔢', 'Un nombre s\'affiche sur l\'écran'], ['⚖️', 'La vraie réponse : plus, ou moins ?']],
  },
  expression: {
    nom: 'Expression mystère', icone: '💬', kind: 'buzzer', source: 'expressions', lecture: 0,
    regle: 'Une expression française se dévoile lettre par lettre. Buzz dès que tu l\'as trouvée. Une erreur trop rapide coûte plus cher : de 300 à 100 points.',
    consigne: 'Buzz dès que tu as l\'expression, puis dis-la à voix haute.',
    etapes: [['🔤', 'Les lettres apparaissent une par une'], ['🔴', 'Buzz dès que tu as trouvé, et dis l\'expression']],
  },
  paroles: {
    nom: 'N\'oubliez pas les paroles', icone: '🎤', kind: 'choice', source: 'paroles', lecture: 5,
    regle: 'Karaoké ! Suivez les paroles et chantez tous ensemble. La chanson s\'arrête : choisis la suite.',
    consigne: 'Chantez tous ensemble, puis choisis la suite !',
    etapes: [['🎤', 'Chantez avec la musique et les paroles'], ['📱', 'La chanson s\'arrête : choisis la suite']],
  },
  finale: {
    nom: 'La finale', icone: '🏆', kind: 'choice', source: 'finale', lecture: 6, mult: 2, mise: 14,
    regle: 'Les points comptent double. Avant chaque question, mise une partie de tes points : gagnée si tu as juste, perdue sinon.',
    consigne: 'Lis bien : les points comptent double !',
    etapes: [['🎁', 'Mise une partie de tes points'], ['🏆', 'Réponds juste pour gagner ta mise']],
  },
};

/** Manche mélangée : poids de chaque thème pour 15 questions. */
export const MIX = { quizson: 3, blindtest: 1, paroles: 1, gobelets: 1, expression: 1, plusmoins: 1, celebrite: 1, zoom: 1, turbo: 1, qcm: 1, vraifaux: 1, proche: 1, culture: 1, difficile: 2 };
/** Trop scolaire pour une fête : décoché au départ, l'admin peut le remettre. */
export const DEFAULT_THEMES = Object.keys(MIX);
export const MIX_ROUND = {
  nom: 'Grand mélange', icone: '🎲',
  regle: 'On chante, on devine, on fait la course… Garde ton téléphone en main, on ne sait jamais ce qui arrive !',
};
/** Nom de la manche quand il n'y en a qu'une. */
export const ONE_ROUND = 'Le grand quiz';
export const MIX_NAMES = ['L\'échauffement', 'Ça commence à glisser', 'La tempête de neige', 'Le grand froid', 'La nuit la plus longue'];

/** Durée des étapes où l'on regarde sans jouer, quand l'enchaînement automatique est actif. */
export const AUTO = { intro: 8, reveal: 6, board: 5, roundwin: 7 };
/** La page qui explique le jeu et les points, avant les règles des épreuves. */
export const GUIDE = 15;
/** Le clip et la fin de la chanson méritent bien plus de temps ; la musique continue ensuite pendant le classement. */
export const REVEAL = { blindtest: 15, quizson: 15, paroles: 12 };
/** Avant la première question, les règles de toutes les épreuves s'enchaînent : durée de chacune. */
export const EXPLAIN = 8;
/** Multiplie toutes les durées sauf celle des questions elles-mêmes. */
export const RYTHMES = { tranquille: 1.35, normal: 1, rapide: 0.65 };

/** Nombre d'échanges des gobelets : le mélange s'accélère au fil de la partie. `at` va de 0 à 1. */
export const swapsFor = (at) => 12 + Math.round(6 * at);
/** Expression mystère : part du temps où toutes les lettres prévues sont sorties, et moment de l'indice. */
export const LETTERS = { until: 0.85, shown: 0.75, hint: 0.45 };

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

/** Choix et buzzer : 1000 à 200 points selon la rapidité, et une erreur en coûte 300 à 100. La perte n'est jamais doublée. `part` : temps écoulé, de 0 à 1. */
export const answerPoints = (ok, part, mult = 1) => (ok ? mult * worth(1 - part) : -penalty(1 - part));

/** Série de bonnes réponses : bonus à partir de la troisième. */
export const streakBonus = (n) => (n < 3 ? 0 : 100 * Math.min(3, n - 2));

/** Le plus proche et la course : points selon le rang. */
export function rankPoints(rank) {
  return [1000, 800, 650, 500, 400, 300, 250, 200, 150][rank - 1] ?? 100;
}
