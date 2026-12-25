// Le son dessine un cristal de neige : six branches dont chaque rameau suit une fréquence.
import { spectrum } from './music.js';

export function crystal() {
  const c = document.createElement('canvas');
  c.className = 'crystal';
  c.width = 1000; c.height = 1000;
  const ctx = c.getContext('2d');
  const N = 26;
  const level = new Float32Array(N);
  let spin = 0; let seen = false;
  (function frame() {
    if (c.isConnected) seen = true; else if (seen) return;
    const { data, energy } = spectrum();
    const css = getComputedStyle(document.body);
    const A = css.getPropertyValue('--a'); const B = css.getPropertyValue('--b');
    for (let i = 0; i < N; i++) {
      const bin = Math.floor(2 + (i / N) ** 1.7 * 190);
      const v = data ? data[bin] / 255 : 0;
      level[i] += (Math.max(0.07 + 0.05 * Math.sin(performance.now() / 700 + i), v) - level[i]) * 0.3;
    }
    spin += 0.0016 + energy * 0.012;
    ctx.clearRect(0, 0, 1000, 1000);
    ctx.save();
    ctx.translate(500, 500);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 480);
    glow.addColorStop(0, `color-mix(in srgb, ${A} ${Math.round(30 + energy * 50)}%, transparent)`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(-500, -500, 1000, 1000);
    ctx.rotate(spin);
    const grad = ctx.createRadialGradient(0, 0, 40, 0, 0, 470);
    grad.addColorStop(0, '#fff'); grad.addColorStop(0.4, A); grad.addColorStop(1, B);
    ctx.strokeStyle = grad; ctx.lineCap = 'round';
    const reach = 250 + level[2] * 200;
    for (let arm = 0; arm < 6; arm++) {
      ctx.rotate(Math.PI / 3);
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -reach); ctx.stroke();
      for (let i = 0; i < N; i++) {
        const y = -(55 + (i / N) * (reach - 60));
        const len = level[i] * 210 * (1 - (i / N) * 0.45);
        ctx.lineWidth = 7 - (i / N) * 3;
        ctx.beginPath(); ctx.moveTo(-len * 0.86, y - len * 0.5); ctx.lineTo(0, y); ctx.lineTo(len * 0.86, y - len * 0.5); ctx.stroke();
      }
    }
    ctx.restore();
    requestAnimationFrame(frame);
  }());
  return c;
}
