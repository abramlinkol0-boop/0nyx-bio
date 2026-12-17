(() => {
  document.querySelectorAll('.project .body').forEach(body =>
    [...body.children].forEach((el, i) => el.style.setProperty('--n', i)));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Фигура чуть следует за мышью. Сглаживание не зависит от частоты кадров.
  const portrait = document.querySelector('.portrait');
  let tx = 0, ty = 0, x = 0, y = 0, frame = 0, then = 0;
  function follow(now) {
    const k = 1 - Math.exp(-Math.min(50, then ? now - then : 16) / 220);
    then = now;
    x += (tx - x) * k;
    y += (ty - y) * k;
    portrait.style.setProperty('--px', x.toFixed(2) + 'px');
    portrait.style.setProperty('--py', y.toFixed(2) + 'px');
    if (Math.abs(tx - x) + Math.abs(ty - y) > .05) frame = requestAnimationFrame(follow);
    else frame = then = 0;
  }
  function aim(nx, ny) {
    tx = nx * -14;
    ty = ny * -9;
    if (!frame) frame = requestAnimationFrame(follow);
  }
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') aim(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => aim(0, 0));
})();
