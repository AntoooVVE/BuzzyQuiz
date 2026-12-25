// Neige légère et confettis sur un seul canevas.
export function createFlakes(count) {
  const canvas = document.createElement('canvas');
  canvas.className = 'flakes';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rnd = (a, b) => a + Math.random() * (b - a);
  let w; let hgt; let confetti = [];
  const size = () => { w = canvas.width = innerWidth; hgt = canvas.height = innerHeight; };
  size();
  addEventListener('resize', size);
  const flakes = Array.from({ length: calm ? 0 : count }, () => ({ x: Math.random(), y: Math.random(), r: rnd(0.0012, 0.0042), v: rnd(0.02, 0.055), p: rnd(0, 7) }));
  const COLORS = ['#d6303f', '#f0bd4a', '#f7f5ea', '#1b8a4b', '#2a72d8'];
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, hgt);
    ctx.fillStyle = 'rgba(247,245,234,.6)';
    for (const f of flakes) {
      f.y += f.v * dt;
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      ctx.beginPath();
      ctx.arc((f.x + Math.sin(now / 2400 + f.p) * 0.012) * w, f.y * hgt, Math.max(1, f.r * hgt), 0, 7);
      ctx.fill();
    }
    confetti = confetti.filter((c) => c.y < hgt + 30);
    for (const c of confetti) {
      c.vy += hgt * 0.55 * dt; c.vx *= 0.985; c.x += c.vx * dt; c.y += Math.min(c.vy, hgt * 0.42) * dt; c.a += c.va * dt;
      ctx.save();
      ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(1, Math.cos(c.a * 2));
      ctx.fillStyle = c.c; ctx.fillRect(-c.s, -c.s / 2, c.s * 2, c.s);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    burst(n = 160) {
      if (calm) return;
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        confetti.push({ x: left ? 0 : w, y: hgt * 0.75, vx: (left ? 1 : -1) * rnd(0.15, 0.95) * w, vy: -rnd(0.4, 1.1) * hgt, a: rnd(0, 7), va: rnd(-7, 7), s: rnd(0.004, 0.009) * hgt, c: COLORS[i % COLORS.length] });
      }
      if (confetti.length > 700) confetti = confetti.slice(-700);
    },
  };
}
