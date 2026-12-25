// Le mouvement derrière le jeu : objets qui traversent, faisceaux, étoiles filantes, traîneau, secousses et éclairs.
import { $, h } from './common.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a);
const box = h('div', { id: 'motion', 'aria-hidden': 'true' });
const beams = h('div', { class: 'beams' }, h('i'), h('i'), h('i'), h('i'));
const flock = h('div', { class: 'flock' });
box.append(beams, flock);
const flash = h('div', { id: 'flash', 'aria-hidden': 'true' });
const vignette = h('div', { id: 'vignette', 'aria-hidden': 'true' });
document.body.append(box, vignette, flash);

let shown = '';
/** Les objets du moment flottent derrière la page, chacun à sa vitesse. */
export function scenery(icons) {
  const key = icons.join('');
  if (calm || key === shown) return;
  shown = key;
  flock.replaceChildren(...Array.from({ length: 14 }, (_, i) => {
    const time = rnd(11, 21);
    return h('span', { style: { '--y': `${(i * 7 + rnd(0, 6)) % 92}vh`, '--size': `${rnd(5, 12)}vh`, '--t': `${time}s`, '--late': `${-rnd(0, time)}s`, '--spin': `${rnd(-300, 300)}deg`, '--wave': `${rnd(-16, 16)}vh`, 'animation-direction': i % 2 ? 'reverse' : 'normal' } }, icons[i % icons.length]);
  }));
}

/** Suit la grosse caisse, à chaque image. */
let last = -1;
export function pulse(beat) {
  const v = calm ? 0 : Math.round(beat * 50) / 50;
  if (v === last) return;
  last = v;
  $('#stage').style.setProperty('--beat', v);
  beams.style.setProperty('--beat', v);
}

export function shake(force = 1) {
  if (calm) return;
  const s = force * 1.1;
  $('#stage').animate([0, -1, 1, -0.7, 0.6, -0.3, 0].map((k, i) => ({ transform: `translate(${k * s}vh, ${(i % 2 ? 0.5 : -0.5) * k * s}vh) rotate(${k * s * 0.25}deg)` })), { duration: 420 });
}

export function lightning(color = '#fff', force = 0.55) {
  if (calm) return;
  flash.style.background = color;
  flash.animate([{ opacity: force }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
}

/** Les cinq dernières secondes : le bord de l'écran rougit de plus en plus et bat à chaque seconde. `left` en secondes, ou null. */
export function alarm(left) {
  const on = left !== null && left <= 5 && left > 0;
  vignette.style.opacity = on ? Math.min(1, 0.3 + 0.1 * (5 - left) + 0.4 * (left % 1) ** 2) : 0;
}

/** De temps en temps, une étoile filante ou le traîneau passe au fond. Rend vrai quand c'est le traîneau. */
export function visitor() {
  if (calm || document.hidden) return false;
  const sleigh = Math.random() < 0.4;
  const el = sleigh ? h('div', { class: 'sleigh' }, '🦌🦌🛷') : h('div', { class: 'meteor' });
  el.style.setProperty('--top', `${rnd(4, sleigh ? 22 : 40)}vh`);
  if (!sleigh) el.style.left = `${rnd(10, 80)}vw`;
  box.append(el);
  setTimeout(() => el.remove(), sleigh ? 8000 : 1500);
  return sleigh;
}
