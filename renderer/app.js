(() => {
'use strict';

const api = window.electronAPI;
const audio = window.hamsterAudio;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now();

const el = {
  hamster: $('hamster'), body: $('body'), sprite: $('sprite'), animSprite: $('anim-sprite'),
  shadow: $('shadow'), mouth: $('mouth'), seed: $('seed'),
  bubble: $('bubble'), timerTag: $('timer-tag'), bed: $('bed'), bedFront: $('bed-front'),
  fx: $('fx'), suck: $('suck'), house: $('house'), cabinet: $('cabinet'), bowl: $('bowl'), ball: $('ball'),
  menuBtn: $('menu-btn'), panel: $('panel'), drawer: $('drawer'), alertBox: $('alert')
};

const ANIMS = {
  walk:       { src: 'sprites/meimei_walk.png',  frames: 1, w: 126, h: 100, fps: 1, loop: true },
  eat:        { src: 'sprites/meimei_eat.png',   frames: 1, w: 92,  h: 130, fps: 1, loop: true },
  nest_sleep: { src: 'sprites/meimei_sleep.png', frames: 1, w: 136, h: 106, fps: 1, loop: true }
};
let curAnimName = null, animStartedAt = 0;

const SPR_W = 78, SPR_H = 132;
let W = window.innerWidth, H = window.innerHeight;
window.addEventListener('resize', () => { W = window.innerWidth; H = window.innerHeight; });

const minY = () => SPR_H * 1.1 + 18;
const maxY = () => H - 14;
const scaleAt = (y) => 0.78 + 0.24 * clamp(y / H, 0, 1);
const home = () => ({ x: W - 285, y: maxY() });

// ---------------------------------------------------------------- state
const S = {
  x: home().x, y: home().y, vx: 0, lean: 0, phase: 0, walking: false,
  sleeping: false, sleepAuto: false, dragging: false, busy: false,
  eatUntil: 0, petUntil: 0, sniffUntil: 0, sleepDigUntil: 0, lastPetAt: 0, lastCrunchAt: 0, lastZzzAt: 0,
  mouth: 0, puff: 0, lift: 0, lean2: 0, goggles: false, gulpUntil: 0, inhale: 0
};
const mv = { active: false, tx: 0, ty: 0, speed: 0, then: null };
const opts = { roam: true, closeTab: true };
let nextWanderAt = now() + 6000;
let followCooldownUntil = now() + 8000;
let cursor = { x: -1, y: -1, t: 0 };

function goTo(x, y, speed, then) {
  mv.active = true;
  mv.tx = clamp(x, 70, W - 70);
  mv.ty = clamp(y, minY(), maxY());
  mv.speed = speed;
  mv.then = then || null;
}
function stopMove() { mv.active = false; mv.then = null; }
function goHome(speed = 120, then) { const h = home(); goTo(h.x, h.y, speed, then); }

// ---------------------------------------------------------------- helpers: speech, fx
let bubbleTimer = null;
function say(text, ms = 2600) {
  el.bubble.textContent = text;
  el.bubble.classList.add('show');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => el.bubble.classList.remove('show'), ms);
}
function fxAt(cls, text, x, y, extra = {}) {
  const n = document.createElement('div');
  n.className = cls;
  if (text) n.textContent = text;
  n.style.left = x + 'px'; n.style.top = y + 'px';
  Object.entries(extra).forEach(([k, v]) => n.style.setProperty(k, v));
  el.fx.appendChild(n);
  setTimeout(() => n.remove(), 2600);
}
const headPoint = () => ({ x: S.x, y: S.y - SPR_H * scaleAt(S.y) * 0.85 });
const mouthPoint = () => {
  const r = el.sprite.getBoundingClientRect();
  return { x: r.left + r.width * 0.49, y: r.top + r.height * 0.355 };
};
function heart() { const p = headPoint(); fxAt('heart', '❤', p.x + rand(-35, 35), p.y + rand(-10, 15)); }
function crumbs(n = 2) {
  const m = mouthPoint();
  for (let i = 0; i < n; i++) fxAt('crumb', '', m.x + rand(-10, 10), m.y + rand(5, 15), { '--dx': rand(-26, 26) + 'px' });
}
function zzz() { const p = headPoint(); fxAt('zzz', ['Z', 'z', 'Zz'][Math.floor(rand(0, 3))], p.x + rand(18, 46), p.y + rand(-4, 14)); }

// ---------------------------------------------------------------- leaf bed
const LEAF_COLORS = ['#5fae4a', '#86c24a', '#e0a62b', '#d9772b', '#4c9a3f', '#c9902a', '#a8c64a'];
const LEAF_SVG = '<svg viewBox="0 0 44 26" width="44" height="26"><path d="M2 13 C12 -1 32 -1 42 13 C32 27 12 27 2 13Z" fill="currentColor"/><path d="M5 13 H39" stroke="rgba(0,0,0,.28)" stroke-width="1.4"/></svg>';
let bedTimer = null;
function buildBed() {
  clearTimeout(bedTimer);
  el.bed.className = ''; el.bedFront.className = '';
  el.bed.innerHTML = '<div class="straw"></div>';
  el.bedFront.innerHTML = '';
  const N = 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const front = Math.sin(a) > 0.35;
    const leaf = document.createElement('div');
    leaf.className = 'leaf';
    leaf.innerHTML = LEAF_SVG;
    leaf.style.left = (95 + Math.cos(a) * 70) + 'px';
    leaf.style.top = (26 + Math.sin(a) * 16) + 'px';
    leaf.style.setProperty('--rot', (Math.cos(a) * 25 + rand(-30, 30)) + 'deg');
    leaf.style.setProperty('--c', LEAF_COLORS[i % LEAF_COLORS.length]);
    leaf.style.setProperty('--d', (i * 40) + 'ms');
    (front ? el.bedFront : el.bed).appendChild(leaf);
  }
  void el.bed.offsetWidth;
  el.bed.classList.add('show'); el.bedFront.classList.add('show');
}
function removeBed() {
  el.bed.classList.remove('show'); el.bedFront.classList.remove('show');
  el.bed.classList.add('out'); el.bedFront.classList.add('out');
  bedTimer = setTimeout(() => { el.bed.innerHTML = ''; el.bedFront.innerHTML = ''; el.bed.className = ''; el.bedFront.className = ''; }, 1200);
}

