// Décor de l'accueil : bonnets sur les lettres, guirlande lumineuse et boules suspendues.
import { h } from './common.js';

const svg = (cls, code) => { const el = h('span', { class: cls, 'aria-hidden': 'true' }); el.innerHTML = code; return el; };

const HAT = '<svg viewBox="0 0 120 92"><path d="M16 72C20 34 44 8 70 10c24 2 36 20 36 40-8-8-15-11-23-10 7 9 11 20 12 32z" fill="#e3203c"/><path d="M52 18c-15 13-22 32-22 54h20c-2-22 0-39 14-58z" fill="#ff5a6e" opacity=".55"/><path d="M83 40c8-1 15 2 23 10-3-14-9-25-18-32 2 9 0 16-5 22z" fill="#a90f29"/><rect x="6" y="64" width="98" height="24" rx="12" fill="#fff"/><path d="M12 80q46 9 86 0-2 8-12 8H18q-6 0-6-8z" fill="#d5e0f2"/><circle cx="107" cy="55" r="12" fill="#fff"/><path d="M97 60a12 12 0 0 0 21 1q-10 6-21-1z" fill="#d5e0f2"/></svg>';

/** Titre centré, lettre par lettre ; un bonnet coiffe la première lettre des mots importants. */
export function festive(text) {
  let i = 0;
  return h('h1', { class: 'festive', 'aria-label': text }, text.split(' ').flatMap((w) => [h('span', { class: 'w', 'aria-hidden': 'true' }, [...w].map((c, k) => {
    const hat = k === 0 && w.length > 2;
    return h('b', { class: hat ? `hatted ${/\p{Lu}/u.test(c) ? 'cap' : 'low'}` : '', style: { '--i': i++ } }, c, hat && svg('hat', HAT));
  })), ' ']));
}

const LIGHTS = ['#ff4256', '#ffcb47', '#22c37a', '#ff8a2b', '#5aa9ff'];
/** Position en %, longueur du fil et taille en vh, couleurs, motif. */
const BALLS = [
  [3.5, 25, 12, '#ff5468', '#9c0c25', 'zig'], [10.5, 12, 8.5, '#ffd873', '#b86f00', 'dots'], [17, 4, 6.5, '#3ddc93', '#056338', 'band'],
  [83, 4, 6.5, '#ffd873', '#b86f00', 'zig'], [89.5, 11, 9, '#3ddc93', '#056338', 'dots'], [96.5, 27, 12, '#ff5468', '#9c0c25', 'band'],
];
const MARKS = {
  zig: '<path d="M4 58l12-12 12 12 12-12 12 12 12-12 12 12 12-12 8 8" fill="none" stroke="#fff" stroke-width="5" opacity=".9"/>',
  dots: '<g fill="#fff" opacity=".9"><circle cx="20" cy="56" r="5"/><circle cx="40" cy="61" r="5"/><circle cx="60" cy="61" r="5"/><circle cx="80" cy="56" r="5"/></g>',
  band: '<path d="M2 44q48 14 96 0v14q-48 14-96 0z" fill="#fff" opacity=".9"/>',
};

export function ornaments() {
  const ball = ([x, drop, size, light, dark, mark], i) => {
    const id = `boule${i}`;
    const el = svg('ball-in', `<svg viewBox="0 0 100 118"><defs><radialGradient id="${id}" cx=".34" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient><clipPath id="${id}c"><circle cx="50" cy="66" r="48"/></clipPath></defs><circle cx="50" cy="8" r="6" fill="none" stroke="#ffe39a" stroke-width="3"/><rect x="38" y="12" width="24" height="12" rx="3" fill="#ffd873"/><circle cx="50" cy="66" r="48" fill="url(#${id})"/><g clip-path="url(#${id}c)" transform="translate(0 12)">${MARKS[mark]}</g></svg>`);
    return h('div', { class: 'bauble', style: { left: `${x}%`, '--drop': `${drop}vh`, '--size': `${size}vh`, '--i': i } }, el);
  };
  // Guirlande : le fil fait six vagues, une ampoule tous les sixièmes de vague.
  const wire = Array.from({ length: 6 }, (_, k) => `${k ? '' : 'M0 1'}Q${k * 20 + 10} 11 ${(k + 1) * 20} 1`).join('');
  const bulbs = Array.from({ length: 36 }, (_, k) => {
    const t = ((k % 6) + 0.5) / 6;
    return h('i', { style: { left: `${((k + 0.5) / 36) * 100}%`, top: `${(1 + 20 * t * (1 - t)) * 0.9}vh`, '--c': LIGHTS[k % LIGHTS.length], '--i': k % 5 } });
  });
  return h('div', { id: 'decor', 'aria-hidden': 'true' }, svg('wire', `<svg viewBox="0 0 120 12" preserveAspectRatio="none"><path d="${wire}" fill="none" stroke="#0b3d27" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`), bulbs, BALLS.map(ball));
}
