// Everything that moves and needs a script. The rest of the motion is in style.css.
// The page still works without this, and it stays still for anyone who asks their device for less motion.

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (!calm) document.documentElement.classList.add('motion');

/* Reveal on scroll: adds .in the first time something comes into view. style.css decides how it arrives. */
const seen = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    target.classList.add('in');
    seen.unobserve(target);
  }
}, { threshold: 0.12 });

export const reveal = root => root.querySelectorAll('[data-in]').forEach(el => seen.observe(el));

/* Turns a year over like a page on a desk calendar. */
export async function flip(el, text) {
  if (el.dataset.now === text) return;
  el.dataset.now = text;
  if (!calm) await el.animate({ transform: ['none', 'rotateX(90deg)'] }, { duration: 150, easing: 'ease-in' }).finished;
  if (el.dataset.now !== text) return; // the reader has already scrolled on
  el.textContent = text;
  if (!calm) el.animate({ transform: ['rotateX(-90deg)', 'none'] }, { duration: 320, easing: 'cubic-bezier(.2, 1.5, .4, 1)' });
}

/* Hover: tells the CSS where the pointer is on a card or button, from 0 to 1, so it can tilt and shine. */
let under = null;
function follow(event) {
  const el = event.target.closest?.('[data-tilt], .btn') ?? null;
  if (el !== under) {
    under?.style.removeProperty('--x');
    under?.style.removeProperty('--y');
    under = el;
  }
  if (!el) return;
  const box = el.getBoundingClientRect();
  el.style.setProperty('--x', ((event.clientX - box.left) / box.width).toFixed(3));
  el.style.setProperty('--y', ((event.clientY - box.top) / box.height).toFixed(3));
}

/* Background: a grid of + marks that turn and light up near the pointer, and ripple when you click or tap. */
function background(canvas) {
  const GAP = 48, REACH = 180;               // pixels between marks, and how far the pointer's light reaches
  const LIFE = 1500, SPEED = 0.6, REST = 0.17; // ripple time in ms, its pixels per ms, and how faint an idle mark is
  const pen = canvas.getContext('2d');
  const aim = { x: -999, y: -999 }, light = { x: -999, y: -999 };
  let ripples = [], frame = 0;

  const plus = (path, x, y, size, turn) => {
    for (const angle of [turn, turn + Math.PI / 2]) {
      const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
      path.moveTo(x - dx, y - dy);
      path.lineTo(x + dx, y + dy);
    }
  };

  function draw(now) {
    frame = 0;
    light.x += (aim.x - light.x) * 0.2;
    light.y += (aim.y - light.y) * 0.2;
    ripples = ripples.filter(r => now - r.start < LIFE);
    pen.clearRect(0, 0, innerWidth, innerHeight);
    const resting = new Path2D();
    const drift = (scrollY * 0.18) % GAP; // moves slower than the page, for depth
    for (let y = GAP / 2 - drift; y < innerHeight + GAP; y += GAP) {
      for (let x = GAP / 2; x < innerWidth; x += GAP) {
        let lift = 1 - Math.hypot(x - light.x, y - light.y) / REACH;
        for (const r of ripples) {
          const age = now - r.start;
          const edge = 1 - Math.abs(Math.hypot(x - r.x, y - r.y) - age * SPEED) / 70;
          lift = Math.max(lift, edge * (1 - age / LIFE));
        }
        if (lift <= 0) { plus(resting, x, y, 3, 0); continue; }
        const lit = new Path2D();
        plus(lit, x, y, 3 + lift * 6, lift * Math.PI / 2);
        pen.globalAlpha = REST + lift * 0.75;
        pen.stroke(lit);
      }
    }
    pen.globalAlpha = REST;
    pen.stroke(resting);
    if (ripples.length || Math.hypot(aim.x - light.x, aim.y - light.y) > 0.5) ask(); // otherwise stop until something changes
  }
  const ask = () => { frame ||= requestAnimationFrame(draw); };

  function fit() {
    const sharp = Math.min(devicePixelRatio, 2);
    canvas.width = innerWidth * sharp;
    canvas.height = innerHeight * sharp;
    pen.setTransform(sharp, 0, 0, sharp, 0, 0);
    pen.strokeStyle = '#a860b9';
    pen.lineWidth = 1.5;
    ask();
  }
  addEventListener('resize', fit);
  fit();
  if (calm) return;

  addEventListener('scroll', ask, { passive: true });
  addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    aim.x = event.clientX;
    aim.y = event.clientY;
    follow(event);
    ask();
  }, { passive: true });
  addEventListener('pointerdown', event => {
    ripples.push({ x: event.clientX, y: event.clientY, start: performance.now() });
    ask();
  }, { passive: true });
}
background(document.querySelector('#marks'));