// ---------------------------------------------------------------- behaviours
function setFace(cls) {
  document.body.classList.toggle('happy', cls === 'happy');
  document.body.classList.toggle('sleepy', cls === 'sleepy');
}

function sleep(auto) {
  if (S.sleeping || S.dragging || S.busy) return;
  stopMove();
  S.sleeping = true; S.sleepAuto = !!auto;
  say(auto ? '💤 Mışıl mışıl uyuyorum… mır mır' : '💤 İyi geceler…', 3200);
  audio.playSleepSnore();
}
function wake(msg) {
  if (!S.sleeping) return;
  S.sleeping = false;
  audio.playPetChirp();
  if (msg !== false) say(msg || '✨ Günaydın!');
  nextWanderAt = now() + rand(3000, 7000);
}

function pet(strong) {
  if (S.sleeping || S.dragging) return;
  const t = now();
  if (!S.busy && mv.active) stopMove();
  nextWanderAt = Math.max(nextWanderAt, t + 3500);
  if (t - S.lastPetAt < 650) return;
  S.lastPetAt = t;
  S.petUntil = t + (strong ? 1700 : 1100);
  audio.playPetChirp();
  heart();
  if (strong) setTimeout(heart, 220);
}

function eatBite() {
  if (S.dragging) return;
  const t = now();
  if (S.sleeping) wake(false);
  S.eatUntil = t + 650;
  if (t - S.lastCrunchAt > 130) {
    S.lastCrunchAt = t;
    audio.playCrunch();
    crumbs(1);
  }
}

function feedFromBowl() {
  if (S.busy || S.dragging) return;
  if (S.sleeping) wake(false);
  S.busy = true;
  stopMove();
  say('🐟 Balık zamanı!', 1800);
  goTo(W - 240, maxY(), 170, () => {
    let n = 0;
    const bite = () => {
      eatBite();
      if (++n < 6) setTimeout(bite, 520);
      else setTimeout(() => { say('Çok lezzetliydi! 🐟', 2200); S.busy = false; nextWanderAt = now() + 3000; }, 700);
    };
    bite();
  });
}

function startFollow() {
  S.busy = true;
  followCooldownUntil = now() + 30000;
  const side = cursor.x > S.x ? -1 : 1;
  const ty = S.y; // stay on current row
  audio.playPetChirp();
  goTo(cursor.x + side * 95, ty, 250, () => {
    S.sniffUntil = now() + 1900;
    say('👀 Merhaba! Seni gördüm!', 1800);
    setTimeout(() => goHome(135, () => { S.busy = false; nextWanderAt = now() + rand(5000, 9000); }), 2000);
  });
}

