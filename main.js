// Page behaviour: loads content.json, builds the work grid, scroll and mouse effects.
// The 3D scene is in stage.js. The editor (editor.js) only loads on Dean's own PC.

import { addProps, clearProps } from './props.js';

const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const $ = (s, el = document) => el.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const content = await (await fetch('content.json', { cache: 'no-cache' })).json();

/* ---------- text ---------- */
export function renderText() {
  for (const el of document.querySelectorAll('[data-bind]')) el.textContent = content[el.dataset.bind] ?? '';
  document.title = content.name;
  const mail = $('#mail');
  mail.href = 'mailto:' + content.email;
  mail.setAttribute('aria-label', 'Email ' + content.email);
  mail.replaceChildren(...[...content.email].map(ch => {
    const s = document.createElement('span');
    s.textContent = ch; s.ariaHidden = 'true';
    return s;
  }));
}

/* ---------- work grid ---------- */
const grid = $('#grid');
export let afterCard = null;                       // the editor adds its buttons through this
export const setAfterCard = fn => { afterCard = fn; };

export function renderWork() {
  clearProps();
  grid.replaceChildren(...content.projects.map((p, i) => {
    const card = document.createElement('article');
    card.className = 'card ' + (p.size === 'big' ? 'big' : '');
    card.dataset.id = p.id;

    const frame = document.createElement('button');
    frame.type = 'button'; frame.className = 'frame';
    frame.setAttribute('aria-label', 'Open ' + (p.title || 'render'));
    let media;
    if (p.type === 'video') {
      media = document.createElement('video');
      Object.assign(media, { muted: true, loop: true, playsInline: true, preload: 'none', src: p.src });
      if (p.small) media.poster = p.small;
      watchVideo.observe(media);
    } else {
      media = document.createElement('img');
      media.alt = p.title || 'Render';
      media.loading = i ? 'lazy' : 'eager';
      if (p.small) { media.srcset = `${p.small} 1400w, ${p.src} ${Math.max(p.w, 1401)}w`; media.sizes = p.size === 'big' ? '(max-width:760px) 92vw, 76vw' : '(max-width:760px) 92vw, 46vw'; }
      media.src = p.src;
    }
    if (p.w && p.h) { media.style.aspectRatio = p.w + '/' + p.h; card.style.setProperty('--ratio', p.w / p.h); }
    frame.append(media);
    frame.onclick = () => openViewer(content.projects.indexOf(p));

    const cap = document.createElement('div'); cap.className = 'cap';
    const h = document.createElement('h3'); h.textContent = p.title;
    const n = document.createElement('p'); n.textContent = p.note;
    cap.append(h, n);
    const show = document.createElement('div'); show.className = 'show'; show.append(frame);
    card.append(show, cap);
    if (p.size === 'big' && p.props) { card.classList.add('with'); addProps(card, p.props, calm); }

    // tilt the render toward the mouse, with a light following it
    if (!calm) {
      frame.onpointermove = e => {
        if (e.pointerType === 'touch') return;
        const r = show.getBoundingClientRect(), f = r.height;
        const x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / f, 0, 1);
        frame.style.setProperty('--rx', x * 2 - 1); frame.style.setProperty('--ry', y * 2 - 1);
        frame.style.setProperty('--mx', x * 100 + '%'); frame.style.setProperty('--my', y * 100 + '%');
      };
      frame.onpointerleave = () => { frame.style.setProperty('--rx', 0); frame.style.setProperty('--ry', 0); };
    }
    // on Dean's PC load every picture straight away, so closing the editor window can't leave gaps
    if (local) for (const im of card.querySelectorAll('img')) im.loading = 'eager';
    afterCard?.(card, p, h, n);
    return card;
  }));
  if (!content.projects.length) {
    const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'New work is on the way.';
    grid.append(p);
  }
  loadTrail(); onScroll();
}

const watchVideo = new IntersectionObserver(list => {
  for (const { target, isIntersecting } of list)
    if (isIntersecting && !calm) target.play().catch(() => {}); else target.pause();
}, { threshold: .25 });

// the pictures that pop out in the contact section, fetched early so they appear the moment the mouse moves
let trailPics = [];
function loadTrail() {
  if (calm || (!local && performance.now() < 2500)) return;      // visitors: after the opening has loaded
  trailPics = content.projects.map(p => p.small || (p.type === 'image' && p.src)).filter(Boolean).map(src => Object.assign(new Image(), { src, alt: '' }));
}

