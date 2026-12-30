const $ = selector => document.querySelector(selector);
const nick = profile.nick.trim().replace(/^@+/, '') || 'nick';
const initial = document.createElement('span');
initial.className = 'initial';
initial.textContent = nick[0].toUpperCase();
$('.username').replaceChildren(initial, nick.slice(1));
document.querySelectorAll('.handle').forEach(el => el.textContent = '@' + nick);


$('.bio').textContent = profile.bio;
const discordId = profile.discordId.trim() || profile.discord.match(/discord\.com\/users\/(\d+)/)?.[1];
const hasId = /^\d{17,20}$/.test(discordId);
for (const key of ['telegram', 'discord']) {

  let url = profile[key].trim();
  if (key === 'discord' && !url && hasId) url = 'https://discord.com/users/' + discordId;
  const link = $('#' + key);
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
  const reduceTitle = matchMedia('(prefers-reduced-motion: reduce)');
  reduceTitle.addEventListener('change',tick);
  function tick() {
    clearTimeout(timer);
    if (reduceTitle.matches) { document.title = '@' + nick; return; }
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

// Синхронизация подсветки с аудио.
function setupLyrics(audio) {
  if (!profile.lyrics?.length) return;
  const line = document.createElement('div');
  line.className = 'lyric-line';
  line.setAttribute('role', 'group');
  line.setAttribute('aria-label', 'Текст песни');
  $('.timeline').before(line);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const rows = [];
  const notes = [];

  // Повтор одной фразы оставляет буквы на месте и запускает новую волну света.
  for (const [start, text, offsets = [], end] of [[0, ''], ...profile.lyrics]) {
    let row = rows.at(-1);
    if (!row || row.text !== text) {
      const el = document.createElement('span');
      el.className = 'lyric-phrase' + (text.includes('|') ? ' sliced' : '');
      el.setAttribute('aria-hidden', 'true');
      if (text) text.trim().split(/\s+|\|/).forEach((word, i) => {
        if (i && !word.startsWith('-')) el.append(' ');
        const part = document.createElement('span');
        part.textContent = word;
        el.append(part);
      });
      line.append(el);
      row = { start, text, el, notes: [], visible: false };
      rows.push(row);
    }
    row.end = end;
    if (!text || offsets.length + 1 !== row.el.children.length) continue;
    const times = [start, ...offsets.map(offset => start + offset)];
    times.forEach((time, i) => {
      const note = { start: time, end: times[i + 1] ?? end, el: row.el.children[i] };
      notes.push(note);
      row.notes.push(note);
    });
  }
  notes.forEach((note, i) => {
    note.end = Math.min(note.end ?? Infinity, notes[i + 1]?.start ?? Infinity);
    note.length = note.end - note.start;
    note.held = note.length >= .41 && Number.isFinite(note.length);

  });
  // На стыке слов обе огибающие пересекаются ровно на метке вокала.
  notes.forEach((note, i) => {
    const width = Math.min(.095, note.length * .39);
    const prev = notes[i - 1], next = notes[i + 1];
    note.attack = prev && prev.end >= note.start - .001 ? prev.release : width;
    note.release = next && next.start <= note.end + .001
      ? Math.min(width, next.length * .39) : Math.min(.15, note.length * .6);
  });
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const gap = row.start - (prev?.end ?? row.start);
    row.lead = Math.min(.28, .105 + Math.max(0, gap) * .65);
    row.tail = Math.min(.09, (row.notes[0]?.length ?? .3) * .42);
  });
  function ease(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  }
  function blend(row, time) {
    if (motion.matches) return Number(time >= row.start);
    return ease((time - row.start + row.lead) / (row.lead + row.tail));
  }

  let frame, lit;
  function sync() {
    cancelAnimationFrame(frame);
    const time = audio.currentTime;
    let current = null;
    rows.forEach((row, i) => {
      const incoming = i ? blend(row, time) : 1;
      const outgoing = rows[i + 1] ? blend(rows[i + 1], time) : 0;
      const opacity = incoming - outgoing;
      if (row.visible !== (opacity > 0)) {
        row.visible = opacity > 0;
        if (!row.visible) row.el.setAttribute('aria-hidden', 'true');
        row.el.style.visibility = row.visible ? 'visible' : 'hidden';
      }
      if (!row.visible) return;
      const hidden = !row.text || time < row.start || time >= (rows[i+1]?.start ?? Infinity);
      if (row.el.getAttribute('aria-hidden') !== String(hidden)) {
        row.el.setAttribute('aria-hidden', String(hidden));
      }
      row.el.style.opacity = opacity.toFixed(4);
      row.el.style.transform = motion.matches ? 'none'
        : 'translateY(' + ((1 - incoming - outgoing) * 9).toFixed(2) + 'px)';

      // У нескольких повторов может быть один и тот же элемент слова.
      const lights = new Map();
      for (const note of row.notes) {
        const active = time + 1e-7 >= note.start && time + 1e-7 < note.end;
        if (active) current = note.el;
        const level = motion.matches ? Number(active) :
          ease(.5 + (time - note.start) / (2 * note.attack)) *
          ease(.5 + (note.end - time) / (2 * note.release));
        const prior = lights.get(note.el);
        if (!prior || level > prior.level) lights.set(note.el, { level, note });
      }
      for (const [el, { level, note }] of lights) {
        const light = level.toFixed(3);
        if (el.style.getPropertyValue('--light') !== light) el.style.setProperty('--light', light);
        if (level && note.length > 0 && Number.isFinite(note.length) && !motion.matches) {
          const progress = Math.min(1, Math.max(0, (time - note.start) / note.length));
          // Быстрые слоги идут ровно, на длинной ноте блик замедляется к концу.
          const sweep = note.held ? progress * (1.42 - .42 * progress) : progress;
          el.style.setProperty('--sung', (100 * sweep).toFixed(2) + '%');
        }
      }
    });
    if (lit !== current) {
      lit?.classList.remove('is-current');
      lit = current;
      lit?.classList.add('is-current');
    }
    if (!audio.paused && !audio.ended && !document.hidden && !audio.seeking) {
      frame = requestAnimationFrame(sync);
    }
  }
  for (const event of ['playing', 'pause', 'seeking', 'seeked', 'ratechange', 'ended']) {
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
  const volumeToggle = $('#volume-toggle');
  const volumePanel = $('#volume-panel');
  const volumeControl = $('.volume-control');
  const slider = $('#volume');

  function showVolume(open) {
    volumePanel.hidden = !open;
    volumeToggle.setAttribute('aria-expanded', String(open));
    volumeToggle.setAttribute('aria-label', open ? 'Закрыть регулятор громкости' : 'Громкость');
    volumeToggle.title = open ? 'Закрыть' : 'Громкость ' + slider.value + '%';
    $('.track-copy').style.visibility = open ? 'hidden' : '';
    if (open) slider.focus({preventScroll:true});
  }
  volumeToggle.onclick = () => showVolume(volumePanel.hidden);
  function dismissVolume(event) {
    if (!volumePanel.hidden && !volumeControl.contains(event.target)) showVolume(false);
  }
  document.addEventListener('pointerdown', dismissVolume);
  document.addEventListener('focusin', dismissVolume);
  volumeControl.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !volumePanel.hidden) {
      showVolume(false);
      volumeToggle.focus({preventScroll:true});
    }
  });
  const error = $('#audio-error');
  $('#track-title').textContent = profile.trackTitle?.trim() || 'Название не указано';
  $('#track-version').textContent = profile.trackVersion || '';

  const seek = $('#seek');
  const wave = $('.wave');
  const preview = $('.preview');
  const elapsed = $('#elapsed');
  const duration = $('#duration');

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }
  // Индикатор движется по часам трека, без накопления задержки после перемотки.
  let progressFrame, lastSecond = -1;
  function syncTime() {
    if (seek.disabled) return;
    const time = audio.currentTime;
    const position = Math.min(100, Math.max(0, 100 * time / audio.duration));
    wave.style.setProperty('--played', position.toFixed(5) + '%');
    seek.value = time;
    if (lastSecond !== Math.floor(time)) {
      lastSecond = Math.floor(time);
      elapsed.textContent = clock(time);
      seek.setAttribute('aria-valuetext', elapsed.textContent + ' из ' + duration.textContent);
    }
  }
  function followAudio() {
    cancelAnimationFrame(progressFrame);
    syncTime();
    if (!audio.paused && !audio.ended && !audio.seeking && !document.hidden && !seek.disabled) {
      progressFrame = requestAnimationFrame(followAudio);
    }
  }
  function syncDuration() {
    seek.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
    if (seek.disabled) return;
    seek.max = audio.duration;
    duration.textContent = clock(audio.duration);
    lastSecond = -1;
    followAudio();
  }
  audio.addEventListener('durationchange', syncDuration);
  for (const event of ['playing', 'pause', 'seeking', 'seeked', 'ended', 'ratechange']) {
    audio.addEventListener(event, followAudio);
  }
  document.addEventListener('visibilitychange', followAudio);
  {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function feedback(button) {
      if (reduced.matches) return;
      const icon = button.querySelector('svg');
      icon.getAnimations().forEach(animation => animation.cancel());
      icon.animate([
        { transform: 'scale(.73) rotate(-10deg)' },
        { transform: 'scale(1.09) rotate(2deg)', offset: .56 },
        { transform: 'none' }
      ], { duration: 380, easing: 'cubic-bezier(.24,.65,.32,1)' });
    }
    for (const event of ['play', 'pause']) audio.addEventListener(event, () => feedback(play));
    // Значок подпрыгивает только при смене режима, а не на каждом шаге ползунка.
    mute.addEventListener('soundtoggle', () => feedback(volumeToggle));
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
    if (!seek.disabled) audio.currentTime = seek.valueAsNumber;
    syncLyrics?.();
    syncTime();
  };
  syncDuration();

  const sound = $('.sound');
  let playing = false;
  let level = slider.valueAsNumber / 100, lastLevel = level, silent = false, context, gain;
  function updateSoundButton() {
    const muted = audio.muted || level === 0;
    const paused = audio.paused || audio.error;
    const label = paused ? 'Музыка' : muted ? 'Вкл. звук' : playing ? 'Пауза' : 'Загрузка…';
    const action = paused ? 'Включить музыку' : muted ? 'Включить звук' : playing ? 'Пауза' : 'Отменить запуск';
    sound.classList.toggle('audible', !paused && playing && !muted);
    sound.querySelector('.sound-label').textContent = label;
    sound.title = action;
    sound.setAttribute('aria-label', action);
  }
  function updatePlay() {
    const active = playing && !audio.paused && !audio.error;
    const pending = !active && !audio.paused && !audio.error;
    $('.music-player').classList.toggle('playing', active);
    $('.music-player').classList.toggle('loading', pending);
    updateSoundButton();
    play.setAttribute('aria-label', active ? 'Пауза' : pending ? 'Отменить запуск' : 'Воспроизвести');
    $('#play-icon').setAttribute('d', active ? 'M5 4h5v16H5ZM14 4h5v16h-5Z' : 'M7 4 20 12 7 20Z');
  }
  for (const event of ['play', 'waiting', 'playing', 'pause', 'ended', 'error']) {
    audio.addEventListener(event, () => {
      playing = event === 'playing';
      if (event === 'error') error.hidden = false;
      updatePlay();
    });
  }

  async function togglePlayback() {
    if (!audio.paused) {
      audio.pause();
      return;
    }
    error.hidden = true;
    try {
      connectGain();
      await audio.play();
    } catch (reason) {
      if (reason.name === 'AbortError') return;
      error.hidden = false;
      updatePlay();
    }
  }
  play.onclick = togglePlayback;
  sound.onclick = () => {
    const muted = audio.muted || level === 0;
    if (muted) mute.click();
    if (audio.paused || !muted) togglePlayback();
  };

  audio.volume = level;
  // iPhone и iPad игнорируют audio.volume, там громкость задаётся через Web Audio.
  const needsGain = audio.volume !== level;
  updatePlay();
  function applyVolume() {
    const off = audio.muted || level === 0;
    audio.volume = level;
    if (gain) gain.gain.value = audio.muted ? 0 : level;
    slider.value = off ? 0 : Math.round(level * 100);
    slider.setAttribute('aria-valuetext', slider.value + '%');
    $('#volume-value').textContent = slider.value + '%';
    if (volumePanel.hidden) volumeToggle.title = 'Громкость ' + slider.value + '%';
    updateSoundButton();
    mute.setAttribute('aria-label', off ? 'Включить звук' : 'Выключить звук');
    mute.title = mute.getAttribute('aria-label');
    $('#waves').setAttribute('d', off ? 'M16 9l6 6m0-6-6 6' : 'M16 9q3 3 0 6m3-9q6 6 0 12');
    if (off !== silent) {
      silent = off;
      mute.dispatchEvent(new Event('soundtoggle'));
    }
  }
  function connectGain() {
    const Context = window.AudioContext || window.webkitAudioContext;
    // При открытии файла с диска (file://) Web Audio заглушил бы трек.
    if (!needsGain || !Context || !location.protocol.startsWith('http')) return;
    if (!context) {
      context = new Context();
      gain = context.createGain();
      context.createMediaElementSource(audio).connect(gain).connect(context.destination);
      applyVolume();
    }
    if (context.state !== 'running') context.resume().catch(() => audio.pause());
  }
  slider.oninput = () => {
    level = slider.valueAsNumber / 100;
    if (level) lastLevel = level;
    audio.muted = false;
    applyVolume();
  };
  mute.onclick = () => {
    if (audio.muted || level === 0) {
      audio.muted = false;
      level = level || lastLevel;
    } else {
      audio.muted = true;
    }
    applyVolume();
  };
  audio.onvolumechange = () => { if (!needsGain) level = audio.volume; applyVolume(); };
  applyVolume();

}
setupPlayer();