function wander() {
  nextWanderAt = now() + rand(5000, 12000);
  if (Math.random() < 0.25 && !S.busy) { playWithBall(1); return; }
  if (Math.random() < 0.2) { goHome(80); return; }
  const rowY = clamp(S.y || maxY(), minY(), maxY());
  goTo(rand(80, W - 320), rowY, rand(55, 95));
}

// ---------------------------------------------------------------- red ball toy
const ball = { x: W - 380, y: maxY(), vx: 0, vy: 0, rot: 0, dragging: false };
function playWithBall(bounces = 2) {
  if (S.busy || S.dragging) return;
  if (S.sleeping) wake(false);
  S.busy = true;
  stopMove();
  say('🔴 Top oynayalım!', 1800);
  const chase = (left) => {
    const dir = ball.x > S.x ? 1 : -1;
    goTo(ball.x - dir * 42, clamp(S.y || maxY(), minY(), maxY()), 220, () => {
      if (S.dragging) { S.busy = false; return; }
      const kickDir = ball.x > W * 0.5 ? -1 : 1;
      ball.vx = kickDir * rand(240, 380);
      ball.vy = -rand(160, 250);
      audio.playPetChirp();
      heart();
      if (left > 1) setTimeout(() => chase(left - 1), 950);
      else setTimeout(() => { S.busy = false; nextWanderAt = now() + 3500; }, 900);
    });
  };
  chase(bounces);
}

// ---- distraction guard: run to the browser, suck it in, swallow
let guardBusy = false, guardTimer = null;
function onDistraction(d) {
  if (guardBusy) return;
  guardBusy = true;
  S.busy = true;
  clearTimeout(guardTimer);
  guardTimer = setTimeout(() => { guardBusy = false; S.busy = false; S.inhale = 0; }, 7000);
  if (S.sleeping) wake(false);
  stopMove();
  closePanels();
  const siteName = { instagram: 'Instagram', shorts: 'YouTube Shorts', tiktok: 'TikTok', reels: 'Reels' }[d.site] || d.site;
  say(`🚨 Yakaladım! ${siteName}!`, 2400);
  audio.playPetChirp();

  const r = d.rect;
  let tx, ty;
  if (r.x > 230) { tx = r.x - 80; ty = r.y + r.h * 0.7; }
  else if (W - (r.x + r.w) > 230) { tx = r.x + r.w + 80; ty = r.y + r.h * 0.7; }
  else { tx = r.x + r.w * 0.5; ty = r.y + r.h - 20; }

  goTo(tx, ty, 560, () => suckIn(d));
}

function suckIn(d) {
  const r = d.rect;
  const item = document.createElement('div');
  item.className = 'suck-item' + (d.thumb ? '' : ' glass');
  if (d.thumb) item.style.backgroundImage = `url("${d.thumb}")`;
  else item.textContent = d.title || d.site;
  item.style.left = r.x + 'px'; item.style.top = r.y + 'px';
  item.style.width = r.w + 'px'; item.style.height = r.h + 'px';
  el.suck.appendChild(item);

  const m = mouthPoint();
  const dx = m.x - (r.x + r.w / 2), dy = m.y - (r.y + r.h / 2);
  S.inhale = 1;
  audio.playSuck();
  api.monitorCmd(`MIN|${d.hwnd}|${opts.closeTab ? 1 : 0}`);   // real window disappears, the picture takes its place

  const anim = item.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '10px', offset: 0 },
    { transform: `translate(${dx * 0.35}px,${dy * 0.35}px) scale(.62) rotate(-25deg)`, opacity: 1, offset: 0.4 },
    { transform: `translate(${dx}px,${dy}px) scale(.02) rotate(520deg)`, opacity: .15, borderRadius: '50%', offset: 1 }
  ], { duration: 1250, easing: 'cubic-bezier(.55,.05,.85,.45)', fill: 'forwards' });

  anim.onfinish = () => {
    item.remove();
    S.inhale = 0;
    S.gulpUntil = now() + 1500;
    audio.playGulp();
    setTimeout(() => audio.playCrunch(), 250);
    setTimeout(() => audio.playCrunch(), 500);
    crumbs(6);
    say('😋 Hamm! Yuttum gitti! Hadi işine dön!', 3000);
    setTimeout(() => {
      clearTimeout(guardTimer);
      guardBusy = false;
      S.busy = false;
      goHome(130, () => { nextWanderAt = now() + rand(4000, 8000); });
    }, 1500);
  };
}

