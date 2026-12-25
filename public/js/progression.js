// Courbes qui suivent le chrono, sans aucun palier. « part » est la part de temps restante, de 1 à 0.

const SETTLED = 0.8; // la musique est à sa vitesse normale aux 80 % du temps

/** Vitesse de lecture : elle part de `from` et glisse régulièrement, à l'oreille, jusqu'à 1. */
export const speedAt = (from, part) => from ** Math.max(0, 1 - (1 - part) / SETTLED);

/** Part du morceau déjà jouée (en unité de durée de question), pour reprendre au bon endroit. */
export function played(from, part) {
  const n = 60; const step = (1 - part) / n;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += speedAt(from, 1 - (i + 0.5) * step) * step;
  return sum;
}

/** Rayon du flou, de 0,113 à 0 (en hauteurs de photo). */
export const blurAt = (part) => (0.113 * (8 ** part - 1)) / 7;

/** Points d'une bonne réponse : 1000 tout de suite, 200 à la dernière seconde. Le même calcul sert au serveur et à l'affichage. */
export const worth = (part) => Math.round(200 + 800 * Math.min(1, Math.max(0, part)));
/** Points perdus en cas d'erreur : 300 tout de suite, 100 à la dernière seconde. Répondre au hasard très vite coûte donc cher. */
export const penalty = (part) => Math.round(100 + 200 * Math.min(1, Math.max(0, part)));

/** Place des trois gobelets pendant le mélange. `t` va de 0 à 1 et le rythme accélère. x : place (0 à 2), y : hauteur de l'arc. */
export function cupsAt(swaps, t) {
  const at = swaps.length * (0.6 * t + 0.4 * t * t);
  const slots = [0, 1, 2]; // gobelet présent à chaque place
  const done = Math.min(swaps.length, Math.floor(at + 1e-9));
  for (const [a, b] of swaps.slice(0, done)) [slots[a], slots[b]] = [slots[b], slots[a]];
  const cups = [];
  slots.forEach((cup, x) => { cups[cup] = { x, y: 0 }; });
  if (done < swaps.length) {
    const [a, b] = swaps[done];
    const f = (1 - Math.cos(Math.PI * Math.max(0, at - done))) / 2;
    const arc = Math.sin(Math.PI * f);
    cups[slots[a]] = { x: a + (b - a) * f, y: arc };
    cups[slots[b]] = { x: b + (a - b) * f, y: -arc };
  }
  return { cups, done };
}

/** La page de présentation : comment on joue, puis ce que rapporte et coûte une réponse. La même sur l'écran et les téléphones. */
export const guide = (count) => ({
  jeu: [['📺', 'Regarde la question sur le grand écran'], ['📱', 'Réponds sur ton téléphone'], ['🏆', `Après ${count} questions, le plus de points gagne`]],
  points: [
    ['ok', '✅', 'Bonne réponse', `+${worth(1)} à +${worth(0)}`, 'Plus tu es rapide, plus tu gagnes'],
    ['ko', '❌', 'Mauvaise réponse', `−${penalty(1)} à −${penalty(0)}`, 'Répondre trop vite au hasard coûte cher'],
    ['nul', '🤷', 'Pas de réponse', '0', 'Tu ne perds rien, sauf ta mise en finale'],
    ['bis', '🔥', 'Question difficile et finale', 'Points ×2', 'Les gains doublent, jamais la perte'],
    ['plus', '⚡', '3 bonnes réponses de suite', '+100', 'Puis +200, et +300 ensuite'],
  ],
});
