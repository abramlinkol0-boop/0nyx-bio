const $ = selector => document.querySelector(selector);
const nick = profile.nick.trim().replace(/^@+/, '') || 'nick';
$('.username').textContent = nick;
$('.handle').textContent = '@' + nick;


$('.bio').textContent = profile.bio;
const discordId = profile.discordId.trim() || profile.discord.match(/discord\.com\/users\/(\d+)/)?.[1];
const hasId = /^\d{17,20}$/.test(discordId);
for (const key of ['telegram', 'discord']) {
  const link = $('#' + key);
  let url = profile[key].trim();
  if (key === 'discord' && !url && hasId) url = 'https://discord.com/users/' + discordId;
  if (/^https:\/\//i.test(url)) {
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  } else {
    link.setAttribute('aria-disabled', 'true');
  }
}

// По часам вычисляем кадр заново даже после заморозки фоновой вкладки.
function animateTitle() {
  const letters = typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(nick), item => item.segment)
    : Array.from(nick);
  const typing = letters.length * 180;
  const hold = typing + 1600;
  const cycle = hold + letters.length * 110 + 550;
  const start = Date.now();
  let timer;
  function tick() {
    clearTimeout(timer);
    const t = Math.max(0, Date.now() - start) % cycle;
    const count = t < typing ? Math.floor(t / 180)
      : Math.max(0, letters.length - Math.floor(Math.max(0, t - hold) / 110));
    const title = '@' + letters.slice(0, count).join('');
    if (document.title !== title) document.title = title;
    timer = setTimeout(tick, document.hidden ? 250 : 70);
  }
  document.addEventListener('visibilitychange', tick);
  tick();
}
animateTitle();

// Синхронизируем и начало слога, и окончание ноты с позицией MP3.
function setupLyrics(audio) {
  if (!profile.lyrics?.length) return;
  const cues = profile.lyrics.map(([start, text, offsets = [], end], index) => {
    const words = text.trim() ? text.trim().split(/\s+|\|/) : [];
    const times = offsets.length === words.length - 1
      ? [start, ...offsets.map(offset => start + offset)] : [];
    const next = profile.lyrics[index + 1]?.[0] ?? Infinity;
    return { start, text, words, times, end: Math.min(end ?? next, next) };
  });
  const line = document.createElement('div');
  line.className = 'lyric-line';
  line.setAttribute('role', 'group');
  line.setAttribute('aria-label', 'Текст песни');
  $('.timeline').before(line);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active, current, lit, timer, frame;

  function show(cue, smooth, repeated) {
    const previous = current;
    current = document.createElement('span');
    current.className = 'lyric-phrase';
    current.classList.toggle('sliced', !!cue?.text.includes('|'));
    if (!cue?.words.length) {
      current.textContent = '✦';
      current.setAttribute('aria-hidden', 'true');
    } else {
      cue.words.forEach((word, i) => {
        const span = document.createElement('span');
        span.textContent = word;
        const duration = (cue.times[i + 1] ?? cue.end) - cue.times[i];
        if (Number.isFinite(duration)) {
          const attack = Math.min(145, duration * 450);
          span.style.setProperty('--attack', attack + 'ms');
          span.style.setProperty('--release', Math.min(265, duration * 820) + 'ms');
          if (duration >= .41) span.classList.add('held');
        }
        if (i && !word.startsWith('-')) current.append(' ');
        current.append(span);
      });
    }
    line.replaceChildren(current);
    lit = null;
    if (!smooth) return;
    const beat = cue?.times[1] - cue?.start;
    const fast = beat < .21;
    if (previous && !repeated) {
      previous.setAttribute('aria-hidden', 'true');
      previous.querySelector('.is-current')?.classList.remove('is-current');
      line.prepend(previous);
      const fade = previous.animate([
        { opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }
      ], { duration: fast ? 110 : 205, easing: 'ease-out', fill: 'forwards' });
      fade.onfinish = () => previous.remove();
    }
    current.animate([
      { opacity: repeated ? .65 : fast ? .45 : .12, transform: 'translateY(3px)' },
      { opacity: 1, transform: 'translateY(0)' }
    ], { duration: repeated ? 235 : fast ? 175 : 365, easing: 'cubic-bezier(.2,.68,.24,1)' });
  }

  function sync() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    const time = audio.currentTime;
    let next = cues.findIndex(cue => cue.start > time);
    if (next < 0) next = cues.length;
    const cue = cues[next - 1];
    const running = !audio.seeking && !audio.paused && audio.playbackRate > 0;
    const smooth = running && !motion.matches && !document.hidden;
    line.classList.toggle('instant', !smooth);
    if (!current || active !== cue) {
      const repeated = !!cue?.text && cue.text === active?.text;
      active = cue;
      show(cue, smooth, repeated);
    }
    const times = cue?.times || [];
    let word = times.findIndex(start => start > time);
    if (word < 0) word = times.length;
    const singing = word > 0 && time < cue.end;
    const highlighted = singing ? current.children[word - 1] : null;
    if (lit !== highlighted) {
      lit?.classList.remove('is-current');
      lit = highlighted;
      lit?.classList.add('is-current');
    }
    const boundary = singing ? (times[word] ?? cue.end) : cues[next]?.start;
    const sustained = lit?.classList.contains('held') && !motion.matches;
    if (sustained) {
      const start = times[word - 1];
      const progress = (time - start) / (boundary - start);
      lit.style.setProperty('--sung', (progress * 100).toFixed(2) + '%');
    }
    if (!running || !Number.isFinite(boundary)) return;
    const delay = (boundary - time) * 1000 / audio.playbackRate;
    if (!document.hidden && (sustained || delay < 90)) {
      frame = requestAnimationFrame(sync);
    } else {
      timer = setTimeout(sync, Math.max(12, delay - (document.hidden ? 0 : 75)));
    }
  }
  for (const event of ['playing', 'pause', 'timeupdate', 'seeking', 'seeked', 'ratechange', 'ended']) {
    audio.addEventListener(event, sync);
  }
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
  sync();
  return sync;
}


