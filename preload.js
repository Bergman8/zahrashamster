const { contextBridge, ipcRenderer, webUtils } = require('electron');

const on = (channel, cb) => ipcRenderer.on(channel, (_e, data) => cb(data));

contextBridge.exposeInMainWorld('electronAPI', {
  setHitRects: (rects) => ipcRenderer.send('hit-rects', rects),
  setForceInteractive: (v) => ipcRenderer.send('force-interactive', v),
  monitorCmd: (cmd) => ipcRenderer.send('monitor-cmd', cmd),
  killApp: (pid) => ipcRenderer.send('kill-app', pid),
  showFile: (p) => ipcRenderer.send('show-file', p),
  startDrag: (p) => ipcRenderer.send('start-drag', p),
  getPathForFile: (file) => { try { return webUtils.getPathForFile(file); } catch (e) { return ''; } },
  quit: () => ipcRenderer.send('quit'),
  screenInfo: () => ipcRenderer.invoke('screen-info'),
  onCursor: (cb) => on('cursor', cb),
  onMouseIdle: (cb) => on('mouse-idle', cb),
  onTyping: (cb) => on('typing', cb),
  onDistraction: (cb) => on('distraction', cb),
  onIdleApp: (cb) => on('idle-app', cb),
  onGoHome: (cb) => on('go-home', cb)
});
