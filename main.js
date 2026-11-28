const { app, BrowserWindow, ipcMain, screen, shell, Tray, Menu, nativeImage, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');

// ---------------------------------------------------------------------------
// Hamdori: full-screen transparent, click-through overlay. The hamster lives
// inside the page and can walk anywhere on the screen. The main process polls
// the cursor and only makes the window clickable while the cursor is over one
// of the "hit rects" reported by the renderer (hamster, house, panels...).
// ---------------------------------------------------------------------------

const SHOT_DIR = (process.argv.find(a => a.startsWith('--shot=')) || '').slice(7);
const DEBUG = !!SHOT_DIR || process.argv.includes('--hd-debug');

let win = null;
let tray = null;
let monitor = null;
let macMonitor = null;
let hitRects = [];
let forceInteractive = false;
let interactive = false;
let lastCursor = { x: -1, y: -1 };
let lastMoveAt = Date.now();
let mouseIdle = false;
let pollTimer = null;

const MOUSE_IDLE_MS = 60 * 1000;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const b = display.workArea;

  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    focusable: false,
    show: false,
    thickFrame: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  if (process.platform === 'darwin' && app.dock) app.dock.hide();
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    win.showInactive();
    win.setBounds(b);
  });

  win.webContents.on('console-message', (e, ...rest) => {
    const msg = rest.length === 1 && rest[0] && rest[0].message ? rest[0].message : rest[1];
    if (DEBUG) console.log('[renderer]', msg);
  });

  startCursorPolling();
  startMonitor();
  createTray();

  if (SHOT_DIR) runShotSequence();
}

function startCursorPolling() {
  pollTimer = setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const b = win.getBounds();
    const p = screen.getCursorScreenPoint();
    const rel = { x: p.x - b.x, y: p.y - b.y };

    if (rel.x !== lastCursor.x || rel.y !== lastCursor.y) {
      lastCursor = rel;
      lastMoveAt = Date.now();
      send('cursor', rel);
      if (mouseIdle) {
        mouseIdle = false;
        send('mouse-idle', false);
      }
    } else if (!mouseIdle && Date.now() - lastMoveAt >= MOUSE_IDLE_MS) {
      mouseIdle = true;
      send('mouse-idle', true);
    }

    const inside = forceInteractive || hitRects.some(r =>
      rel.x >= r.x && rel.x <= r.x + r.w && rel.y >= r.y && rel.y <= r.y + r.h);
    if (inside !== interactive) {
      interactive = inside;
      if (DEBUG) console.log('[interactive]', inside, JSON.stringify(rel));
      win.setIgnoreMouseEvents(!inside, { forward: true });
    }
  }, 25);
}

// ---------------------------------------------------------------------------
// OS monitor (typing, distraction pages, unused apps)
// ---------------------------------------------------------------------------
function startMonitor() {
  if (process.platform === 'darwin') {
    const { startMacMonitor } = require('./monitor_mac');
    macMonitor = startMacMonitor(handleMonitorLine);
    return;
  }
  if (process.platform !== 'win32') return;

  const script = path.join(__dirname, 'monitor.ps1').replace('app.asar', 'app.asar.unpacked');
  const scriptPath = fs.existsSync(script) ? script : path.join(__dirname, 'monitor.ps1');
  monitor = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
    windowsHide: true
  });

  let buf = '';
  monitor.stdout.on('data', (d) => {
    buf += d.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      handleMonitorLine(line);
    }
  });
  monitor.stderr.on('data', (d) => { if (DEBUG) console.log('[monitor err]', d.toString()); });
  monitor.on('exit', () => { monitor = null; });
}

function toDipRect(l, t, r, b) {
  try {
    const wb = win.getBounds();
    if (process.platform === 'darwin') {
      return { x: l - wb.x, y: t - wb.y, w: r - l, h: b - t };
    }
    const rect = screen.screenToDipRect(null, { x: l, y: t, width: r - l, height: b - t });
    return { x: rect.x - wb.x, y: rect.y - wb.y, w: rect.width, h: rect.height };
  } catch (e) {
    return { x: l, y: t, w: r - l, h: b - t };
  }
}

async function captureThumb(title) {
  try {
    const sources = await Promise.race([
      desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 900, height: 560 } }),
      new Promise((res) => setTimeout(() => res([]), 900))
    ]);
    const src = sources.find(s => s.name === title) || sources.find(s => title && s.name && title.startsWith(s.name));
    if (src && !src.thumbnail.isEmpty()) return src.thumbnail.toDataURL();
  } catch (e) { /* ignore */ }
  return null;
}