function setupPlayer() {
  const audio = $('#audio');
  const syncLyrics = setupLyrics(audio);
  const play = $('#play-button');
  const mute = $('#mute');
  const error = $('#audio-error');
  $('#track-title').textContent = profile.trackTitle;

  const seek = $('#seek');
  const wave = $('.wave');
  const preview = $('.preview');
  const elapsed = $('#elapsed');
  const duration = $('#duration');

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
  function syncTime() {
    if (seek.disabled) return;
    const time = audio.currentTime;
    seek.value = time;
    wave.style.setProperty('--played', (time / audio.duration * 100) + '%');
    elapsed.textContent = clock(time);
    seek.setAttribute('aria-valuetext', elapsed.textContent + ' из ' + duration.textContent);
  }
  function syncDuration() {
    seek.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
    if (seek.disabled) return;
    seek.max = audio.duration;
    duration.textContent = clock(audio.duration);
    syncTime();
  }
  audio.addEventListener('durationchange', syncDuration);
  for (const event of ['timeupdate', 'seeking', 'seeked', 'ended']) {
    audio.addEventListener(event, syncTime);
  }
  seek.addEventListener('pointermove', event => {
    if (seek.disabled || event.pointerType === 'touch') return;
    const rect = seek.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    preview.textContent = clock(x * audio.duration);
    preview.style.left = (100 * x) + '%';
  });
  seek.addEventListener('pointerleave', () => { preview.textContent = ''; });
  seek.oninput = () => {
    audio.currentTime = seek.valueAsNumber;
    syncLyrics?.();
    syncTime();
  };
  syncDuration();

  function updatePlay() {
    $('.music-player').classList.toggle('playing', !audio.paused);
    $('.state').textContent = audio.paused ? 'На паузе' : 'Сейчас играет';
    play.setAttribute('aria-label', audio.paused ? 'Воспроизвести' : 'Пауза');
    $('#play-icon').setAttribute('d', audio.paused ? 'M7 4 20 12 7 20Z' : 'M5 4h5v16H5ZM14 4h5v16h-5Z');
  }
  async function start() {
    error.hidden = true;
    try {
      await audio.play();
    } catch (reason) {
      if (reason.name !== 'AbortError') {
        error.hidden = false;
      }
      updatePlay();
    }
  }
  play.onclick = () => audio.paused ? start() : audio.pause();
  const welcome = $('.welcome');
  welcome.addEventListener('click', () => {
    start();

    const portrait = $('.portrait');
    const from = portrait.getBoundingClientRect();
    welcome.inert = true;
    welcome.classList.add('leaving');
    $('.page').hidden = false;
    // Сохраняем аватар на экране при переходе между разными сетками.
    const slot = $('.portrait-slot');
    const to = slot.getBoundingClientRect();
    const spacer = document.createElement('span');
    spacer.style.height = from.height + 'px';
    spacer.className = 'portrait-spacer';
    portrait.replaceWith(spacer);
    slot.replaceWith(portrait);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timing = { duration: 860, easing: 'cubic-bezier(.2,.8,.2,1)' };
      portrait.animate([
        { transform: 'translate(' + (from.left-to.left) + 'px,' + (from.top-to.top) + 'px) scale(' + from.width/to.width + ',' + from.height/to.height + ')' },
        { transform: 'none' }
      ], timing);
    }
    $('.username').focus({ preventScroll: true });
    setTimeout(() => welcome.remove(), 500);
  }, { once: true });
  audio.onplay = audio.onpause = audio.onended = updatePlay;
  updatePlay();
  mute.onclick = () => { audio.muted = !audio.muted; };
  audio.onvolumechange = () => {
    mute.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
    $('#waves').setAttribute('d', audio.muted ? 'M16 9l6 6m0-6-6 6' : 'M16 9q3 3 0 6m3-9q6 6 0 12');
  };
}
setupPlayer();

