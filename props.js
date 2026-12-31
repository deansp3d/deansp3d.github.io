// Things that float in beside a picture as you scroll to it. The mouse pushes them around.
// Each entry: picture, side (-1 left, 1 right), how far its centre sits outside the picture edge (vw),
// height down the picture (0 top, 1 bottom), width (vw), flipped. "phone" replaces the last numbers on small screens.
const SETS = {
  ice: [
    ['ice-0', -1, 5, .14, 13], ['ice-3', -1, 1, .55, 8.5], ['ice-4', -1, 7, .9, 12],
    ['ice-1', 1, 2, .06, 9], ['ice-2', 1, 6.5, .42, 14], ['ice-5', 1, 2, .9, 10]
  ],
  flowers: [['flowers-0', -1, 1, .76, 34], ['flowers-1', 1, 1, .76, 34, true]],
  bonsai: [['bonsai-0', -1, 3.5, .74, 23], ['bonsai-1', 1, 4, .3, 21, true]]
};
const PHONE = {
  ice: [['ice-0', -1, -10, -.42, 27], ['ice-1', 1, -14, -.3, 20], ['ice-2', 1, -8, 1.75, 29], ['ice-3', -1, -16, 1.62, 18]],
  flowers: [['flowers-0', -1, -22, 1.78, 62], ['flowers-1', 1, -18, 1.84, 56, true]],
  bonsai: [['bonsai-0', -1, -22, -.42, 46], ['bonsai-1', 1, -22, 1.8, 48, true]]
};
export const names = { '': 'Nothing', ice: 'Ice cubes', flowers: 'Flowers', bonsai: 'Bonsai trees' };

const live = new Set(), mouse = { x: -1e4, y: -1e4 };
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
const seen = new IntersectionObserver(list => { for (const e of list) e.isIntersecting ? live.add(e.target) : live.delete(e.target); if (live.size) wake(); }, { rootMargin: '30% 0px' });

export function addProps(card, kind, calm) {
  if (!SETS[kind]) return;
  const phone = innerWidth <= 760;
  const box = document.createElement('div'); box.className = 'props'; box.setAttribute('aria-hidden', 'true');
  card.items = (phone ? PHONE : SETS)[kind].map(([pic, side, out, y, w, flip], i) => {
    const im = new Image(); im.src = `assets/props/${pic}.webp`; im.alt = ''; im.loading = 'lazy'; im.draggable = false;
    im.style.width = w + 'vw'; im.style.top = y * 100 + '%';
    im.style[side < 0 ? 'left' : 'right'] = -(out + w / 2) + 'vw';
    box.append(im);
    return { im, side, flip, i, x: 0, y: 0, vx: 0, vy: 0, a: 0, heavy: kind === 'ice' ? 1 : .35, sway: kind === 'flowers' };
  });
  card.calm = calm;
  card.querySelector('.show').append(box);
  seen.observe(card);
}
// forget cards that were rebuilt by the editor
export const clearProps = () => { for (const c of live) live.delete(c); seen.disconnect(); };

let running = false, was = 0;
function wake() { if (!running) { running = true; was = performance.now(); requestAnimationFrame(tick); } }
function tick(now) {
  if (!live.size) { running = false; return; }
  const dt = Math.min((now - was) / 1000, .05); was = now;
  for (const card of live) {
    const r = card.querySelector('.show').getBoundingClientRect(), v = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
    const away = card.calm ? 0 : Math.max(0, Math.abs(v) - .12);
    for (const p of card.items) {
      // where it would be without the mouse: slides in from its side, each at its own speed
      const slide = p.side * away * innerWidth * (.3 + p.i * .05), rise = card.calm ? 0 : v * innerHeight * (.1 + (p.i % 3) * .09);
      const float = card.calm || p.sway ? 0 : Math.sin(now / 1500 + p.i * 1.7) * 7;
      const w = p.im.offsetWidth, cx = r.left + p.im.offsetLeft + w / 2 + slide + p.x, cy = r.top + p.im.offsetTop + rise + p.y;
      let ax = -p.x * 26, ay = -p.y * 26;
      const dx = cx - mouse.x, dy = cy - mouse.y, d = Math.hypot(dx, dy) + .1, reach = w * .5 + 110;
      if (d < reach && !card.calm) { const f = (reach - d) * 26 * p.heavy / d; ax += dx * f; ay += dy * f * (p.sway ? .1 : 1); }
      const drag = Math.exp(-dt * 4.5); p.vx = (p.vx + ax * dt) * drag; p.vy = (p.vy + ay * dt) * drag; p.x += p.vx * dt; p.y += p.vy * dt;
      const tilt = p.sway ? p.x * .11 + (card.calm ? 0 : Math.sin(now / 1300 + p.i * 2) * .9) : p.x * .12 + v * 22 * p.side * p.heavy;
      p.im.style.transform = `translate(${(slide + (p.sway ? 0 : p.x)).toFixed(1)}px, calc(-50% + ${(rise + p.y + float).toFixed(1)}px)) rotate(${tilt.toFixed(2)}deg)${p.flip ? ' scaleX(-1)' : ''}`;
    }
  }
  requestAnimationFrame(tick);
}
