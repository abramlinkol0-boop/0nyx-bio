(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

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
    if (reduced.matches) return;
    tx = nx * -14;
    ty = ny * -9;
    if (!frame) frame = requestAnimationFrame(follow);
  }
  reduced.addEventListener('change', () => {
    cancelAnimationFrame(frame);
    x = y = frame = then = 0;
    portrait.style.removeProperty('--px');
    portrait.style.removeProperty('--py');
  });
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') aim(e.clientX / innerWidth - .5, e.clientY / innerHeight - .5);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => aim(0, 0));
})();

(() => {
  const menu = document.querySelector('.mast');
  const links = [...menu.querySelectorAll('.nav a')];
  const sections = links.map(link => document.querySelector(link.hash));
  let active = 0;
  function syncMenu() {
    menu.classList.toggle('over-page', window.scrollY > 48);
    const bottom = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    const index = bottom ? sections.length - 1 :
      sections.reduce((found, section, i) => section.getBoundingClientRect().top < innerHeight * .4 ? i : found, 0);
    if (active === index) return;
    links[active].removeAttribute('aria-current');
    links[index].setAttribute('aria-current', 'location');
    active = index;
  }
  syncMenu();
  addEventListener('scroll', syncMenu, { passive: true });
  addEventListener('resize', syncMenu);
})();

(() => {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const groups = document.querySelectorAll('.portrait, .byline, .profile-scene, .details, .sigil, .project .body, .next-project');
  let observer;
  let sweep;

  function updateMotion() {
    observer?.disconnect();
    sweep?.cancel();
    for (const group of groups) group.classList.remove('arriving', 'from-above');
    if (!motion.matches || !('IntersectionObserver' in window)) return;

    // Запускаем появление только после полного ухода блока за край экрана.
    const outside = new Set();
    observer = new IntersectionObserver(entries => {
      for (const {target, isIntersecting, boundingClientRect} of entries) {
        if (!isIntersecting) {
          target.classList.remove('arriving', 'from-above');
          outside.add(target);
        } else if (outside.delete(target)) {
          target.classList.toggle('from-above', boundingClientRect.top < 0);
          target.classList.add('arriving');
        }
      }
    }, {rootMargin: '-56px 0px -2px'});
    for (const group of groups) observer.observe(group);
  }
  updateMotion();
  motion.addEventListener('change', updateMotion);

  // Блик сопровождает переход. Якоря, история и сама прокрутка остаются у браузера.
  const flare = document.createElement('div');
  flare.className = 'section-flare';
  flare.setAttribute('aria-hidden', 'true');
  document.body.append(flare);
  document.addEventListener('click', event => {
    if (!motion.matches || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const anchor = event.target.closest('a[href^="#"]');
    const section = anchor && document.getElementById(anchor.hash.slice(1));
    if (!section) return;
    const top = section.getBoundingClientRect().top - document.querySelector('.mast').offsetHeight;
    const limit = document.documentElement.scrollHeight - innerHeight;
    const distance = Math.min(limit - scrollY, Math.max(-scrollY, top));
    sweep?.cancel();
    if (Math.abs(distance) < 100) return;
    const direction = Math.sign(distance);
    sweep = flare.animate([
      {opacity:0, transform:`translateY(${direction * 12}vh) scaleX(.12)`},
      {opacity:.48, transform:'translateY(0) scaleX(1)', offset:.42},
      {opacity:0, transform:`translateY(${direction * -10}vh) scaleX(.3)`}
    ], {duration:Math.min(820, 400 + Math.abs(distance) * .24), easing:'ease-in-out'});
  });
})();