// ---------------------------------------------------------------- unused-app alerts
const alertQueue = [];
let alertActive = false;
function onIdleApp(d) { alertQueue.push(d); showNextAlert(); }
function showNextAlert() {
  if (alertActive || !alertQueue.length) return;
  const d = alertQueue.shift();
  alertActive = true;
  el.panel.hidden = true;
  el.alertBox.innerHTML = `
    <div class="card-title">🐹 Bu uygulamayı kapatalım mı?</div>
    <div class="alert-body"><b></b> yaklaşık ${d.mins} dakikadır kullanılmıyor.<br>Belleği rahatlatmak için kapatayım mı?</div>
    <div class="alert-btns"><button class="btn" id="al-no">Hayır, kalsın</button><button class="btn yes" id="al-yes">Evet, kapat</button></div>`;
  el.alertBox.querySelector('b').textContent = d.title ? `${d.name} (${d.title.slice(0, 40)})` : d.name;
  el.alertBox.hidden = false;
  audio.playChime();
  say('🤔 Şuna bakar mısın?', 2500);
  const done = (kill) => {
    el.alertBox.hidden = true; alertActive = false;
    if (kill) { api.killApp(d.pid); say(`🧹 ${d.name} kapatıldı!`, 2400); }
    else say('Tamam, kalsın 🐹', 1800);
    setTimeout(showNextAlert, 600);
  };
  $('al-yes').onclick = () => done(true);
  $('al-no').onclick = () => done(false);
}

// ---------------------------------------------------------------- pointer interaction
let drag = null;
el.hamster.addEventListener('pointerenter', () => { if (!drag) pet(false); });
el.hamster.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || S.busy) return;
  e.preventDefault();
  el.hamster.setPointerCapture(e.pointerId);
  drag = { sx: e.clientX, sy: e.clientY, ox: S.x - e.clientX, oy: S.y - e.clientY, moved: false, lx: e.clientX };
  api.setForceInteractive(true);
});
el.hamster.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) {
    drag.moved = true;
    S.dragging = true;
    stopMove();
    if (S.sleeping) wake(false);
    el.hamster.classList.add('dragging');
    say('Heey! Nereye gidiyoruz? 😲', 1800);
  }
  if (drag.moved) {
    S.x = clamp(e.clientX + drag.ox, 45, W - 45);
    S.y = clamp(e.clientY + drag.oy, minY(), H - 4);
    S.vx = (e.clientX - drag.lx) * 30;
    drag.lx = e.clientX;
  }
});
function endDrag(e) {
  if (!drag) return;
  const wasMoved = drag.moved;
  drag = null;
  api.setForceInteractive(false);
  el.hamster.classList.remove('dragging');
  if (wasMoved) {
    S.dragging = false; S.vx = 0;
    nextWanderAt = now() + 6000;
    say('Burası güzelmiş 😊', 1800);
  } else if (S.sleeping) wake();
  else pet(true);
}
el.hamster.addEventListener('pointerup', endDrag);
el.hamster.addEventListener('pointercancel', endDrag);

el.bowl.addEventListener('click', feedFromBowl);
el.house.addEventListener('click', feedFromBowl);
el.cabinet.addEventListener('click', () => { el.drawer.hidden = !el.drawer.hidden; renderDrawer(); });

// Ball drag / click-to-play
let ballDrag = null;
el.ball.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  el.ball.setPointerCapture(e.pointerId);
  ballDrag = { sx: e.clientX, sy: e.clientY, ox: ball.x - e.clientX, oy: ball.y - e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
  ball.dragging = true; ball.vx = 0; ball.vy = 0;
  api.setForceInteractive(true);
});
el.ball.addEventListener('pointermove', (e) => {
  if (!ballDrag) return;
  if (!ballDrag.moved && Math.hypot(e.clientX - ballDrag.sx, e.clientY - ballDrag.sy) > 4) ballDrag.moved = true;
  if (ballDrag.moved) {
    ball.x = clamp(e.clientX + ballDrag.ox, 20, W - 20);
    ball.y = clamp(e.clientY + ballDrag.oy, 40, maxY());
    ball.vx = (e.clientX - ballDrag.lx) * 28;
    ball.vy = (e.clientY - ballDrag.ly) * 28;
    ballDrag.lx = e.clientX; ballDrag.ly = e.clientY;
  }
});
function endBallDrag() {
  if (!ballDrag) return;
  const moved = ballDrag.moved;
  ballDrag = null; ball.dragging = false;
  api.setForceInteractive(false);
  if (!moved) playWithBall(2);
}
el.ball.addEventListener('pointerup', endBallDrag);
el.ball.addEventListener('pointercancel', endBallDrag);

