// Décor vivant : aurores, étoiles, montagnes, sapins et neige, calculés par la carte graphique.
// Il prend les couleurs du thème, vibre avec la musique et encaisse les buzz.
const FRAG = `
precision highp float;
uniform vec2 uR; uniform float uT, uE, uD, uP, uS; uniform vec3 uA, uB;
float h1(float n){return fract(sin(n)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float ridge(float x){return n1(x)*.55+n1(x*2.3+7.)*.28+n1(x*5.1+3.)*.12+n1(x*13.)*.05;}
float pines(vec2 p,float s,float seed){
  float c=floor(p.x*s);float x=fract(p.x*s)-.5;float r=h1(c+seed);
  float y=p.y*s/(.75+r*.9);if(y<0.)return 1.;if(y>1.)return 0.;
  float w=(1.-y)*.46*(.5+.5*(1.-fract(y*5.)));return smoothstep(.02,-.02,abs(x+(r-.5)*.2)-w);}
vec3 aurora(vec2 p){
  vec3 c=vec3(0.);
  for(int i=0;i<3;i++){float k=float(i);
    float t=uT*(.05+.02*k);
    float wave=.52+.13*k+.16*(n2(vec2(p.x*1.1+t+k*4.,t*.7))-.5)+.05*sin(p.x*3.+uT*.25+k);
    float d=p.y-wave;
    float rays=.45+.75*n2(vec2(p.x*(16.+k*7.)+t*9.,k*9.+uT*.12));
    float body=exp(-max(d,0.)*(5.2-uE*2.2))*smoothstep(-.05,.02,d);
    c+=mix(uA,uB,clamp(d*2.6+.25*k,0.,1.))*body*rays*(.62-.13*k);}
  return c*(1.+uE*1.5);}
void main(){
  vec2 uv=gl_FragCoord.xy/uR;float asp=uR.x/uR.y;vec2 p=vec2(uv.x*asp,uv.y);
  vec2 q=p-vec2(asp*.5,.5);float dist=length(q);
  float ring=uP>0.?exp(-pow((dist-(1.-uP)*1.6)*9.,2.))*uP:0.;
  vec2 still=p;
  p+=normalize(q+1e-4)*ring*.06;
  vec3 col=mix(vec3(.018,.036,.09),vec3(.008,.014,.04),uv.y);
  col+=mix(uB,uA,.5)*.16*exp(-uv.y*3.2);
  vec2 sg=p*60.;float sr=h2(floor(sg));
  col+=step(.965,sr)*smoothstep(.16,0.,length(fract(sg)-.5))*(.45+.55*sin(uT*1.6+sr*90.))*smoothstep(.25,.7,uv.y);
  col+=aurora(p);
  float m1=.17+.2*ridge(p.x*1.5+uT*.006);
  float cap=smoothstep(m1-.05,m1,p.y+.03*n2(p*24.));
  col=mix(col,mix(vec3(.02,.045,.1),vec3(.2,.27,.42)+uA*.13,cap),smoothstep(m1+.004,m1-.002,p.y));
  float m2=.1+.12*ridge(p.x*2.1+20.+uT*.012);
  col=mix(col,vec3(.016,.034,.075)+uB*.035,smoothstep(m2+.003,m2-.003,p.y));
  float g=.035+.03*n1(p.x*2.+uT*.02);
  col=mix(col,vec3(.008,.02,.04),pines(vec2(p.x+uT*.004,p.y-g*.9),13.,3.));
  col=mix(col,vec3(.003,.009,.02),pines(vec2(p.x+uT*.008,p.y-g*.2+.02),7.5,9.));
  for(int i=0;i<5;i++){float k=float(i);float s=20.-k*3.6;
    vec2 f=vec2(still.x+sin(uT*.3+k*2.)*.02,still.y+uS*(.06+.032*k))*s;
    vec2 id=floor(f);float r=h2(id+k*17.);
    vec2 o=fract(f)-.5-(vec2(r,fract(r*13.))-.5)*.6;
    col+=step(.8,r)*smoothstep(.09+.02*k,.0,length(o))*(.24+.1*k);}
  col*=1.-uD*.62;
  col+=ring*mix(uA,vec3(1.),.45)*1.1;
  col*=1.-.4*dot(uv-.5,uv-.5);
  gl_FragColor=vec4(pow(col,vec3(.92)),1.);
}`;

