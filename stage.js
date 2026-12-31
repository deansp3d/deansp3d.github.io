// The opening: Dean's real Blender can, rendered from every angle (assets/can), on a 2D canvas.
// Scrolling wipes it from the finished render to wireframe, to solid, and back.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const load = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => im.decode().then(() => ok(im), () => ok(im)); im.onerror = no; im.src = src; });

const SETS = { render: ['can', 60], solid: ['solid', 30] };
const LOOK = { render: ['#25bdbc', '#075f64'], wire: ['#424242', '#343434'], solid: ['#5a5a5a', '#434343'] };
const ORDER = ['render', 'wire', 'solid', 'render'];
const CUTS = [[.05, .28], [.4, .6], [.72, .92]];

export async function start(content, calm) {
  const canvas = document.getElementById('scene'), stage = document.getElementById('stage'), hero = document.getElementById('hero');
  const steps = [...document.querySelectorAll('.step')], modes = document.getElementById('modes'), buttons = [...modes.children];
  const g = canvas.getContext('2d', { alpha: false });

  /* ---- images: the first view straight away, the rest in the background ---- */
  const pics = { render: [], solid: [] };
  const [first, ...iceImgs] = await Promise.all([load('assets/can/can-00.webp'), ...[0, 1, 2, 3, 4, 5].map(i => load(`assets/props/ice-${i}.webp`))]);
  const fw = first.width, fh = first.height;
  pics.render[0] = { im: first, x: 0, y: 0 };
  (async () => {                                    // each sheet holds ten angles, five across and two down
    for (const [k, n] of [['render', 0], ['solid', 0], ['render', 5], ['render', 1], ['render', 4], ['solid', 1], ['solid', 2], ['render', 2], ['render', 3]]) {
      const im = await load(`assets/can/${SETS[k][0]}-sheet-${n}.webp`).catch(() => null);
      if (im) for (let i = 0; i < 10; i++) pics[k][n * 10 + i] = { im, x: i % 5 * fw, y: (i / 5 | 0) * fh };
    }
  })();
  const near = (k, i) => {                          // closest angle that has loaded so far
    const n = SETS[k][1], set = pics[k]; i = ((i % n) + n) % n;
    for (let d = 0; d <= n / 2; d++) { const a = set[(i + d) % n] || set[(i - d + n) % n]; if (a) return a; }
    return null;
  };

  // wireframe: the can's real mesh edges, projected with the same camera as the renders
  const mesh = await (await fetch('assets/can/wire.json')).json();
  const pts = new Float32Array(mesh.v.length / 3 * 2);
  function drawWire(turn, w, h) {
    const { v, e, m, crop } = mesh, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0, j = 0; i < v.length; i += 3, j += 2) {
      const x = v[i] * c - v[i + 1] * s, y = v[i] * s + v[i + 1] * c, z = v[i + 2], q = m[12] * x + m[13] * y + m[14] * z + m[15];
      pts[j] = (((m[0] * x + m[1] * y + m[2] * z + m[3]) / q * .5 + .5 - crop[0]) / (crop[1] - crop[0]) - .5) * w;
      pts[j + 1] = (.5 - ((m[4] * x + m[5] * y + m[6] * z + m[7]) / q * .5 + .5 - crop[2]) / (crop[3] - crop[2])) * h;
    }
    g.beginPath();
    for (let i = 0; i < e.length; i += 2) { const a = e[i] * 2, b = e[i + 1] * 2; g.moveTo(pts[a], pts[a + 1]); g.lineTo(pts[b], pts[b + 1]); }
    g.strokeStyle = 'rgba(255,161,51,.48)'; g.lineWidth = 1; g.stroke();
  }

  // soft shadow of the can, blurred once and reused
  const shadow = document.createElement('canvas');
  {
    const w = 320, h = Math.round(w * first.height / first.width), m = 70, x = shadow.getContext('2d');
    shadow.width = w + m * 2; shadow.height = h + m * 2;
    x.shadowColor = 'rgba(2,40,44,.62)'; x.shadowBlur = 34; x.shadowOffsetX = 2000;
    x.drawImage(first, m - 2000, m, w, h);
    shadow.k = { x: m / w, w: shadow.width / w, y: m / h, h: shadow.height / h };
  }

  /* ---- the name, one picture per letter so each can stretch ---- */
  await Promise.race([document.fonts.load('900 300px Anybody').catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  const word = ((content.name || '').trim().split(/\s+/)[0] || '3D').toUpperCase().slice(0, 9);
  const letters = [...word].map(ch => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), font = '900 640px Anybody, "Arial Black", sans-serif';
    x.font = font; const m = x.measureText(ch);
    c.width = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) || 10; c.height = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) || 10;
    x.font = font; x.fillStyle = '#fff'; x.fillText(ch, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    return { c, r: c.width / c.height, k: c.width / c.height, x: 0 };
  });

  /* ---- input ---- */
  const mouse = { x: .25, y: .3 }, aim = { x: .25, y: .3 };
  let spin = 0, spinV = 0, rest = 0, drag = null, moved = 0, active = false, burst = false;
  addEventListener('pointermove', e => {
    aim.x = e.clientX / innerWidth * 2 - 1; aim.y = e.clientY / innerHeight * 2 - 1; active = true;
    if (drag !== null) { const d = e.clientX - drag; drag = e.clientX; moved += Math.abs(d); spin += d * .011; spinV = clamp(d * .011, -.2, .2); }
  }, { passive: true });
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; moved = 0; spinV = 0; });
  addEventListener('pointerup', () => { if (drag !== null && moved < 5) { burst = true; spinV += .13; } drag = null; });
  addEventListener('pointercancel', () => { drag = null; });
  document.documentElement.addEventListener('pointerleave', () => { active = false; });

  /* ---- layout, in CSS pixels ---- */
  let W = 1, H = 1, tall = false;
  function size() {
    const d = Math.min(devicePixelRatio, 2);
    W = canvas.clientWidth; H = canvas.clientHeight; tall = W / H < .9;
    canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
    g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'high';
  }
  addEventListener('resize', size); size();

  // [x, y, size, picture] from the centre, x in half widths and y in half heights. Phones use the first five.
  const homes = [[-.66, -.56, .19, 0], [.7, -.6, .17, 1], [.78, .4, .21, 2], [-.84, .3, .15, 3], [-.34, .8, .12, 4], [.38, .82, .13, 5], [-.27, -.84, .1, 2], [.93, -.1, .12, 0]];
  const ice = homes.map(([x, y, s, p], i) => ({ x, y, s, im: iceImgs[p], px: null, py: 0, vx: 0, vy: 0, a: i * .4 - 1, va: 0, ph: i * 1.3 }));

  const travel = () => stage.offsetHeight - innerHeight;
  buttons.forEach((b, i) => { b.onclick = () => scrollTo({ top: stage.offsetTop + travel() * Math.min(1, CUTS[i][1] + .03) }); });

  let was = performance.now(), time = 0, tNow = null;

  function backdrop(k) {
    const [c0, c1] = LOOK[k], cx = W * (.5 + mouse.x * .3), cy = H * (.5 + mouse.y * .3);
    const r = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * .72);
    r.addColorStop(0, c0); r.addColorStop(1, c1); g.fillStyle = r; g.fillRect(0, 0, W, H);
    if (k === 'render') return;
    const s = 46;                                    // Blender's viewport grid
    for (const [step, a] of [[s, .035], [s * 5, .09]]) {
      g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 1; g.beginPath();
      for (let x = W / 2 % step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
      for (let y = H / 2 % step; y < H; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
      g.stroke();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const r = stage.getBoundingClientRect();
    if (r.bottom < 0) { was = now; return; }
    const dt = Math.min((now - was) / 1000, .05); was = now; if (!calm) time += dt;
    const target = clamp(-r.top / Math.max(1, travel()));
    const t = tNow = tNow === null || calm ? target : mix(tNow, target, 1 - Math.exp(-dt * 14));
    const k6 = 1 - Math.exp(-dt * 6);
    mouse.x += (aim.x - mouse.x) * k6; mouse.y += (aim.y - mouse.y) * k6;
    spinV *= Math.exp(-dt * 2.4); if (drag === null) spin += spinV;
    // left alone, it swings back to face the front
    rest = drag !== null || Math.abs(spinV) > .004 ? 0 : rest + dt;
    if (rest > 1) spin += (Math.round(spin / (Math.PI * 2)) * Math.PI * 2 - spin) * (1 - Math.exp(-dt * 3));

    // which looks are on screen, and where the line between them is
    let i = 0, f = 0;
    for (let c = 0; c < CUTS.length; c++) if (t >= CUTS[c][1]) i = c + 1; else if (t > CUTS[c][0]) { i = c; f = ease((t - CUTS[c][0]) / (CUTS[c][1] - CUTS[c][0])); break; }
    const line = f > 0 ? H * (1 - f) : 0;

    const go = ease(clamp((t - .03) / .22));
    const ch = tall ? H * mix(.52, .5, go) : Math.min(H * .87, W * .62), cw = ch * first.width / first.height;
    const cx = W * (tall ? .5 : .5 + .2 * go), cy = H * (tall ? mix(.55, .36, go) : .505) + Math.sin(time * .9) * H * .008;
    const turn = Math.PI / 30;      // one frame round from the first, which puts the label dead front
    const angle = -(spin + turn + t * Math.PI * 2) / (Math.PI * 2);

    const drawCan = k => {
      if (k === 'wire') {
        g.save(); g.translate(cx, cy); g.rotate(mouse.x * .035 + Math.sin(time * .6) * .012);
        drawWire(-angle * Math.PI * 2, cw, ch); g.restore(); return;
      }
      const n = SETS[k][1], a = near(k, Math.round(angle * n)); if (!a) return;   // one sharp frame; blending two doubles the text
      g.save(); g.translate(cx, cy); g.rotate(mouse.x * .035 + Math.sin(time * .6) * .012);
      g.drawImage(a.im, a.x, a.y, fw, fh, -cw / 2, -ch / 2, cw, ch);
      g.restore();
    };

    // ice floats home, and the mouse shoves it
    const mx = (aim.x + 1) / 2 * W, my = (aim.y + 1) / 2 * H, reach = Math.min(W, H) * .24;
    ice.forEach((c, n) => {
      const hx = tall ? W * (.5 + c.x * .52) : W / 2 + c.x * W * .5 * mix(1, .56, go) + (cx - W / 2), hy = H * (.5 + c.y * .45) + Math.sin(time * .7 + c.ph) * H * .014;
      if (c.px === null) { c.px = hx * 1.5 - W * .25; c.py = hy * 1.5 - H * .25; }
      let ax = (hx - c.px) * 7, ay = (hy - c.py) * 7; const dx = c.px - mx, dy = c.py - my, d = Math.hypot(dx, dy) + .1;
      if (active && !calm && d < reach) { const p = (reach - d) * 34 / d; ax += dx * p; ay += dy * p; c.va += dx * dt * .02; }
      if (burst) { const bx = c.px - cx, by = c.py - cy, l = Math.hypot(bx, by) + 1; c.vx += bx / l * H * 1.7; c.vy += by / l * H * 1.7; c.va += n % 2 ? 3 : -3; }
      const drag = Math.exp(-dt * 2.6); c.vx = (c.vx + ax * dt) * drag; c.vy = (c.vy + ay * dt) * drag;
      c.px += c.vx * dt; c.py += c.vy * dt; c.va = mix(n % 2 ? .07 : -.07, c.va, Math.exp(-dt * 1.4)); if (!calm) c.a += c.va * dt;
    });
    burst = false;

    // stretchy name
    const lw = W * .94, gap = lw * .012, natural = letters.reduce((n, l) => n + l.r, 0);
    const lh = clamp((lw - gap * letters.length) / natural, H * (tall ? .22 : .3), H * .6), ly = tall ? H * .1 : H * .465 - lh / 2;
    let sum = 0;
    for (const l of letters) {
      const want = l.r * (1 + (calm ? 0 : 1.15 * Math.exp(-(((l.x - (mouse.x + 1) / 2 * W) / (lw * .16)) ** 2))));
      l.k += (want - l.k) * (1 - Math.exp(-dt * 7)); sum += l.k;
    }

    const paint = (k, isHero) => {
      backdrop(k);
      if (k !== 'render') return drawCan(k);
      if (isHero) {
        let x = (W - lw) / 2;
        for (const l of letters) { const w = l.k / sum * (lw - gap * (letters.length - 1)); l.x = x + w / 2; g.drawImage(l.c, x, ly, w, lh); x += w + gap; }
      }
      const s = shadow.k, ox = -mouse.x * cw * .3 + cw * .14, oy = -mouse.y * ch * .06 + ch * .05;
      g.drawImage(shadow, cx - cw / 2 - s.x * cw + ox, cy - ch / 2 - s.y * ch + oy, cw * s.w, ch * s.h);
      const cubes = tall ? ice.slice(0, 5) : ice;
      const cube = c => { const z = c.s * Math.min(H, W * (tall ? 1.5 : 1)), h = z * c.im.height / c.im.width; g.save(); g.translate(c.px, c.py); g.rotate(c.a * .5); g.drawImage(c.im, -z / 2, -h / 2, z, h); g.restore(); };
      cubes.forEach((c, n) => { if (n % 3 === 1) cube(c); });
      drawCan(k);
      cubes.forEach((c, n) => { if (n % 3 !== 1) cube(c); });
    };
    paint(ORDER[i], i === 0);
    if (f > 0) {
      g.save(); g.beginPath(); g.rect(0, line, W, H - line); g.clip(); paint(ORDER[i + 1], false); g.restore();
      g.fillStyle = '#fff'; g.fillRect(0, line - 1, W, 2);
    }

    // text
    hero.style.opacity = 1 - clamp((t - .02) / .08);
    const cur = i + (f > .5 ? 1 : 0) - 1;
    steps.forEach((el, n) => {
      const inn = clamp((t - mix(CUTS[n][0], CUTS[n][1], .5)) / .08), off = n < 2 ? clamp((t - CUTS[n + 1][0]) / .07) : 0;
      el.style.opacity = inn * (1 - off);
      el.firstElementChild.style.fontStretch = mix(55, 118, ease(inn)) - off * 50 + '%';
    });
    modes.classList.toggle('on', cur >= 0);
    buttons.forEach((el, n) => el.setAttribute('aria-pressed', n === cur));
    document.body.classList.add('ready');
  }
  requestAnimationFrame(frame);
}