// ---------------------------------------------------------------- events from main
api.onCursor((c) => { cursor = { x: c.x, y: c.y, t: now() }; });
api.onMouseIdle((idle) => {
  if (idle) sleep(true);
  else if (S.sleeping && S.sleepAuto) wake();
});
api.onTyping(() => {
  if (S.busy && !S.sleeping) return;
  if (S.sleeping) wake(false);
  eatBite();
});
api.onDistraction(onDistraction);
api.onIdleApp(onIdleApp);
api.onGoHome(() => { if (!S.busy) { if (S.sleeping) wake(false); goHome(150); } });

// ---------------------------------------------------------------- window-level drag & drop (files)
const MAX_FILES = 5;
const stash = [];
const dropOn = (v) => el.hamster.classList.toggle('dropping', v);
['dragenter', 'dragover'].forEach((n) => window.addEventListener(n, (e) => {
  e.preventDefault();
  if (e.dataTransfer && e.dataTransfer.types && [...e.dataTransfer.types].includes('Files')) {
    if (!el.hamster.classList.contains('dropping')) say('📂 Bırak, saklarım!', 2000);
    dropOn(true);
  }
}));
window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) dropOn(false); });
window.addEventListener('drop', (e) => {
  e.preventDefault(); dropOn(false);
  const files = [...(e.dataTransfer ? e.dataTransfer.files : [])];
  let added = 0, full = false;
  for (const f of files) {
    if (stash.length >= MAX_FILES) { full = true; break; }
    const p = api.getPathForFile(f);
    if (!p) continue;
    stash.push({ name: f.name, path: p, size: f.size });
    added++;
  }
  if (added) { audio.playGulp(); S.gulpUntil = now() + 800; el.drawer.hidden = false; say(`📁 Çekmeceye koydum! (${stash.length}/${MAX_FILES})`, 2600); }
  if (full) say(`⚠️ Çekmece dolu! En fazla ${MAX_FILES} dosya saklayabilirim.`, 3200);
  renderDrawer();
});

function renderDrawer() {
  $('drawer-count').textContent = `${stash.length}/${MAX_FILES}`;
  $('drawer-empty').hidden = stash.length > 0;
  const list = $('drawer-list');
  list.innerHTML = '';
  stash.forEach((f, i) => {
    const row = document.createElement('div');
    row.className = 'file';
    row.draggable = true;
    row.title = 'Dışarı sürükleyip bırakarak al: ' + f.path;
    row.innerHTML = '<span>📄</span><span class="name"></span><button class="mini" data-a="show">Göster</button><button class="mini" data-a="del">✕</button>';
    row.querySelector('.name').textContent = f.name;
    row.addEventListener('dragstart', (e) => { e.preventDefault(); api.startDrag(f.path); });
    row.querySelector('[data-a="show"]').onclick = () => api.showFile(f.path);
    row.querySelector('[data-a="del"]').onclick = () => { stash.splice(i, 1); renderDrawer(); say('Çekmeceden çıkardım.', 1500); };
    list.appendChild(row);
  });
}
$('drawer-close').onclick = () => { el.drawer.hidden = true; };

// ---------------------------------------------------------------- menu / panel
function closePanels() { el.panel.hidden = true; el.drawer.hidden = true; }
el.menuBtn.onclick = () => { if (!alertActive) el.panel.hidden = !el.panel.hidden; };
$('opt-roam').onchange = (e) => { opts.roam = e.target.checked; say(opts.roam ? 'Gezmeye çıkıyorum! 🐾' : 'Burada duruyorum.', 1800); };
$('opt-sound').onchange = (e) => audio.setMuted(!e.target.checked);
$('opt-close').onchange = (e) => { opts.closeTab = e.target.checked; };
$('b-sleep').onclick = () => { if (S.sleeping) wake(); else { S.busy = false; sleep(false); } };
$('b-home').onclick = () => { if (!S.busy) { if (S.sleeping) wake(false); goHome(160, () => say('Evim güzel evim 🏠', 1800)); } };
$('b-drawer').onclick = () => { el.drawer.hidden = !el.drawer.hidden; renderDrawer(); };
$('b-quit').onclick = () => api.quit();

