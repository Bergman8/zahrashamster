import sys
import time
import json
import ctypes
import psutil

user32 = ctypes.windll.user32

DISTRACTION_KEYWORDS = [
    "instagram", "youtube shorts", "shorts", "tiktok", "reels"
]

# Track when each process was last in foreground
process_last_active = {}
notified_apps = set()

def get_foreground_info():
    try:
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return None, "", 0
        length = user32.GetWindowTextLengthW(hwnd)
        buff = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buff, length + 1)
        title = buff.value.strip()

        pid = ctypes.c_ulong()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        return hwnd, title, pid.value
    except Exception:
        return None, "", 0

def minimize_window(hwnd):
    try:
        # SW_MINIMIZE = 6
        user32.ShowWindow(hwnd, 6)
    except Exception:
        pass

def send_msg(data):
    try:
        line = json.dumps(data)
        sys.stdout.write(line + "\n")
        sys.stdout.flush()
    except Exception:
        pass

def main():
    while True:
        try:
            now = time.time()
            hwnd, title, pid = get_foreground_info()

            if title:
                lower_title = title.lower()
                # 1. Distraction Guard check
                for kw in DISTRACTION_KEYWORDS:
                    if kw in lower_title:
                        # Notify Electron and minimize distraction window
                        send_msg({
                            "type": "distraction",
                            "keyword": kw,
                            "title": title
                        })
                        time.sleep(1.2)
                        minimize_window(hwnd)
                        break

                if pid > 0:
                    process_last_active[pid] = now

            # 2. Check for background apps idle > 5 minutes (300 seconds)
            # For quick testing, we can check apps idle for > 300s
            for p in psutil.process_iter(['pid', 'name']):
                try:
                    p_pid = p.info['pid']
                    p_name = p.info['name'] or ''
                    
                    # Ignore system/essential processes
                    if p_name.lower() in [
                        'system', 'registry', 'smss.exe', 'csrss.exe', 'wininit.exe',
                        'services.exe', 'lsass.exe', 'svchost.exe', 'explorer.exe',
                        'electron.exe', 'hamdori.exe', 'python.exe', 'cmd.exe', 'powershell.exe'
                    ]:
                        continue

                    # If process hasn't been active for > 300s
                    last_seen = process_last_active.get(p_pid, now)
                    idle_secs = now - last_seen
                    if idle_secs >= 300 and p_pid not in notified_apps:
                        notified_apps.add(p_pid)
                        send_msg({
                            "type": "idle_app",
                            "name": p_name.replace(".exe", ""),
                            "pid": p_pid,
                            "idleMinutes": int(idle_secs // 60)
                        })
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass

        except Exception as e:
            pass

        time.sleep(1.0)

if __name__ == "__main__":
    main()
