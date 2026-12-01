
'use strict';

(() => {
  const seasonalRanges = [{ effect: 'snow', from: '12-01', to: '12-23' }];

  function effectForDate(date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const key = month + '-' + day;
    const range = seasonalRanges.find(({ from, to }) => (
      from <= to ? from <= key && key <= to : key >= from || key <= to
    ));
    return range?.effect;
  }

  const root = document.documentElement;
  const hero = document.querySelector('header');
  const copy = hero.querySelector('.brand');
  const quiet = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function field(canvas) {
    return { canvas, context: canvas.getContext('2d'), width: 0, height: 0, flakes: [] };
  }

  const page = field(document.getElementById('snowPage'));
  const banner = field(document.getElementById('snowHero'));
  let active = false;
  let frame = 0;
  let midnightTimer = 0;
  let previousFrame = 0;
  let seconds = 0;
  let sizesChanged = true;
  let ink;
  let copyEdge = 0;
  const fullTurn = Math.PI * 2;

  function between(minimum, maximum) {
    return minimum + Math.random() * (maximum - minimum);
  }

  function measure(scene, isBanner) {
    const rect = scene.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    if (scene.width === width && scene.height === height && scene.pixelRatio === pixelRatio) return;
    scene.width = width;
    scene.height = height;
    scene.pixelRatio = pixelRatio;
    scene.canvas.width = Math.round(width * pixelRatio);
    scene.canvas.height = Math.round(height * pixelRatio);
    scene.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const area = width * height;
    const count = isBanner
      ? Math.max(13, Math.min(42, Math.round(area / 4300)))
      : Math.max(24, Math.min(108, Math.round(area / 9500)));
    scene.flakes = Array.from({ length: count }, (_, index) => {
      const crystal = index % 4 === 0;
      const radius = crystal ? between(3.2, 6.6) : between(1.0, 2.5);
      return {
        crystal, radius,
        x: between(0, width + 60),
        y: (index + Math.random()) / count * (height + 24),
        alpha: crystal ? between(.52, .78) : between(.42, .75),
        speed: 9 + radius * 2.3 + between(0, 11),
        phase: between(0, fullTurn),
        sway: between(5, 15),
        pulse: between(.25, .6),
        spin: between(-.33, .33)
      };
    });
  }

  function traceCrystal(ctx, x, y, radius, angle) {
    ctx.beginPath();
    for (let arm = 0; arm < 6; arm++) {
      const a = angle + arm * Math.PI / 3;
      const dx = Math.cos(a) * radius;
      const dy = Math.sin(a) * radius;
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.moveTo(x + dx * .46 - dy * .23, y + dy * .46 + dx * .23);
      ctx.lineTo(x + dx * .67, y + dy * .67);
      ctx.lineTo(x + dx * .46 + dy * .23, y + dy * .46 - dx * .23);
    }
    ctx.stroke();
  }

  function paint(scene, isBanner) {
    const { context: ctx, width, height } = scene;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    for (const flake of scene.flakes) {
      const x = (flake.x + seconds * 2) % (width + 60) - 30
        + flake.sway * Math.sin(flake.phase + seconds * flake.pulse);
      const y = (flake.y + seconds * flake.speed) % (height + 24) - 12;
      const strength = isBanner ? Math.max(.18, Math.min(1, .18 + (x - copyEdge + 30) / 85)) : 1;
      ctx.globalAlpha = flake.alpha * strength;
      if (flake.crystal) {
        ctx.lineWidth = Math.max(.8, flake.radius * .19);
        traceCrystal(ctx, x, y, flake.radius, flake.phase + seconds * flake.spin);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, flake.radius, 0, fullTurn);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function render(now) {
    frame = 0;
    if (!active || document.hidden) return;
    if (sizesChanged) {
      measure(page, false);
      measure(banner, true);
      copyEdge = copy.getBoundingClientRect().right - hero.getBoundingClientRect().left;
      ink = getComputedStyle(root).getPropertyValue('--snow-color').trim();
      sizesChanged = false;
    }
    if (!quiet?.matches) {
      if (previousFrame && now - previousFrame < 1000 / 30 - 1) {
        frame = requestAnimationFrame(render);
        return;
      }
      if (previousFrame) seconds += Math.min((now - previousFrame) / 1000, .1);
      previousFrame = now;
    }
    paint(page, false);
    paint(banner, true);
    if (!quiet?.matches) frame = requestAnimationFrame(render);
  }

  function refreshDrawing() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previousFrame = 0;
    sizesChanged = true;
    if (active && !document.hidden) frame = requestAnimationFrame(render);
  }

  function refreshDate() {
    clearTimeout(midnightTimer);
    const now = new Date();
    if (!document.hidden) {
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      midnightTimer = setTimeout(refreshDate, tomorrow - now + 50);
    }

    const winter = effectForDate(now) === 'snow';
    root.toggleAttribute('data-winter', winter);
    active = winter && !!page.context && !!banner.context;
    page.canvas.hidden = banner.canvas.hidden = !active;
    refreshDrawing();
  }

  if (quiet?.addEventListener) quiet.addEventListener('change', refreshDrawing);
  else quiet?.addListener?.(refreshDrawing);

  window.addEventListener('resize', refreshDrawing, { passive: true });
  if ('ResizeObserver' in window) new ResizeObserver(refreshDrawing).observe(hero);
  new MutationObserver(refreshDrawing).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', refreshDate);
  window.addEventListener('pageshow', refreshDate);
  window.addEventListener('pagehide', () => {
    clearTimeout(midnightTimer);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    previousFrame = 0;
  });
  refreshDate();
})();
