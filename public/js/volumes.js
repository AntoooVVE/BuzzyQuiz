// Réglage des volumes du grand écran, partagé par l'admin et la page de test.
import { $, h } from './common.js';

const KEY = 'quiz-volumes';
const NAMES = { musique: 'Musiques et clips', ambiance: 'Fond sonore', effets: 'Bruitages' };

/** `send` reçoit { musique, ambiance, effets } en pourcentage ; 100 est le niveau équilibré. */
export function mixer(box, send) {
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(value())); } catch { /* navigation privée */ } };
  const value = () => Object.fromEntries(Object.keys(NAMES).map((k) => [k, Number($(`[name=${k}]`, box).value)]));
  const label = (input) => { input.nextElementSibling.textContent = `${input.value} %`; };
  box.replaceChildren(h('fieldset', { class: 'mixer' }, h('legend', {}, 'Volumes du grand écran'), Object.entries(NAMES).map(([k, name]) => h('label', {}, h('span', {}, name),
    h('input', { type: 'range', name: k, min: 0, max: 150, step: 5, value: 100, oninput(e) { label(e.target); send(value()); save(); } }), h('output', {}, '100 %')))));
  return {
    /** Affiche les volumes du serveur, sans gêner un réglage en cours. */
    show(sons) {
      for (const [k, v] of Object.entries(sons)) {
        const input = $(`[name=${k}]`, box);
        if (document.activeElement !== input && Number(input.value) !== v) { input.value = v; label(input); }
      }
    },
    /** Le serveur oublie tout en redémarrant : on lui redonne les derniers réglages de ce navigateur. */
    recall() {
      try { const old = JSON.parse(localStorage.getItem(KEY)); if (old) send(old); } catch { /* rien d'enregistré */ }
    },
  };
}
