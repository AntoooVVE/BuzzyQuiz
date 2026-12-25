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
