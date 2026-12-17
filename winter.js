(() => {
  const canvas = document.querySelector('#snow');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let flakes, width, height, frame, previous;
  let mouseX = -999, mouseY = -999;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') { mouseX = e.clientX; mouseY = e.clientY; }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouseX = mouseY = -999; });
  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    width = innerWidth;
    height = innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    flakes = Array.from({ length: Math.min(72, Math.max(24, width * height / 15500)) }, (_, i) => ({
      x: Math.random() * width, y: Math.random() * height,
      r: i % 9 ? 0.65 + Math.random() * 1.3 : 5 + Math.random() * 3,
      phase: Math.random() * 6.28, speed: 16 + Math.random() * 29
    }));
    restart();
  }
  function draw(now) {
    const dt = Math.min(.06, (now - previous) / 1000);
    previous = now;
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      flake.y += flake.speed * dt;
      if (flake.y > height + 10) flake.y = -10;
      const dx = flake.x - mouseX, dy = flake.y - mouseY, far = Math.hypot(dx, dy);
      if (far < 110 && far > 0 && !reduced.matches) {
        const push = (1 - far / 110) * 90 * dt;
        flake.x += dx / far * push;
        flake.y += dy / far * push;
      }
      // Сдвинутые за край снежинки возвращаются с другой стороны.
      flake.x = (flake.x + width) % width;
      const angle = now / 1700 + flake.phase;
      const x = flake.x + 18 * Math.sin(angle);
      const r = flake.r;
      ctx.save();
      ctx.translate(x, flake.y);
      ctx.globalAlpha = Math.abs(x - width / 2) < 215 && Math.abs(flake.y - height / 2) < 230 ? .05 : .24;
      ctx.strokeStyle = '#bababa';
      ctx.beginPath();
      if (r > 4) {
        ctx.rotate(angle / 2);
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.moveTo(0, 0); ctx.lineTo(0, r);
          ctx.moveTo(-r * .24, r * .8); ctx.lineTo(0, r * .55); ctx.lineTo(r * .24, r * .8);
        }
      } else {
        ctx.arc(0, 0, r, 0, 2 * Math.PI);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = .65;
      }
      ctx.stroke();
      ctx.restore();
    }
    if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function restart() {
    cancelAnimationFrame(frame);
    previous = performance.now();
    draw(previous);
  }
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', restart);
  reduced.addEventListener('change', restart);
  resize();
})();