// ---------------------------------------------------------------- focus timer
const WORK = 25 * 60, BREAK = 5 * 60;
let tLeft = WORK, tBreak = false, tRun = false, tHandle = null;
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function tUpdate() {
  $('t-time').textContent = fmt(tLeft);
  el.timerTag.textContent = `⏱ ${fmt(tLeft)}`;
  const total = tBreak ? BREAK : WORK;
  const p = (total - tLeft) / total;
  S.puff = tBreak ? 1 - p : p;
}
function tStart() {
  if (tRun) return;
  tRun = true;
  $('t-toggle').textContent = 'Duraklat';
  if (!tBreak) { S.goggles = true; document.body.classList.add('focus'); say('👓 Odak zamanı! Yanaklarımı dolduruyorum!', 2800); audio.playChime(); }
  tHandle = setInterval(() => {
    tLeft--; tUpdate();
    if (tLeft <= 0) {
      clearInterval(tHandle); tRun = false; audio.playChime();
      if (!tBreak) { tBreak = true; tLeft = BREAK; $('t-label').textContent = 'Mola'; S.goggles = false; document.body.classList.remove('focus'); say('🎉 Harika! 5 dakika mola!', 3200); }
      else { tBreak = false; tLeft = WORK; $('t-label').textContent = 'Odak'; say('✨ Yeni seansa hazır mısın?', 3000); }
      $('t-toggle').textContent = 'Başlat'; tUpdate();
    }
  }, 1000);
}
function tPause() { tRun = false; clearInterval(tHandle); $('t-toggle').textContent = 'Devam'; }
$('t-toggle').onclick = () => (tRun ? tPause() : tStart());
$('t-reset').onclick = () => {
  clearInterval(tHandle); tRun = false; tBreak = false; tLeft = WORK; S.puff = 0; S.goggles = false;
  document.body.classList.remove('focus'); $('t-label').textContent = 'Odak'; $('t-toggle').textContent = 'Başlat'; tUpdate();
};
tUpdate();

// ---------------------------------------------------------------- main loop
let last = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt, t);
  render(t);
  requestAnimationFrame(frame);
}

function update(dt, t) {
  const eating = t < S.eatUntil;
  const canMove = !S.sleeping && !S.dragging && !eating && t >= S.sniffUntil;
  S.walking = false;
  if (mv.active && canMove) {
    const dx = mv.tx - S.x, dy = mv.ty - S.y, dist = Math.hypot(dx, dy), step = mv.speed * dt;
    if (dist <= step) {
      S.x = mv.tx; S.y = mv.ty; mv.active = false; S.vx = 0;
      nextWanderAt = Math.max(nextWanderAt, t + rand(2500, 6000));
      const cb = mv.then; mv.then = null; if (cb) cb();
    } else {
      S.x += (dx / dist) * step; S.y += (dy / dist) * step;
      S.vx = (dx / dist) * mv.speed;
      S.walking = true;
      S.phase += dt * clamp(mv.speed / 32, 2.4, 9) * Math.PI * 2;
    }
  } else if (!S.dragging) S.vx *= 0.8;

  const targetLean = S.walking ? Math.sign(S.vx) * Math.min(5, mv.speed / 55) : 0;
  S.lean += (targetLean - S.lean) * Math.min(1, dt * 10);

  // behaviours that need a free hamster
  const free = !S.sleeping && !S.dragging && !S.busy && !eating;
  if (free && !mv.active && opts.roam && t >= nextWanderAt) wander();
  if (free && t >= followCooldownUntil && t - cursor.t < 1500 && cursor.x >= 0) {
    const midY = S.y - SPR_H * scaleAt(S.y) * 0.45;
    const overUi = isOverUi(cursor.x, cursor.y);
    if (!overUi && Math.abs(cursor.y - midY) < 55 && Math.abs(cursor.x - S.x) > 230) startFollow();
  }
  if (S.sleeping && t - S.lastZzzAt > 1300) { S.lastZzzAt = t; zzz(); if (Math.random() < 0.3) audio.playSleepSnore(); }
  // Ball physics
  if (!ball.dragging) {
    const floorY = maxY();
    if (ball.y < floorY || Math.abs(ball.vy) > 5 || Math.abs(ball.vx) > 2) {
      ball.vy += 980 * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.rot += ball.vx * dt * 2.4;
      if (ball.y >= floorY) {
        ball.y = floorY;
        ball.vy = Math.abs(ball.vy) > 55 ? -ball.vy * 0.52 : 0;
        ball.vx *= 0.94;
      }
      if (ball.x < 24) { ball.x = 24; ball.vx = Math.abs(ball.vx) * 0.75; }
      if (ball.x > W - 24) { ball.x = W - 24; ball.vx = -Math.abs(ball.vx) * 0.75; }
      if (Math.abs(ball.vx) < 4) ball.vx = 0;
    }
  }
}

