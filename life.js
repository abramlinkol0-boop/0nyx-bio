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
    if (reduced.matches || !portrait.offsetWidth) return;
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
    const bottom = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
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
  addEventListener('hashchange', syncMenu);
})();

(() => {
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const groups = document.querySelectorAll('.profile-scene, .details, .sigil, .project .body, .next-project');
  let observer;
  let sweep;
  const mist = document.createElement('div');
  mist.className = 'mist';
  mist.setAttribute('aria-hidden', 'true');
  document.body.append(mist);

  const root = document.documentElement;
  const cover = document.querySelector('#home');
  function finishEntry() {
    root.classList.remove('entering');
    mist.classList.remove('rising');
    cover.inert = false;
  }
  function enterProfile() {
    root.classList.add('entering');
    cover.inert = true;
    mist.classList.add('rising');
    sweep = mist.animate([
      {opacity:0}, {opacity:1, offset:.33},
      {opacity:.94, offset:.46}, {opacity:0}
    ], {duration:1150, easing:'ease-in-out'});
    sweep.onfinish = sweep.oncancel = finishEntry;
  }
  addEventListener('hashchange', () => {
    if (location.hash === '#profile' && root.classList.contains('entering')) {
      window.scrollTo({top:0,behavior:'instant'});
      document.querySelector('#profile').focus({preventScroll:true});
    } else if (root.classList.contains('entering')) {
      sweep?.cancel();
      finishEntry();
    }
  });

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
    sweep?.cancel();
    if (cover.contains(anchor)) {
      enterProfile();
      return;
    }
    if (section === cover) return;
    const top = section.getBoundingClientRect().top - document.querySelector('.mast').offsetHeight;
    const limit = document.documentElement.scrollHeight - innerHeight;
    const distance = Math.min(limit - scrollY, Math.max(-scrollY, top));
    if (Math.abs(distance) < 100) return;
    const direction = Math.sign(distance);
    sweep = flare.animate([
      {opacity:0, transform:`translateY(${direction * 12}vh) scaleX(.12)`},
      {opacity:.48, transform:'translateY(0) scaleX(1)', offset:.42},
      {opacity:0, transform:`translateY(${direction * -10}vh) scaleX(.3)`}
    ], {duration:Math.min(820, 400 + Math.abs(distance) * .24), easing:'ease-in-out'});
  });
})();

// Редкие светлые пылинки на обложке. На внутренних экранах цикл остановлен.
(() => {
  const canvas = document.getElementById('dust');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  let frame, last = 0;
  const dust = Array.from({length:170}, () => ({
    x:Math.random(), y:Math.random(), speed: .008 + Math.random()*.014,
    r:.33 + Math.random()**3 * 1.1, phase:Math.random()*Math.PI*2
  }));
  function draw(t) {
    if (motion.matches) frame=requestAnimationFrame(draw);
    if (t && t-last < 32) return;
    last=t;
    const {clientWidth:w,clientHeight:h}=canvas;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#eeefff';
    const count = Math.min(dust.length,Math.max(50,w*h/7500));
    for (let i=0;i<count;i++) {
      const p=dust[i], x=w*p.x+Math.sin(p.phase+t*.0003)*16;
      const y=h*(1-((1-p.y+t*.001*p.speed)%1));
      ctx.globalAlpha=(.42+.31*Math.sin(p.phase+t*.001))*Math.sin(Math.PI*y/h);
      ctx.beginPath();
      ctx.arc(x,y,p.r,0,Math.PI*2);
      ctx.fill();
    }
  }
  function start() {
    cancelAnimationFrame(frame);
    if (document.hidden || !canvas.clientWidth) return;
    const ratio=Math.min(devicePixelRatio,2);
    canvas.width=canvas.clientWidth*ratio;
    canvas.height=canvas.clientHeight*ratio;
    ctx.scale(ratio,ratio);
    draw(0);
  }
  addEventListener('resize',start);
  addEventListener('hashchange',start);
  document.addEventListener('visibilitychange',start);
  motion.addEventListener('change',start);
  if ('ResizeObserver' in window) new ResizeObserver(start).observe(canvas);
  start();
})();