/* ---------- scroll: page colour, stretching type, growing images ---------- */
const stage = $('#stage'), contact = $('#contact');
const vis = el => { const r = el.getBoundingClientRect(); return (r.top + r.height / 2 - innerHeight / 2) / innerHeight; };
let queued = false;
function onScroll() {
  queued = false;
  document.body.classList.toggle('past', stage.getBoundingClientRect().bottom < 40);
  let best = null, bestD = 1e9;
  for (const card of grid.children) {
    if (!card.dataset.id) continue;
    const v = vis(card);
    if (Math.abs(v) < bestD) { bestD = Math.abs(v); best = card; }
    if (Math.abs(v) > 1.6 || calm) continue;
    card.style.setProperty('--s', 1 - clamp(Math.abs(v) - .1, 0, .8) * .16);
    card.style.setProperty('--w', clamp(138 - Math.abs(v) * 110, 55, 138) + '%');
  }
  if (!calm) for (const h of document.querySelectorAll('.stretch'))
    h.style.setProperty('--w', clamp(112 - vis(h) * 85, 50, h.closest('.contact') ? 118 : 150) + '%');
  const inContact = contact.getBoundingClientRect().top < innerHeight * .55;
  const tint = inContact ? '#ff8a9f' : content.projects.find(p => p.id === best?.dataset.id)?.tint;
  document.body.style.setProperty('--bg', tint || '#19a9ab');
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);

/* ---------- contact: letters swell near the mouse, renders trail behind it ---------- */
let last = [0, 0], shot = 0;
setTimeout(loadTrail, 2500);
contact.addEventListener('pointermove', e => {
  if (calm) return;
  for (const s of $('#mail').children) {
    const r = s.getBoundingClientRect();
    const d = Math.hypot(e.clientX - r.left - r.width / 2, (e.clientY - r.top - r.height / 2) * .7);
    const k = Math.exp(-((d / 150) ** 2));
    s.style.fontWeight = Math.round(700 + 200 * k);
    s.style.transform = `translateY(${(-14 * k).toFixed(1)}px) scale(${(1 + .16 * k).toFixed(3)})`;
  }
  const pics = trailPics.filter(im => im.complete && im.naturalWidth);
  if (!pics.length || Math.hypot(e.clientX - last[0], e.clientY - last[1]) < 130) return;
  last = [e.clientX, e.clientY];
  const box = contact.getBoundingClientRect(), img = pics[shot++ % pics.length].cloneNode();
  img.style.left = e.clientX - box.left + 'px'; img.style.top = e.clientY - box.top + 'px';
  $('#trail').append(img);
  const rot = (shot % 2 ? 1 : -1) * (3 + shot * 7 % 8), at = 'translate(-50%,-50%) ';
  img.animate([
    { transform: at + `scale(.4) rotate(${rot * 2}deg)`, opacity: 0 },
    { transform: at + `scale(1) rotate(${rot}deg)`, opacity: 1, offset: .18, easing: 'ease-in' },
    { transform: at + `scale(1) rotate(${rot}deg)`, opacity: 1, offset: .55, easing: 'ease-in' },
    { transform: at + `translateY(60%) scale(.85) rotate(${rot * 2}deg)`, opacity: 0 }
  ], { duration: 1300, easing: 'cubic-bezier(.2,.9,.3,1)' }).onfinish = () => img.remove();
});
$('#copy').onclick = async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(content.email); b.textContent = 'Copied'; }
  catch { b.textContent = content.email; }
  setTimeout(() => { b.textContent = 'Copy email address'; }, 2200);
};

/* ---------- viewer: click a render, click again for actual pixels ---------- */
const dlg = $('#viewer'), view = $('#view');
let at = 0;
function openViewer(i) {
  const list = content.projects;
  at = (i + list.length) % list.length;
  const p = list[at];
  view.className = 'view'; view.replaceChildren();
  $('#vTitle').textContent = p.title;
  const m = document.createElement(p.type === 'video' ? 'video' : 'img');
  m.src = p.src;
  if (p.type === 'video') { Object.assign(m, { controls: true, loop: true, playsInline: true }); m.play().catch(() => {}); $('#vHint').textContent = ''; }
  else {
    m.alt = p.title;
    $('#vHint').textContent = 'Click the render to see it at full size';
    m.onclick = e => {
      const full = view.classList.toggle('full');
      $('#vHint').textContent = full ? 'Move around to inspect it' : 'Click the render to see it at full size';
      if (full) pan(e); else m.style.transform = '';
    };
  }
  view.append(m);
  $('#vPrev').hidden = $('#vNext').hidden = list.length < 2;
  if (!dlg.open) dlg.showModal();
}
function pan(e) {
  if (!view.classList.contains('full')) return;
  const m = view.firstChild, r = view.getBoundingClientRect();
  const x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
  m.style.transform = `translate(${(r.width - m.offsetWidth) * x}px, ${(r.height - m.offsetHeight) * y}px)`;
}
view.addEventListener('pointermove', pan);
$('#vPrev').onclick = () => openViewer(at - 1);
$('#vNext').onclick = () => openViewer(at + 1);
$('#vClose').onclick = () => dlg.close();
dlg.addEventListener('close', () => view.replaceChildren());
dlg.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') openViewer(at - 1);
  if (e.key === 'ArrowRight') openViewer(at + 1);
});

/* ---------- start ---------- */
renderText();
renderWork();
import('./stage.js').then(m => m.start(content, calm)).catch(err => {
  console.warn('3D scene unavailable, showing the still render instead.', err);
  document.body.classList.add('no3d');
  onScroll();
});
if (local) {
  const ok = await fetch('/api/ping').then(r => r.ok).catch(() => false);
  if (ok) import('/editor/editor.js').then(m => m.start({ content, renderText, renderWork, setAfterCard }));
}