const rgb = (css) => {
  const m = css.match(/[\d.]+/g)?.map(Number) ?? [30, 215, 150];
  return m.slice(0, 3).map((v) => (css.startsWith('color(') ? v : v / 255));
};

export function createWorld(getEnergy = () => 0) {
  const canvas = document.createElement('canvas');
  canvas.id = 'world';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const world = { dim: 0, asleep: false, pulse(v = 1) { pulse = v; } };
  let pulse = 0; let dim = 0; let energy = 0;
  const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
  if (!gl) { document.body.classList.add('noworld'); return world; }
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn('Décor simplifié', gl.getProgramInfoLog(prog)); document.body.classList.add('noworld'); return world; }
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uR', 'uT', 'uE', 'uD', 'uP', 'uS', 'uA', 'uB'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  // La résolution baisse d'elle-même si le PC peine à suivre.
  let quality = 0.62; let slow = 0;
  const size = () => {
    const k = Math.min(1, 1280 / innerWidth) * quality;
    canvas.width = Math.round(innerWidth * k); canvas.height = Math.round(innerHeight * k);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  size();
  addEventListener('resize', size);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = performance.now(); let t = 40;
  let fallen = 40; // chemin parcouru par la neige : il ne fait que grandir, même quand la musique change de force
  (function frame(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    slow = dt > 0.028 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 50 && quality > 0.25) { quality *= 0.72; slow = 0; size(); }
    t += calm ? 0 : dt;
    energy += (getEnergy() - energy) * Math.min(1, dt * 9);
    dim += (world.dim - dim) * Math.min(1, dt * 3);
    fallen += calm ? 0 : dt * (1 + energy * 0.5);
    pulse = Math.max(0, pulse - dt * 0.75);
    const cs = getComputedStyle(document.body);
    gl.uniform2f(u.uR, canvas.width, canvas.height);
    gl.uniform1f(u.uT, t); gl.uniform1f(u.uS, fallen); gl.uniform1f(u.uE, energy); gl.uniform1f(u.uD, dim); gl.uniform1f(u.uP, pulse);
    gl.uniform3fv(u.uA, rgb(cs.getPropertyValue('--a').trim())); gl.uniform3fv(u.uB, rgb(cs.getPropertyValue('--b').trim()));
    if (!canvas.hidden && !world.asleep) gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }(last));
  return world;
}

/** Confettis métallisés, sur un canevas qui ne tourne que lorsqu'il y en a. */
export function createConfetti() {
  const canvas = document.createElement('canvas');
  canvas.id = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  const rnd = (a, b) => a + Math.random() * (b - a);
  let list = []; let running = false; let last = 0;
  const COLORS = ['#ef2b45', '#ffcb47', '#f5f8ff', '#0fa968', '#2f6bff', '#ff2e88'];
  function frame(now) {
    const dt = Math.min(0.04, (now - last) / 1000); last = now;
    const { width: w, height: hh } = canvas;
    ctx.clearRect(0, 0, w, hh);
    list = list.filter((c) => c.y < hh + 40);
    for (const c of list) {
      c.vy += hh * 0.9 * dt; c.vx *= 1 - 1.4 * dt; c.x += c.vx * dt; c.y += Math.min(c.vy, hh * 0.38) * dt; c.a += c.va * dt;
      const flip = Math.cos(c.a * 2.3);
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a); ctx.scale(1, flip);
      ctx.fillStyle = c.c; ctx.fillRect(-c.s, -c.s * 0.45, c.s * 2, c.s * 0.9);
      if (flip > 0.75) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-c.s, -c.s * 0.45, c.s * 2, c.s * 0.9); }
      ctx.restore();
    }
    if (list.length) requestAnimationFrame(frame); else running = false;
  }
  return {
    burst(n = 160) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (!running) { canvas.width = innerWidth; canvas.height = innerHeight; }
      const { width: w, height: hh } = canvas;
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        list.push({ x: left ? -10 : w + 10, y: hh * rnd(0.7, 1), vx: (left ? 1 : -1) * rnd(0.2, 1.5) * w, vy: -rnd(0.5, 1.45) * hh, a: rnd(0, 7), va: rnd(-8, 8), s: rnd(0.006, 0.012) * hh, c: COLORS[i % COLORS.length] });
      }
      list = list.slice(-800);
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
    },
  };
}
