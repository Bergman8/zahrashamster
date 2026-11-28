const { execFile } = require('child_process');

const CHROMIUM_BROWSERS = new Set([
  'Google Chrome', 'Brave Browser', 'Microsoft Edge', 'Opera', 'Opera GX',
  'Vivaldi', 'Arc', 'Chromium', 'Opera Air'
]);

const IGNORE_APPS = new Set([
  'Finder', 'Electron', 'Hamdori', 'Mei Mei', 'Terminal', 'iTerm2',
  'loginwindow', 'Dock', 'SystemUIServer', 'ControlCenter', 'NotificationCenter'
]);

function runAppleScript(script) {
  return new Promise((resolve) => {
    execFile('osascript', ['-e', script], { timeout: 1500 }, (err, stdout) => {
      resolve(err ? '' : String(stdout || '').trim());
    });
  });
}

function matchSite(url, title) {
  const u = (url || '').toLowerCase();
  const t = (title || '').toLowerCase();
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('youtube.com/shorts')) return 'shorts';
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('facebook.com/reel')) return 'reels';
  if (t.includes('instagram')) return 'instagram';
  if (t.includes('tiktok')) return 'tiktok';
  if (/\bshorts\b/.test(t) && t.includes('youtube')) return 'shorts';
  if (t.includes('reels') && t.includes('facebook')) return 'reels';
  return '';
}

function startMacMonitor(onLine) {
  const lastFg = new Map(); // pid -> { at, name }
  const notified = new Set();
  let cooldownUntil = 0;
  let lastIdleEmit = 0;
  let stopped = false;

  const fgTimer = setInterval(async () => {
    if (stopped) return;
    const raw = await runAppleScript(
      'tell application "System Events" to get {name, unix id} of first application process whose frontmost is true'
    );
    if (!raw) return;
    const idx = raw.lastIndexOf(',');
    if (idx < 0) return;
    const appName = raw.slice(0, idx).trim();
    const pid = parseInt(raw.slice(idx + 1).trim(), 10);
    const now = Date.now();

    if (appName && !IGNORE_APPS.has(appName) && pid > 0) {
      lastFg.set(pid, { at: now, name: appName });
      notified.delete(pid);
    }

    if (now < cooldownUntil) return;

    let info = '';
    if (appName === 'Safari') {
      info = await runAppleScript(
        'tell application "Safari" to if (count of windows) > 0 then return (URL of current tab of front window) & "|" & (name of current tab of front window) & "|" & ((bounds of front window) as text)'
      );
    } else if (CHROMIUM_BROWSERS.has(appName)) {
      info = await runAppleScript(
        `tell application "${appName}" to if (count of windows) > 0 then return (URL of active tab of front window) & "|" & (title of active tab of front window) & "|" & ((bounds of front window) as text)`
      );
    }

    if (!info) return;
    const [url, title, boundsRaw] = info.split('|');
    const site = matchSite(url, title);
    if (!site) return;

    const nums = (boundsRaw || '').split(',').map((s) => parseInt(s.trim(), 10));
    const [l, t, r, b] = nums.length === 4 && nums.every(Number.isFinite) ? nums : [100, 80, 1000, 720];
    cooldownUntil = now + 2500;
    onLine(`DISTRACTION|${appName}|${l}|${t}|${r}|${b}|${site}|${(title || '').replace(/\|/g, '/')}`);
  }, 1200);

  const idleTimer = setInterval(async () => {
    if (stopped) return;
    const now = Date.now();
    if (now - lastIdleEmit < 60000) return;
    const fgRaw = await runAppleScript(
      'tell application "System Events" to get unix id of first application process whose frontmost is true'
    );
    const curPid = parseInt(fgRaw, 10) || 0;
    const visibleRaw = await runAppleScript(
      'tell application "System Events" to get unix id of every application process whose background only is false'
    );
    const alive = new Set(visibleRaw.split(',').map((s) => parseInt(s.trim(), 10)).filter(Boolean));

    for (const [pid, info] of lastFg.entries()) {
      if (pid === curPid || notified.has(pid)) continue;
      if (!alive.has(pid)) { lastFg.delete(pid); continue; }
      const mins = (now - info.at) / 60000;
      if (mins >= 5) {
        notified.add(pid);
        lastIdleEmit = now;
        onLine(`IDLE_APP|${info.name}|${pid}|${Math.floor(mins)}|${info.name}`);
        break;
      }
    }
  }, 8000);

  return {
    cmd(str) {
      const parts = String(str).split('|');
      if (parts[0] !== 'MIN') return;
      const appName = parts[1];
      const closeTab = parts[2] === '1';
      if (!appName) return;
      if (closeTab) {
        if (appName === 'Safari') {
          runAppleScript('tell application "Safari" to if (count of windows) > 0 then close current tab of front window');
        } else if (CHROMIUM_BROWSERS.has(appName)) {
          runAppleScript(`tell application "${appName}" to if (count of windows) > 0 then close active tab of front window`);
        }
      } else {
        runAppleScript(`tell application "System Events" to set visible of process "${appName}" to false`);
      }
    },
    stop() {
      stopped = true;
      clearInterval(fgTimer);
      clearInterval(idleTimer);
    }
  };
}

module.exports = { startMacMonitor };