function setupPresence(id) {
  const card = $('#discord-status');
  const labels = { online: 'В сети', idle: 'Неактивен', dnd: 'Не беспокоить', offline: 'Не в сети' };
  const key = 'discord:last-confirmed:' + id;
  let lastConfirmed = 0;
  try { lastConfirmed = Number(localStorage.getItem(key)); } catch { /* Локальное хранилище отключено. */ }
  let delay = 3000;
  let retry;
  let fallback;
  let socket;
  let heartbeat;
  let deadline;

  function show(user) {
    const status = user?.discord_status;
    if (!Object.hasOwn(labels, status)) return false;
    // Храним одно время подтверждённого статуса. Lanyard не сообщает время выхода.
    if (status !== 'offline') {
      lastConfirmed = Date.now();
      try { localStorage.setItem(key, String(lastConfirmed)); } catch { /* Только на время просмотра. */ }
    }
    card.dataset.status = status;
    card.textContent = labels[status];
    card.removeAttribute('title');
    if (status === 'offline' && lastConfirmed > 0 && lastConfirmed <= Date.now()) {
      const when = new Date(lastConfirmed);
      const date = when.toLocaleDateString('ru-RU', { day:'2-digit', month:'2-digit', year:'2-digit' });
      const time = when.toLocaleTimeString('ru-RU', { hour:'2-digit', minute:'2-digit' });
      card.textContent = 'Был в сети ' + date + ' в ' + time;
      card.title = 'Последнее подтверждение в этом браузере. Реальное время выхода может быть позже.';
    }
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
      const data = await response.json();
      if (controller !== fallback) return;
      if (response.status === 404 && data?.error?.code === 'user_not_monitored') {
        // Профиль не отслеживается. Ссылки доступны и без статуса.
        card.hidden = true;
        clearTimeout(retry);
        disconnect();
        return;
      }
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
    card.hidden = true;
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
    card.hidden = true;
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