function setupPresence(id) {
  const card = $('.discord-card');
  const labels = { online: 'Online', idle: 'Idle', dnd: 'Do Not Disturb', offline: 'Offline' };
  let delay = 3000;
  let retry;
  let fallback;
  let socket;
  let heartbeat;
  let deadline;

  function show(user) {
    const status = user?.discord_status;
    if (!Object.hasOwn(labels, status)) return false;
    $('#discord-name').textContent = user.discord_user?.global_name || user.discord_user?.username || 'Discord';
    $('#discord-status').textContent = labels[status];
    $('#status-dot').className = 'status-dot ' + status;
    card.hidden = false;
    return true;
  }

  async function poll() {
    fallback?.abort();
    const controller = fallback = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://api.lanyard.rest/v1/users/' + id, {
        signal: controller.signal, cache: 'no-store'
      });
      const data = response.ok && await response.json();
      if (controller === fallback && !show(data?.data)) card.hidden = true;
    } catch {
      if (controller === fallback) card.hidden = true;
    } finally {
      clearTimeout(timeout);
    }
  }

  function disconnect() {
    clearInterval(heartbeat);
    clearTimeout(deadline);
    if (socket) {
      socket.onclose = socket.onerror = socket.onmessage = null;
      socket.close();
      socket = null;
    }
  }
  function recover() {
    disconnect();
    poll();
    clearTimeout(retry);
    retry = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 30000);
  }
  function connect() {
    try {
      socket = new WebSocket('wss://api.lanyard.rest/socket');
    } catch {
      recover();
      return;
    }
    deadline = setTimeout(recover, 10000);
    socket.onclose = socket.onerror = recover;
    socket.onmessage = event => {
      let packet;
      try { packet = JSON.parse(event.data); } catch { return; }
      if (packet?.op === 1) {
        clearInterval(heartbeat);
        heartbeat = setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ op: 3 }));
        }, Number(packet.d?.heartbeat_interval) || 30000);
        socket.send(JSON.stringify({ op: 2, d: { subscribe_to_id: id } }));
      } else if (['INIT_STATE', 'PRESENCE_UPDATE'].includes(packet?.t) && show(packet.d)) {
        clearTimeout(deadline);
        fallback?.abort();
        fallback = null;
        delay = 3000;
      }
    };
  }
  window.addEventListener('pagehide', () => {
    disconnect();
    clearTimeout(retry);
    fallback?.abort();
    fallback = null;
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) connect();
  });
  connect();
}
if (hasId) setupPresence(discordId);

