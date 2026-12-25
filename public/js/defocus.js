// Mise au point continue d'une photo.
// Un grand flou recalculé à chaque image est lourd et peut avancer par à-coups. On prépare donc une série
// de flous une seule fois, puis on fond en permanence l'un dans l'autre.
import { local } from './music.js';
import { blurAt } from './progression.js';

const HEIGHT = 720;
const cache = new Map();
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return [c, x]; };

/** Prépare les flous d'une photo ; à appeler dès la lecture de la question. */
export function focusLayers(token) {
  if (!cache.has(token)) {
    cache.set(token, build(token).catch(() => { cache.delete(token); return null; }));
    if (cache.size > 3) cache.delete(cache.keys().next().value);
  }
  return cache.get(token);
}

async function build(token) {
  const img = new Image();
  img.src = await local(token);
  await img.decode();
  const H = Math.min(HEIGHT, img.naturalHeight);
  const W = Math.round((H * img.naturalWidth) / img.naturalHeight);
  const [sharp, x] = sheet(W, H);
  x.drawImage(img, 0, 0, W, H);
  const layers = [{ blur: 0, c: sharp }];
  if (!('filter' in x)) return { W, H, layers };
  const base = Math.min(H, W / 0.8); // hauteur réellement visible dans le cadre 4:5
  const max = blurAt(1) * base;
  for (let blur = 0.6; ; blur = Math.min(max, blur * 1.3)) {
    layers.push({ blur, c: blurred(sharp, W, H, blur) });
    if (blur >= max) break;
  }
  return { W, H, layers, base };
}

/** Flou calculé en petit, avec des bords en miroir pour ne pas les assombrir. */
function blurred(src, W, H, blur) {
  const f = Math.min(1, 5 / blur);
  const w = Math.ceil(W * f); const h = Math.ceil(H * f);
  const pad = Math.min(w, h, Math.ceil(blur * f * 3) + 1);
  const [wide, p] = sheet(w + 2 * pad, h + 2 * pad);
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
    p.setTransform(i ? -1 : 1, 0, 0, j ? -1 : 1, pad + (i ? (i + 1) * w : 0), pad + (j ? (j + 1) * h : 0));
    p.drawImage(src, 0, 0, w, h);
  }
  const [out, o] = sheet(w, h);
  o.filter = `blur(${blur * f}px)`;
  o.drawImage(wide, -pad, -pad);
  return out;
}

/** Photo dont paint(part) règle la netteté : 1 = très floue, 0 = nette. */
export function softPhoto(token, start) {
  const [canvas, x] = sheet(1, 1);
  let set = null; let part = start; let drawn = null;
  const draw = () => {
    if (!set || drawn === part) return;
    drawn = part;
    const { W, H, layers, base } = set;
    if (layers.length === 1) {
      x.drawImage(layers[0].c, 0, 0);
      canvas.style.filter = `blur(${blurAt(part) * 62}vh)`;
      return;
    }
    const blur = blurAt(part) * base;
    let i = layers.findIndex((l) => l.blur >= blur);
    if (i < 0) i = layers.length - 1;
    x.globalAlpha = 1;
    x.drawImage(layers[Math.max(0, i - 1)].c, 0, 0, W, H);
    if (i) {
      const a = layers[i - 1].blur ** 2;
      x.globalAlpha = Math.min(1, (blur ** 2 - a) / (layers[i].blur ** 2 - a));
      x.drawImage(layers[i].c, 0, 0, W, H);
    }
    canvas.style.filter = `saturate(${(1 + part).toFixed(3)})`;
  };
  canvas.paint = (p) => { part = p; draw(); };
  focusLayers(token).then((s) => {
    if (!s) return;
    set = s;
    canvas.width = s.W; canvas.height = s.H;
    x.imageSmoothingQuality = 'high';
    draw();
  });
  return canvas;
}
