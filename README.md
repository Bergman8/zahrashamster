# 🐹 Hamdori - 3D Desktop Hamster Companion

An ambient, cozy 3D desktop companion app inspired by **Hamdori**, built with Electron and Three.js.

![Hamdori Icon](assets/icon.png)

## ✨ Features

- **Cozy 3D Hamster Presence**:
  - Golden fur coat, puffy creamy cheeks, twitching ears, and cute pink paws.
  - Floating frameless transparent desktop window that stays on top of your windows.
  - Seamlessly draggable anywhere on your screen.

- **Interactive Petting & Emotions**:
  - Pet with your cursor: eyes close into happy arcs (`^ ^`), cheeks blush warm pink, ears flutter, and floating heart particles appear.
  - Procedural sound effects: gentle happy chirps, squeaks, and purrs synthesized via Web Audio API.

- **Typing Cadence & Feeding**:
  - Detects keyboard typing activity: Hamdori pulls out sunflower seeds and enthusiastically munches them in rhythm (`*crunch crunch*` audio).

- **25-Minute Focus (Pomodoro) Mode**:
  - Hamdori puts on his tiny work goggles.
  - His cheek pouches gradually swell larger as he collects seeds during your 25-minute work session.
  - Celebrates with a bell chime when work completes and transitions to a 5-minute break mode where he empties his cheeks.

- **Auto-Sleep / Idle Cycle**:
  - When you are inactive or step away from your computer, Hamdori curls into a ball on a cozy cushion and snoozes with soft breathing and floating `Zzz` bubbles.
  - Wakes up happily when you return!

- **📁 Stash Drawer**:
  - Click the **File Drawer** button to slide up a secret stash tray.
  - Drag and drop files from Windows directly into the drawer to keep quick links handy.
  - Click any stashed item to reveal it in Windows File Explorer.

- **Controls**:
  - `📌`: Toggle Always on Top.
  - `🔊`: Toggle sound effects on/off.
  - `💤`: Manually toggle sleep/wake mode.
  - `−`: Minimize window.
  - `✕`: Close application.
  - System Tray icon in the Windows notification area for quick access.

---

## 🚀 Running the App

### Standalone Executable
You can run the application directly by double-clicking:
- **`Hamdori.exe`** (in this folder) or **`dist\win-unpacked\Hamdori.exe`**

### Development Mode
```powershell
npm start
```

### Rebuilding the Executable
```powershell
npm run dist
```