function isOverUi(x, y) {
  for (const n of [el.house, el.cabinet, el.bowl, el.ball, el.menuBtn, el.panel, el.drawer, el.alertBox]) {
    if (n.hidden) continue;
    const r = n.getBoundingClientRect();
    if (x >= r.left - 20 && x <= r.right + 20 && y >= r.top - 20 && y <= r.bottom + 20) return true;
  }
  return false;
}

function render(t) {
  const s = scaleAt(S.y);
  const sec = t / 1000;
  const eating = t < S.eatUntil;
  const petting = t < S.petUntil && !S.sleeping;
  const gulping = t < S.gulpUntil;
  const sniffing = t < S.sniffUntil;

  let bob = 0, rot = S.lean, sx = 1, sy = 1, lift = 0, mouth = 0;

  // Choose real 3D Mei Mei pose if applicable
  let animName = null, flipX = 1;
  if (S.sleeping) {
    animName = 'nest_sleep';
  } else if (S.walking && !S.dragging && !S.inhale) {
    animName = 'walk';
    flipX = S.vx > 0 ? -1 : 1; // meimei_walk.png faces left
  } else if (eating && !S.dragging && !S.inhale) {
    animName = 'eat';
  }

  if (animName) {
    if (curAnimName !== animName) {
      curAnimName = animName;
      animStartedAt = t;
      const A = ANIMS[animName];
      el.animSprite.style.backgroundImage = `url("${A.src}")`;
      el.animSprite.style.width = A.w + 'px';
      el.animSprite.style.height = A.h + 'px';
      el.animSprite.style.backgroundSize = `${A.w * A.frames}px ${A.h}px`;
    }
    const A = ANIMS[animName];
    const rawIdx = Math.floor(((t - animStartedAt) / 1000) * A.fps);
    const frameIdx = A.loop ? (rawIdx % A.frames) : Math.min(A.frames - 1, rawIdx);
    el.animSprite.style.backgroundPosition = `${-frameIdx * A.w}px 0px`;
    el.animSprite.style.transform = `translateX(-50%) scaleX(${flipX * (1 + S.puff * 0.08)})`;
  } else {
    curAnimName = null;
  }
  document.body.classList.toggle('animating', !!animName);

  if (S.sleeping) {
    const br = Math.sin(sec * 1.7);
    bob = 0; rot = 0; sy = 1 + br * 0.024; sx = 1 - br * 0.01;
  } else if (S.dragging) {
    lift = -18;
    rot = Math.sin(sec * 9) * 4 + clamp(S.vx * 0.012, -10, 10);
    sy = 1.04; sx = 0.98;
  } else if (S.walking) {
    const a = Math.abs(Math.sin(S.phase));
    bob = -a * 8; rot = Math.sin(S.phase) * 4.5; sy = 1 - 0.04 * a; sx = 1 + 0.03 * a;
  } else if (eating) {
    const n = Math.abs(Math.sin(sec * 22));
    bob = -n * 3; rot = Math.sin(sec * 11) * 1.8; sx = 1 + n * 0.035; sy = 1 - n * 0.025;
  } else if (petting) {
    bob = -Math.abs(Math.sin(sec * 11)) * 5; rot = Math.sin(sec * 20) * 3;
  } else if (sniffing) {
    rot = Math.sin(sec * 7) * 3.2; bob = -Math.abs(Math.sin(sec * 7)) * 2;
  } else {
    sy = 1 + Math.sin(sec * 2.2) * 0.012; sx = 1 - Math.sin(sec * 2.2) * 0.006; rot = Math.sin(sec * 0.8) * 0.9;
  }

  if (S.inhale) { sx *= 1.09; sy *= 0.97; rot -= 3; mouth = 0.55 + 0.35 * Math.abs(Math.sin(sec * 14)); }
  if (gulping) {
    const g = Math.abs(Math.sin(sec * 12));
    sx *= 1 + 0.07 * g; bob -= g * 4; mouth = Math.max(mouth, 0.2 * (1 - g));
  }

  const puffX = 1 + S.puff * 0.09;
  const happy = petting || gulping;
  document.body.classList.toggle('happy', happy && !S.sleeping && !animName);
  document.body.classList.toggle('sleepy', false);
  document.body.classList.toggle('eating', false);

  el.hamster.style.transform = `translate3d(${(S.x - SPR_W / 2).toFixed(1)}px, ${(S.y - SPR_H + lift).toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
  el.body.style.transform = `translateY(${bob.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  el.sprite.style.transform = `scaleX(${puffX.toFixed(3)})`;
  el.mouth.style.transform = `translate(-50%, -50%) scale(${mouth.toFixed(2)})`;
  el.shadow.style.transform = `translateY(${(-lift * 0.6).toFixed(1)}px) scale(${(lift ? 0.8 : 1).toFixed(2)}, 1)`;
  el.shadow.style.opacity = S.sleeping ? 0 : 1;
  el.ball.style.transform = `translate3d(${(ball.x - 16).toFixed(1)}px, ${(ball.y - 32).toFixed(1)}px, 0) rotate(${ball.rot.toFixed(1)}deg)`;
}

// ---------------------------------------------------------------- hit rects for click-through
let lastRects = '';
setInterval(() => {
  const list = [];
  const add = (n, pad = 0) => {
    if (n.hidden) return;
    const r = n.getBoundingClientRect();
    if (r.width < 2) return;
    list.push({ x: Math.round(r.left - pad), y: Math.round(r.top - pad), w: Math.round(r.width + pad * 2), h: Math.round(r.height + pad * 2) });
  };
  add(el.hamster, 4); add(el.house); add(el.cabinet); add(el.bowl); add(el.ball, 4); add(el.menuBtn); add(el.panel); add(el.drawer); add(el.alertBox);
  const s = JSON.stringify(list);
  if (s !== lastRects) { lastRects = s; api.setHitRects(list); }
}, 40);

// ---------------------------------------------------------------- start
setTimeout(() => say('🐱 Merhaba! Ben Mei Mei!', 2600), 700);
requestAnimationFrame(frame);

// ---------------------------------------------------------------- debug / demo hooks (used for screenshots)
window.__hamdori = {
  demo(name) {
    S.busy = false; S.sleeping = false; S.dragging = false; S.goggles = false; S.puff = 0; S.inhale = 0;
    document.body.classList.remove('focus'); stopMove(); closePanels(); removeBed();
    el.alertBox.hidden = true; alertActive = false;
    S.x = W * 0.5; S.y = H * 0.7;
    nextWanderAt = now() + 1e9; followCooldownUntil = now() + 1e9;
    S.eatUntil = 0; S.petUntil = 0; S.gulpUntil = 0; S.sniffUntil = 0;
    switch (name) {
      case 'walk': goTo(W * 0.5 + 600, H * 0.7, 90); break;
      case 'pet': S.petUntil = now() + 5000; break;
      case 'sleep': sleep(true); break;
      case 'eat': S.eatUntil = now() + 5000; break;
      case 'focus': S.goggles = true; S.puff = 0.9; document.body.classList.add('focus'); tLeft = 1234; tUpdate(); break;
      case 'suck': S.inhale = 1; break;
      case 'drag': S.dragging = true; break;
      case 'ui':
        el.panel.hidden = false; el.drawer.hidden = false;
        stash.length = 0; stash.push({ name: 'rapor.pdf', path: 'C:\\x\\rapor.pdf', size: 1 }, { name: 'foto.png', path: 'C:\\x\\foto.png', size: 1 });
        renderDrawer(); break;
      case 'alert': onIdleApp({ name: 'Spotify', pid: 0, mins: 7, title: 'Spotify Free' }); break;
      case 'say': say('🚨 Yakaladım! Instagram!', 5000); break;
      default: break;
    }
  }
};
})();
