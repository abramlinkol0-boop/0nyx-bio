// Сцена общая для профиля и проектов. При отключённой анимации
// показываем соответствующий ракурс без поворота и без задержки.
(() => {
  const stage = document.querySelector('.stage');
  const scene = document.querySelector('.scene');
  const side = scene.querySelector('.hero-art');
  const front = scene.querySelector('.front-art');
  const canvas = scene.querySelector('canvas');
  const ctx = canvas.getContext('2d', {alpha:false});
  const layer = document.createElement('canvas');
  const overlay = layer.getContext('2d', {alpha:false});
  // Кольцо рисуется отдельно и обрезается по маске неба той же формы, что и фигура.
  const ring = scene.querySelector('.ring-art');
  const halo = ring.getContext('2d');
  const sky = document.createElement('canvas'), skyCtx = sky.getContext('2d');
  const part = document.createElement('canvas'), partCtx = part.getContext('2d');
  const sideSky = new Image(), frontSky = new Image();
  sideSky.src = skyMasks.side;
  frontSky.src = skyMasks.front;
  function drawRing(turn, reveal) {
    const { width, height } = canvas;
    if (ring.width !== width || ring.height !== height) {
      ring.width = sky.width = part.width = width;
      ring.height = sky.height = part.height = height;
    }
    skyCtx.clearRect(0, 0, width, height);
    skyCtx.globalCompositeOperation = 'lighter';
    for (const [mask, image, alpha] of [[sideSky, side, 1 - reveal], [frontSky, front, reveal]]) {
      if (!alpha) continue;
      project(partCtx, mask, turn, image === side);
      skyCtx.globalAlpha = alpha;
      skyCtx.drawImage(part, 0, 0);
    }
    halo.globalCompositeOperation = 'source-over';
    halo.clearRect(0, 0, width, height);
    const x = width / 2, y = height * .51;
    const glow = halo.createRadialGradient(x, y, height * .29, x, y, height * .38);
    for (const [at, alpha] of [[0, 0], [.33, .2], [.49, .6], [.51, 1], [.58, 1], [.61, .33], [1, 0]]) {
      glow.addColorStop(at, `rgba(255,255,255,${alpha})`);
    }
    halo.fillStyle = glow;
    halo.fillRect(0, 0, width, height);
    halo.globalCompositeOperation = 'destination-in';
    halo.drawImage(sky, 0, 0);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = x => Math.min(1, Math.max(0, x));
  function ease(x) {
    const v = clamp(x);
    return v * v * (3 - 2 * v);
  }

  // Пары координат кончиков шипов и краёв мантии в общей сетке 1199×675.
  // Первый ракурс уже отражён. Центральный шип проходит более длинную дугу.
  const points = [
    [0,0,0,0], [371,675,299,675], [428,182,416,212], [463,148,446,147],
    [477,122,463,115], [498,78,515,76], [571,53,600,37], [674,75,685,76],
    [735,130,737,115], [763,157,753,147], [783,237,784,212],
    [872,675,900,675], [1199,0,1199,0]
  ];
  const mix = (a,b,t) => a + (b - a) * t;
  function project(target, image, turn, mirrored = image === side) {
    const { width, height } = canvas;
    const sx = image.naturalWidth / 1199;
    target.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? width : 0, 0);
    target.clearRect(0, 0, width, height);
    const start = mirrored ? 0 : 2;
    const factor = mirrored ? turn : turn - 1;
    let x0 = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const x1 = Math.round(mix(b[0], b[2], turn) * width / 1199);
      const step = i === 1 || i === points.length - 1 ? x1 - x0 : 2;
      for (let x = x0; x < x1; x += step) {
        const w = Math.min(step, x1 - x);
        const t = (x - x0) / (x1 - x0);
        const left = mix(a[start], b[start], t);
        const span = (b[start] - a[start]) * w / (x1 - x0);
        const shift = mix(a[3]-a[1], b[3]-b[1], t) * factor;
        // Смещение шипов постепенно сходит на нет к плечам.
        const stretch = 1 - shift / Math.max(300,675 - mix(a[start+1], b[start+1], t));
        const srcX = (mirrored ? 1199 - left - span : left) * sx;
        const destX = mirrored ? width - x - w : x;
        target.drawImage(image, srcX, 0, span * sx, image.naturalHeight,
          destX, height * (1 - stretch), w, height * stretch);
      }
      x0 = x1;
    }
  }

  let frame = 0;
  let last = -1;
  // Показанное положение догоняет прокрутку пружиной без отскока:
  // ступеньки колёсика мыши превращаются в непрерывное движение.
  const stiffness = 9;
  let shown = 0, speed = 0, then = 0, wasActive = false;

  function update(now = performance.now()) {
    frame = 0;
    const active = document.body.classList.contains('entered');
    const distance = Math.max(1, Math.min(stage.offsetHeight * .92,
      document.documentElement.scrollHeight - innerHeight));
    const position = active ? clamp(-stage.getBoundingClientRect().top / distance) : 0;
    const target = reduced.matches ? Number(position >= .55) : position;
    const dt = then ? Math.min(.05, Math.max(0, now - then) / 1000) : 1 / 60;
    then = now;
    if (reduced.matches || !active || !wasActive) {
      shown = target;
      speed = 0;
    } else {
      // Точное решение критически затухающей пружины, не зависит от частоты кадров.
      const offset = shown - target;
      const push = (speed + stiffness * offset) * dt;
      const decay = Math.exp(-stiffness * dt);
      shown = target + (offset + push) * decay;
      speed = (speed - stiffness * push) * decay;
    }
    wasActive = active;
    if (Math.abs(shown - target) < .0004 && Math.abs(speed) < .004) {
      shown = target;
      speed = 0;
      then = 0;
    } else {
      schedule();
    }
    render(ease(shown));
  }

  function render(turn) {
    const ready = side.naturalWidth && front.naturalWidth &&
      sideSky.naturalWidth && frontSky.naturalWidth;
    const width = Math.min(1672, 4 * Math.ceil(scene.querySelector('.portrait').clientWidth *
      Math.min(devicePixelRatio, 1.5) / 4));
    if (last === turn && canvas.width === width) return;
    last = turn;
    const reveal = ease((turn - .12) / .76);
    const pass = Math.sin(Math.PI * reveal) ** 2;
    scene.style.setProperty('--turn', turn.toFixed(5));
    scene.style.setProperty('--reveal', reveal.toFixed(5));
    // Холст рисует все положения, включая крайние: подмены картинки на него нет.
    const draw = ctx && overlay && ready && width;
    scene.classList.toggle('rendered', Boolean(draw));
    if (!draw) return;
    if (width !== canvas.width) {
      canvas.width = layer.width = width;
      canvas.height = layer.height = Math.round(width * 675 / 1199);
    }
    // Оба ракурса приведены к одной форме, поэтому просто растворяются друг в друге.
    if (reveal < 1) project(ctx, side, turn);
    else project(ctx, front, turn);
    ctx.resetTransform();
    if (reveal > 0 && reveal < 1) {
      project(overlay, front, turn);
      ctx.globalAlpha = reveal;
      ctx.drawImage(layer, 0, 0);
    }
    // Лёгкое затемнение в середине поворота.
    if (pass > .001) {
      ctx.globalAlpha = .18 * pass;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.globalAlpha = 1;
    drawRing(turn, reveal);
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function refresh() {
    last = -1;
    schedule();
  }
  const size = new ResizeObserver(refresh);
  size.observe(stage);
  size.observe(scene);
  new MutationObserver(refresh).observe(document.body, {attributes:true,attributeFilter:['class']});
  side.addEventListener('load', refresh);
  front.addEventListener('load', refresh);
  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('pageshow', refresh);
  reduced.addEventListener('change', refresh);
  // Заранее декодируем картинки, чтобы первый кадр не подвисал.
  Promise.allSettled([side, front, sideSky, frontSky].map(image => image.decode())).then(refresh);
  update();
})();