async function handleMonitorLine(line) {
  if (!line) return;
  const parts = line.split('|');
  const kind = parts[0];
  if (kind === 'TYPING') {
    send('typing');
  } else if (kind === 'DISTRACTION') {
    // DISTRACTION|hwnd|l|t|r|b|site|title
    const [, hwnd, l, t, r, b, site, ...titleParts] = parts;
    const title = titleParts.join('|');
    const rect = toDipRect(+l, +t, +r, +b);
    const thumb = await captureThumb(title);
    send('distraction', { hwnd, rect, site, title, thumb });
  } else if (kind === 'IDLE_APP') {
    // IDLE_APP|name|pid|mins|title
    const [, name, pid, mins, ...titleParts] = parts;
    send('idle-app', { name, pid: parseInt(pid, 10), mins: parseInt(mins, 10), title: titleParts.join('|') });
  }
}

function monitorCmd(cmd) {
  if (macMonitor) { macMonitor.cmd(cmd); return; }
  if (monitor && monitor.stdin && !monitor.stdin.destroyed) {
    try { monitor.stdin.write(cmd + '\n'); } catch (e) { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------
function createTray() {
  const ico = path.join(__dirname, 'assets', 'icon.ico');
  const png = path.join(__dirname, 'assets', 'icon.png');
  const usePng = process.platform === 'darwin' || !fs.existsSync(ico);
  let img = nativeImage.createFromPath(usePng ? png : ico);
  if (process.platform === 'darwin' && !img.isEmpty()) img = img.resize({ width: 18, height: 18 });
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Mei Mei - Masaüstü Kedin');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Hamdori', enabled: false },
    { type: 'separator' },
    { label: 'Göster / Gizle', click: () => { if (win.isVisible()) win.hide(); else win.showInactive(); } },
    { label: 'Eve gönder', click: () => send('go-home') },
    { type: 'separator' },
    { label: 'Çıkış', click: () => app.quit() }
  ]));
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
ipcMain.on('hit-rects', (e, rects) => { hitRects = Array.isArray(rects) ? rects : []; });
ipcMain.on('force-interactive', (e, v) => { forceInteractive = !!v; });
ipcMain.on('monitor-cmd', (e, cmd) => monitorCmd(String(cmd)));
ipcMain.on('quit', () => app.quit());
ipcMain.on('show-file', (e, p) => { if (p) shell.showItemInFolder(p); });
ipcMain.on('start-drag', (e, p) => {
  try {
    if (!p || !fs.existsSync(p)) return;
    let icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'icon.png'));
    icon = icon.isEmpty() ? nativeImage.createEmpty() : icon.resize({ width: 32, height: 32 });
    e.sender.startDrag({ file: p, icon });
  } catch (err) { /* ignore */ }
});
ipcMain.on('kill-app', (e, pid) => {
  if (!pid) return;
  if (process.platform === 'win32') {
    execFile('taskkill', ['/PID', String(pid), '/T', '/F'], () => {});
  } else {
    try { process.kill(pid, 'SIGTERM'); } catch (err) { /* ignore */ }
  }
});
ipcMain.handle('screen-info', () => {
  const b = win.getBounds();
  return { width: b.width, height: b.height };
});

// Debug: take screenshots of several states
async function runShotSequence() {
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  await wait(2500);
  const run = (js) => win.webContents.executeJavaScript(js).catch(err => console.log('js err', err.message));
  await run('document.body.classList.add("debug-bg")');
  const shots = (process.argv.find(a => a.startsWith('--states=')) || '--states=idle').slice(9).split(',');
  for (const s of shots) {
    await run(`window.__hamdori && window.__hamdori.demo(${JSON.stringify(s)})`);
    await wait(s === 'walk' ? 1800 : 1500);
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(SHOT_DIR, `${s}.png`), img.toPNG());
    console.log('shot', s);
  }
  app.quit();
}

app.whenReady().then(createWindow);
app.on('second-instance', () => { if (win) win.showInactive(); });
app.on('before-quit', () => {
  if (pollTimer) clearInterval(pollTimer);
  if (macMonitor) { try { macMonitor.stop(); } catch (e) { /* ignore */ } }
  if (monitor) { try { monitor.kill(); } catch (e) { /* ignore */ } }
});
app.on('window-all-closed', () => app.quit());
