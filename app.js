/* 크리스마스 포토부스 · 화면 동작
 *
 * 카메라 켜기 → 카운트다운 촬영 → 프레임 합성 → 저장까지의 흐름을 맡는다.
 * 그림 그리는 일은 draw.js(XmasDraw)가 한다. 사진은 어디로도 보내지 않는다.
 */
(() => {
  'use strict';

  const D = window.XmasDraw;

  const el = {};
  for (const id of [
    'bg', 'home', 'booth', 'result', 'year', 'sampleA', 'sampleB', 'startBtn', 'inappTip',
    'closeBtn', 'dots', 'soundBtn', 'stage', 'finder', 'video', 'still', 'deco', 'count', 'flash',
    'camError', 'camTitle', 'camText', 'camRetry', 'camAlbum', 'tabs', 'chips',
    'albumBtn', 'shutter', 'flipBtn', 'file',
    'retakeBtn', 'resultBody', 'resultImg', 'themes', 'caption', 'saveBtn', 'shareBtn', 'saveHint', 'toast',
  ]) {
    el[id] = document.getElementById(id);
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(|Line\//i.test(ua);

  const TIMERS = [3, 5, 10];
  const PREF_KEY = 'xmas-photobooth:v1';

  const state = {
    screen: 'home',
    tab: 'layout',
    layout: 'strip',
    filter: 'none',
    deco: 'lights',
    timer: 3,
    theme: 'cranberry',
    sound: true,
    caption: 'Merry Christmas',
    facing: 'user',
    mirror: true,
    stream: null,
    ready: false, // 카메라 화면이 나오고 있어 찍을 수 있는 상태
    shots: [],
    busy: false, // 연속 촬영 중
    run: 0, // 촬영을 취소하면 번호가 바뀌어, 기다리던 이전 촬영이 스스로 멈춘다
    blob: null,
  };

  /* ---------- 작은 도우미 ---------- */

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clock = () => (reduceMotion ? 0 : performance.now());
  const pad2 = (n) => String(n).padStart(2, '0');

  function today() {
    const d = new Date();
    return `${d.getFullYear()}. ${pad2(d.getMonth() + 1)}. ${pad2(d.getDate())}`;
  }

  let toastTimer = 0;
  function toast(message, ms = 2800) {
    el.toast.textContent = message;
    el.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('on'), ms);
  }

  function loadPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
      if (D.LAYOUTS[p.layout]) state.layout = p.layout;
      if (D.FILTERS[p.filter]) state.filter = p.filter;
      if (D.DECOS[p.deco]) state.deco = p.deco;
      if (TIMERS.includes(p.timer)) state.timer = p.timer;
      if (D.THEMES[p.theme]) state.theme = p.theme;
      if (typeof p.sound === 'boolean') state.sound = p.sound;
    } catch (e) {
      /* 저장소를 못 쓰는 브라우저에서는 기본값으로 */
    }
  }

  function savePrefs() {
    try {
      const { layout, filter, deco, timer, theme, sound } = state;
      localStorage.setItem(PREF_KEY, JSON.stringify({ layout, filter, deco, timer, theme, sound }));
    } catch (e) {
      /* 저장이 안 돼도 쓰는 데는 지장 없다 */
    }
  }

  // 프레임 글씨에 쓸 글꼴이 내려받아질 때까지 잠깐 기다린다 (캔버스는 준비 안 된 글꼴을 못 쓴다)
  function ensureFonts(text) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const sample = `${text || ''} Merry Christmas 0123456789.`;
    const jobs = [
      document.fonts.load('48px "Great Vibes"', sample),
      document.fonts.load('700 32px "Gowun Batang"', sample),
    ].map((p) => p.catch(() => {}));
    return Promise.race([Promise.all(jobs), sleep(2500)]);
  }

  /* ---------- 소리 ---------- */

  let audioCtx = null;
  function audio() {
    if (!state.sound) return null;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  // 카운트다운마다 울리는 작은 종소리
  function chime(last) {
    const a = audio();
    if (!a) return;
    const now = a.currentTime;
    for (const [freq, vol] of [[last ? 1568 : 1175, 0.14], [last ? 3136 : 2350, 0.05]]) {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }

  function shutterSound() {
    const a = audio();
    if (!a) return;
    const len = Math.floor(a.sampleRate * 0.09);
    const buffer = a.createBuffer(1, len, a.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    const src = a.createBufferSource();
    const gain = a.createGain();
    gain.gain.value = 0.25;
    src.buffer = buffer;
    src.connect(gain);
    gain.connect(a.destination);
    src.start();
  }

  function renderSound() {
    el.soundBtn.setAttribute('aria-pressed', String(state.sound));
    el.soundBtn.setAttribute('aria-label', state.sound ? '소리 끄기' : '소리 켜기');
    el.soundBtn.querySelector('use').setAttribute('href', state.sound ? '#i-bell' : '#i-bell-off');
  }

  /* ---------- 배경 (눈과 전구) ---------- */

  const bgCtx = el.bg.getContext('2d');
  let bgW = 0;
  let bgH = 0;
  let bgRatio = 1;

  const bgFlakes = (() => {
    const r = D.rng(77);
    const list = [];
    for (let i = 0; i < 56; i++) {
      list.push({ x: r(), y: r(), size: 0.8 + r() * 2.2, speed: 0.012 + r() * 0.03, sway: r() * 6.28 });
    }
    return list;
  })();

  function sizeBg() {
    bgRatio = Math.min(window.devicePixelRatio || 1, 2);
    bgW = window.innerWidth;
    bgH = window.innerHeight;
    el.bg.width = Math.round(bgW * bgRatio);
    el.bg.height = Math.round(bgH * bgRatio);
  }

  function drawBg(t) {
    const ctx = bgCtx;
    const sec = t / 1000;
    ctx.setTransform(bgRatio, 0, 0, bgRatio, 0, 0);
    ctx.clearRect(0, 0, bgW, bgH);
    ctx.fillStyle = '#fff';
    for (const f of bgFlakes) {
      const y = (((f.y + sec * f.speed) % 1.06) - 0.03) * bgH;
      const x = (f.x + Math.sin(sec * 0.5 + f.sway) * 0.01) * bgW;
      ctx.globalAlpha = 0.14 + f.size * 0.1;
      ctx.beginPath();
      ctx.arc(x, y, f.size, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.screen === 'home') {
      const swags = Math.max(2, Math.round(bgW / 230));
      const step = bgW / swags;
      for (let i = 0; i < swags; i++) {
        D.stringLights(ctx, i * step, 4, (i + 1) * step, 4, 17, 4, 7, t + i * 700, {
          wire: 'rgba(247, 239, 225, .38)',
          cap: '#0a211a',
          shift: i * 4,
        });
      }
    }
  }

  /* ---------- 화면 전환 ---------- */

  function show(name) {
    state.screen = name;
    for (const key of ['home', 'booth', 'result']) el[key].hidden = key !== name;
    if (name === 'booth') fitFinder();
    if (reduceMotion) renderFrame(0);
  }

  /* ---------- 촬영 설정 (컷 수, 필터, 장식, 타이머) ---------- */

  const OPTIONS = {
    layout: { label: '컷', list: () => Object.keys(D.LAYOUTS).map((k) => [k, D.LAYOUTS[k].label]) },
    filter: { label: '필터', list: () => Object.keys(D.FILTERS).map((k) => [k, D.FILTERS[k].label]) },
    deco: { label: '장식', list: () => Object.keys(D.DECOS).map((k) => [k, D.DECOS[k]]) },
    timer: { label: '타이머', list: () => TIMERS.map((s) => [s, `${s}초`]) },
  };

  function renderTray() {
    el.tabs.textContent = '';
    for (const key of Object.keys(OPTIONS)) {
      const current = OPTIONS[key].list().find(([value]) => value === state[key]);
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'tab';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(state.tab === key));
      const name = document.createElement('small');
      name.textContent = OPTIONS[key].label;
      const value = document.createElement('b');
      value.textContent = current ? current[1] : '';
      tab.append(name, value);
      tab.addEventListener('click', () => {
        state.tab = key;
        renderTray();
      });
      el.tabs.append(tab);
    }
    el.chips.textContent = '';
    for (const [value, label] of OPTIONS[state.tab].list()) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.textContent = label;
      chip.setAttribute('aria-pressed', String(state[state.tab] === value));
      chip.addEventListener('click', () => setOption(state.tab, value));
      el.chips.append(chip);
    }
  }

  function setOption(key, value) {
    if (state.busy) return;
    state[key] = value;
    savePrefs();
    renderTray();
    if (key === 'layout') {
      releaseShots();
      renderDots();
      fitFinder();
    }
    if (key === 'filter') el.video.style.filter = D.filterCss(value);
    if (reduceMotion) renderFrame(0);
  }

  function renderDots() {
    const total = D.LAYOUTS[state.layout].count;
    el.dots.textContent = '';
    for (let i = 0; i < total; i++) {
      const li = document.createElement('li');
      if (i < state.shots.length) li.className = 'done';
      else if (state.busy && i === state.shots.length) li.className = 'now';
      el.dots.append(li);
    }
    el.dots.setAttribute('aria-label', `${total}장 중 ${state.shots.length}장 찍음`);
  }

  // 사진 칸 비율에 맞춰 화면에 들어가는 가장 큰 크기로 뷰파인더를 잡는다
  function fitFinder() {
    if (state.screen !== 'booth') return;
    const L = D.LAYOUTS[state.layout];
    const ratio = L.cellW / L.cellH;
    const box = el.stage.getBoundingClientRect();
    const maxW = box.width - 24;
    const maxH = box.height - 14;
    if (maxW <= 0 || maxH <= 0) return;
    let w = maxW;
    let h = w / ratio;
    if (h > maxH) {
      h = maxH;
      w = h * ratio;
    }
    el.finder.style.width = `${Math.round(w)}px`;
    el.finder.style.height = `${Math.round(h)}px`;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    el.deco.width = Math.round(w * dpr);
    el.deco.height = Math.round(h * dpr);
  }

  const decoCtx = el.deco.getContext('2d');
  function drawLiveDeco(t) {
    decoCtx.clearRect(0, 0, el.deco.width, el.deco.height);
    if (!state.ready || el.still.classList.contains('on')) return;
    D.drawDeco(decoCtx, el.deco.width, el.deco.height, state.deco, t);
  }

  function renderFrame(t) {
    drawBg(t);
    if (state.screen === 'booth') drawLiveDeco(t);
  }

  /* ---------- 카메라 ---------- */

  const CAMERA_HELP = {
    NotAllowedError: ['카메라 권한이 꺼져 있어요', '페이지를 새로 고친 뒤 카메라를 ‘허용’해 주세요. 앨범 사진으로도 만들 수 있어요.'],
    NotFoundError: ['카메라를 찾지 못했어요', '앨범 사진으로도 똑같이 만들 수 있어요.'],
    NotReadableError: ['카메라를 쓸 수 없어요', '다른 앱이 카메라를 쓰고 있다면 닫고 다시 시도해 주세요.'],
    unsupported: ['이 브라우저에서는 카메라를 켤 수 없어요', `${isIOS ? 'Safari' : 'Chrome'}로 열어 주세요. 앨범 사진으로도 만들 수 있어요.`],
  };

  function setReady(ready) {
    state.ready = ready;
    el.shutter.disabled = !ready;
  }

  function showCameraError(kind) {
    const [title, text] = CAMERA_HELP[kind] || ['카메라를 켜지 못했어요', '다시 시도하거나 앨범 사진으로 만들어 주세요.'];
    el.camTitle.textContent = title;
    el.camText.textContent = text;
    el.camError.hidden = false;
    setReady(false);
  }

  function stopCamera() {
    if (state.stream) {
      for (const track of state.stream.getTracks()) track.stop();
      state.stream = null;
    }
    el.video.srcObject = null;
    setReady(false);
  }

  async function startCamera() {
    stopCamera();
    el.camError.hidden = true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showCameraError('unsupported');
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: state.facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
    } catch (err) {
      if (state.screen === 'booth') showCameraError(err && err.name);
      return;
    }
    // 권한 창이 떠 있는 동안 화면을 벗어났으면 바로 끈다
    if (state.screen !== 'booth') {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    state.stream = stream;
    const track = stream.getVideoTracks()[0];
    const settings = track && track.getSettings ? track.getSettings() : {};
    // 셀카 쪽(그리고 방향을 모르는 PC 웹캠)은 거울처럼 좌우를 뒤집어 보여 준다
    state.mirror = (settings.facingMode || state.facing) !== 'environment';
    el.video.classList.toggle('mirror', state.mirror);
    el.video.srcObject = stream;
    try {
      await el.video.play();
    } catch (e) {
      /* 자동 재생이 막혀도 loadeddata에서 다시 확인한다 */
    }
    if (el.video.videoWidth) setReady(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      el.flipBtn.hidden = devices.filter((d) => d.kind === 'videoinput').length < 2;
    } catch (e) {
      el.flipBtn.hidden = false;
    }
  }

  function enterBooth() {
    cancelSequence();
    releaseShots();
    show('booth');
    renderDots();
    startCamera();
  }

  /* ---------- 촬영 ---------- */

  // 화면(영상이나 사진)을 사진 칸 크기로 잘라 담고, 필터와 장식을 입힌다
  function grab(source, sw, sh, mirror) {
    const L = D.LAYOUTS[state.layout];
    const c = document.createElement('canvas');
    c.width = L.cellW;
    c.height = L.cellH;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const s = Math.max(c.width / sw, c.height / sh);
    const dw = sw * s;
    const dh = sh * s;
    ctx.save();
    if (mirror) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    ctx.restore();
    D.applyFilter(ctx, c.width, c.height, state.filter);
    D.drawDeco(ctx, c.width, c.height, state.deco, clock());
    return c;
  }

  // 아이폰은 캔버스 메모리 한도가 낮아서, 다 쓴 사진은 바로 비워 준다
  function releaseShots() {
    for (const c of state.shots) {
      c.width = 0;
      c.height = 0;
    }
    state.shots = [];
  }

  function showCount(n) {
    el.count.textContent = '';
    if (n == null) return;
    const span = document.createElement('span');
    span.textContent = String(n);
    el.count.append(span);
  }

  function flash() {
    el.flash.classList.remove('on');
    void el.flash.offsetWidth; // 애니메이션을 처음부터 다시
    el.flash.classList.add('on');
  }

  function showStill(shot) {
    el.still.width = shot.width;
    el.still.height = shot.height;
    el.still.getContext('2d').drawImage(shot, 0, 0);
    el.still.classList.add('on');
  }

  function hideStill() {
    el.still.classList.remove('on');
  }

  function endSequence() {
    state.busy = false;
    el.booth.classList.remove('shooting');
    el.shutter.setAttribute('aria-label', '촬영 시작');
    showCount(null);
    hideStill();
    renderDots();
  }

  function cancelSequence() {
    if (!state.busy) return;
    state.run++;
    releaseShots();
    endSequence();
  }

  async function runSequence() {
    if (state.busy || !state.ready) return;
    const run = ++state.run;
    const total = D.LAYOUTS[state.layout].count;
    releaseShots();
    state.busy = true;
    el.booth.classList.add('shooting');
    el.shutter.setAttribute('aria-label', '촬영 취소');
    renderDots();
    for (let i = 0; i < total; i++) {
      for (let n = state.timer; n >= 1; n--) {
        showCount(n);
        chime(n === 1);
        await sleep(1000);
        if (run !== state.run) return;
      }
      showCount(null);
      if (!el.video.videoWidth) {
        cancelSequence();
        toast('카메라 화면이 끊겼어요. 다시 시도해 주세요.');
        return;
      }
      const shot = grab(el.video, el.video.videoWidth, el.video.videoHeight, state.mirror);
      state.shots.push(shot);
      flash();
      shutterSound();
      showStill(shot);
      renderDots();
      await sleep(i === total - 1 ? 700 : 1000);
      if (run !== state.run) return;
      hideStill();
    }
    endSequence();
    showResult();
  }

  /* ---------- 앨범 사진으로 만들기 ---------- */

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('image'));
      };
      img.src = url;
    });
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    cancelSequence();
    const need = D.LAYOUTS[state.layout].count;
    toast('사진을 불러오는 중이에요…');
    const loaded = [];
    try {
      for (const file of files.slice(0, need)) loaded.push(await loadImage(file));
      releaseShots();
      // 고른 사진이 칸 수보다 적으면 처음부터 다시 돌려 채운다
      state.shots = Array.from({ length: need }, (_, i) => {
        const { img } = loaded[i % loaded.length];
        return grab(img, img.naturalWidth, img.naturalHeight, false);
      });
      showResult();
    } catch (e) {
      toast('사진을 불러오지 못했어요. 다른 사진으로 다시 해 주세요.');
    } finally {
      for (const { url } of loaded) URL.revokeObjectURL(url);
    }
  }

  /* ---------- 완성 화면 ---------- */

  function renderThemes() {
    el.themes.textContent = '';
    for (const key of Object.keys(D.THEMES)) {
      const theme = D.THEMES[key];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = theme.swatch;
      b.title = theme.label;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(state.theme === key));
      b.setAttribute('aria-label', `${theme.label} 프레임`);
      b.addEventListener('click', () => {
        state.theme = key;
        savePrefs();
        renderThemes();
        renderResult();
      });
      el.themes.append(b);
    }
  }

  const composite = document.createElement('canvas');
  let renderToken = 0;

  async function renderResult() {
    const token = ++renderToken;
    el.saveBtn.disabled = true;
    await ensureFonts(state.caption);
    if (token !== renderToken || state.screen !== 'result') return;
    D.renderComposite({
      layout: state.layout,
      theme: state.theme,
      shots: state.shots,
      caption: state.caption,
      date: today(),
      canvas: composite,
    });
    // 화면의 사진은 data URL로 둔다. 길게 눌러 저장하는 방법이 어느 브라우저에서나 통한다.
    el.resultImg.src = composite.toDataURL('image/jpeg', 0.92);
    const blob = await new Promise((resolve) => composite.toBlob(resolve, 'image/jpeg', 0.92));
    if (token !== renderToken) return;
    state.blob = blob;
    el.saveBtn.disabled = !blob;
    el.shareBtn.hidden = isIOS || !canShareFile();
  }

  function showResult() {
    stopCamera();
    clearTimeout(toastTimer);
    el.toast.classList.remove('on');
    el.resultBody.classList.toggle('tall', state.layout === 'strip');
    el.caption.value = state.caption;
    el.saveHint.textContent = isIOS
      ? '공유 창에서 ‘이미지 저장’을 누르면 사진 앱에 들어가요. 사진을 길게 눌러도 저장할 수 있어요.'
      : '저장이 안 되면 사진을 길게 눌러 저장해 주세요.';
    renderThemes();
    show('result');
    el.result.scrollTop = 0;
    renderResult();
  }

  function fileName() {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
    return `christmas-photobooth-${stamp}.jpg`;
  }

  function resultFile() {
    return new File([state.blob], fileName(), { type: 'image/jpeg' });
  }

  function canShareFile() {
    try {
      return !!(state.blob && navigator.canShare && navigator.canShare({ files: [resultFile()] }));
    } catch (e) {
      return false;
    }
  }

  // 공유 창을 띄운다. 사용자가 그냥 닫은 것도 실패로 치지 않는다.
  async function shareResult() {
    try {
      await navigator.share({ files: [resultFile()] });
      return true;
    } catch (e) {
      return !!e && e.name === 'AbortError';
    }
  }

  function downloadResult() {
    const url = URL.createObjectURL(state.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName();
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function onSave() {
    if (!state.blob) return;
    if (isIOS) {
      // 아이폰에서는 내려받기가 '파일' 앱으로 가 버려서, 공유 창의 '이미지 저장'으로 사진 앱에 넣는다
      if (canShareFile() && (await shareResult())) return;
      toast('사진을 길게 눌러 ‘사진 앱에 저장’을 골라 주세요.', 4000);
      return;
    }
    downloadResult();
    toast(inApp ? '저장이 안 보이면 사진을 길게 눌러 저장해 주세요.' : '사진을 저장했어요.');
  }

  async function onShare() {
    if (!state.blob) return;
    if (!(await shareResult())) toast('공유하지 못했어요. 저장한 뒤에 보내 주세요.');
  }

  /* ---------- 처음 화면의 견본 사진 ---------- */

  async function drawSamples() {
    await ensureFonts('');
    const scale = 0.25;
    const L = D.LAYOUTS.strip;
    const shots = [0, 1, 2, 3].map((i) => {
      const c = document.createElement('canvas');
      c.width = L.cellW * scale;
      c.height = L.cellH * scale;
      const ctx = c.getContext('2d');
      D.drawDemoShot(ctx, c.width, c.height, i);
      D.drawDeco(ctx, c.width, c.height, i % 2 ? 'snow' : 'lights', 5200 + i * 700);
      return c;
    });
    const common = { layout: 'strip', caption: 'Merry Christmas', date: today(), scale };
    D.renderComposite({ ...common, theme: 'cranberry', shots, canvas: el.sampleA });
    D.renderComposite({ ...common, theme: 'snow', shots: [shots[1], shots[2], shots[3], shots[0]], canvas: el.sampleB });
  }

  /* ---------- 이벤트 연결 ---------- */

  el.startBtn.addEventListener('click', () => {
    audio(); // 아이폰은 사용자가 누른 순간에만 소리를 켤 수 있다
    enterBooth();
  });

  el.closeBtn.addEventListener('click', () => {
    cancelSequence();
    stopCamera();
    show('home');
  });

  el.soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    savePrefs();
    renderSound();
    if (state.sound) chime(false);
  });

  el.shutter.addEventListener('click', () => {
    if (state.busy) cancelSequence();
    else runSequence();
  });

  el.flipBtn.addEventListener('click', () => {
    if (state.busy) return;
    state.facing = state.facing === 'user' ? 'environment' : 'user';
    startCamera();
  });

  el.camRetry.addEventListener('click', startCamera);
  for (const button of [el.albumBtn, el.camAlbum]) {
    button.addEventListener('click', () => {
      if (!state.busy) el.file.click();
    });
  }
  el.file.addEventListener('change', () => {
    const files = el.file.files;
    importFiles(files).then(() => {
      el.file.value = '';
    });
  });

  el.video.addEventListener('loadeddata', () => {
    if (state.stream && el.camError.hidden) setReady(true);
  });

  el.retakeBtn.addEventListener('click', enterBooth);
  el.saveBtn.addEventListener('click', onSave);
  el.shareBtn.addEventListener('click', onShare);

  let captionTimer = 0;
  el.caption.addEventListener('input', () => {
    state.caption = el.caption.value;
    clearTimeout(captionTimer);
    captionTimer = setTimeout(renderResult, 250);
  });
  el.caption.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') el.caption.blur();
  });

  window.addEventListener('resize', () => {
    sizeBg();
    fitFinder();
    if (reduceMotion) renderFrame(0);
  });

  // 다른 앱에 다녀오면 아이폰이 카메라를 멈춰 두기 때문에, 돌아왔을 때 다시 살린다
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelSequence();
      return;
    }
    if (state.screen !== 'booth' || !el.camError.hidden) return;
    const track = state.stream && state.stream.getVideoTracks()[0];
    if (track && track.readyState === 'live') el.video.play().catch(() => {});
    else startCamera();
  });

  window.addEventListener('pagehide', stopCamera);

  /* ---------- 시작 ---------- */

  loadPrefs();
  el.year.textContent = String(new Date().getFullYear());
  el.inappTip.hidden = !inApp;
  el.video.style.filter = D.filterCss(state.filter);
  renderTray();
  renderDots();
  renderSound();
  sizeBg();
  drawSamples();

  if (reduceMotion) {
    renderFrame(0);
  } else {
    const loop = (t) => {
      renderFrame(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
})();
