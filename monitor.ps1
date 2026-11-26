$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public class Win {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();

  public static void CloseTab(IntPtr h) {
    IntPtr fg = GetForegroundWindow();
    if (fg != h) {
      uint pid;
      uint fgTid = GetWindowThreadProcessId(fg, out pid);
      uint curTid = GetCurrentThreadId();
      if (fgTid != 0 && fgTid != curTid) AttachThreadInput(curTid, fgTid, true);
      SetForegroundWindow(h);
      if (fgTid != 0 && fgTid != curTid) AttachThreadInput(curTid, fgTid, false);
      System.Threading.Thread.Sleep(80);
    }
    keybd_event(0x11, 0, 0, UIntPtr.Zero); // VK_CONTROL down
    System.Threading.Thread.Sleep(25);
    keybd_event(0x57, 0, 0, UIntPtr.Zero); // 'W' down
    System.Threading.Thread.Sleep(35);
    keybd_event(0x57, 0, 2, UIntPtr.Zero); // 'W' up
    keybd_event(0x11, 0, 2, UIntPtr.Zero); // VK_CONTROL up
  }

  // True when ANY keyboard key was newly pressed since the last call.
  // Only "a key went down" is detected - which key is never read or stored.
  static bool[] prev = new bool[256];
  public static bool AnyNewKey() {
    bool hit = false;
    for (int vk = 8; vk < 255; vk++) {
      bool down = (GetAsyncKeyState(vk) & 0x8000) != 0;
      if (down && !prev[vk]) hit = true;
      prev[vk] = down;
    }
    return hit;
  }
}
'@

[void][Win]::SetProcessDPIAware()

# --- stdin command queue (renderer -> monitor) -----------------------------
$queue = New-Object System.Collections.Concurrent.ConcurrentQueue[string]
$rs = [runspacefactory]::CreateRunspace()
$rs.Open()
$rs.SessionStateProxy.SetVariable('q', $queue)
$reader = [powershell]::Create()
$reader.Runspace = $rs
[void]$reader.AddScript({
  while ($true) {
    $l = [Console]::In.ReadLine()
    if ($l -eq $null) { break }
    $q.Enqueue($l)
  }
})
[void]$reader.BeginInvoke()

$browsers = @(
  'chrome', 'msedge', 'firefox', 'brave', 'opera', 'opera_gx', 'operagx',
  'vivaldi', 'arc', 'yandex', 'zen', 'floorp', 'waterfox', 'librewolf',
  'thorium', 'chromium', 'whale', 'comet', 'duckduckgo', 'maxthon', 'sleipnir'
)
$ignoreApps = @('explorer', 'hamdori', 'electron', 'powershell', 'pwsh', 'cmd', 'conhost', 'windowsterminal',
  'applicationframehost', 'shellexperiencehost', 'searchhost', 'startmenuexperiencehost', 'textinputhost',
  'dwm', 'lockapp', 'systemsettings', 'taskmgr', 'idle')

function Emit([string]$line) {
  [Console]::Out.WriteLine($line)
  [Console]::Out.Flush()
}

function Get-Url($hwnd) {
  try {
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    $cond = New-Object System.Windows.Automation.PropertyCondition(
      [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
      [System.Windows.Automation.ControlType]::Edit)
    $edits = $el.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
    $addrVal = ''
    $domainVal = ''
    foreach ($e in $edits) {
      try {
        $vp = $e.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        $val = [string]$vp.Current.Value
        if (-not $val) { continue }
        $low = $val.ToLower()
        if ($low -match 'instagram\.com|youtube\.com/shorts|tiktok\.com|facebook\.com/reel') {
          return $val
        }
        $name = [string]$e.Current.Name
        $aid = [string]$e.Current.AutomationId
        if ($name -match 'address|adres|url|omnibox|search with' -or $aid -match 'url|address|omnibox') {
          $addrVal = $val
        } elseif (-not $domainVal -and $val -match '^(https?://)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(/|$|\?)') {
          $domainVal = $val
        }
      } catch {}
    }
    if ($addrVal) { return $addrVal }
    return $domainVal
  } catch {}
  return ''
}

function Match-Site([string]$url, [string]$title) {
  $u = $url.ToLower()
  $t = $title.ToLower()
  if ($u -match 'instagram\.com') { return 'instagram' }
  if ($u -match 'youtube\.com/shorts') { return 'shorts' }
  if ($u -match 'tiktok\.com') { return 'tiktok' }
  if ($u -match 'facebook\.com/reel') { return 'reels' }
  if ($t -match 'instagram') { return 'instagram' }
  if ($t -match 'tiktok') { return 'tiktok' }
  if ($t -match '\bshorts\b' -and $t -match 'youtube') { return 'shorts' }
  if ($t -match 'reels' -and $t -match 'facebook') { return 'reels' }
  return ''
}

$lastFg = @{}          # pid -> @{ at; name; title }
$notified = @{}        # pid -> $true
$lastTitle = ''
$lastUrlAt = [DateTime]::MinValue
$cooldownUntil = [DateTime]::MinValue
$lastIdleEmit = [DateTime]::MinValue
$lastTypingEmit = [DateTime]::MinValue
$nextFgCheck = [DateTime]::MinValue
$nextIdleCheck = [DateTime]::UtcNow.AddSeconds(5)

while ($true) {
  $now = [DateTime]::UtcNow

  # --- typing ---------------------------------------------------------------
  if ([Win]::AnyNewKey()) {
    if (($now - $lastTypingEmit).TotalMilliseconds -ge 90) {
      Emit 'TYPING'
      $lastTypingEmit = $now
    }
  }

  # --- commands from the renderer ------------------------------------------
  $cmd = $null
  while ($queue.TryDequeue([ref]$cmd)) {
    $p = $cmd.Split('|')
    if ($p[0] -eq 'MIN') {
      $h = [IntPtr][int64]$p[1]
      if ($p.Length -gt 2 -and $p[2] -eq '1') {
        [Win]::CloseTab($h)
      } else {
        [void][Win]::ShowWindow($h, 6)
      }
    }
  }

  # --- foreground window ----------------------------------------------------
  if ($now -ge $nextFgCheck) {
    $nextFgCheck = $now.AddMilliseconds(600)
    $hwnd = [Win]::GetForegroundWindow()
    if ($hwnd -ne [IntPtr]::Zero) {
      $fpid = [uint32]0
      [void][Win]::GetWindowThreadProcessId($hwnd, [ref]$fpid)
      $sb = New-Object System.Text.StringBuilder 512
      [void][Win]::GetWindowText($hwnd, $sb, 512)
      $title = $sb.ToString()
      $proc = Get-Process -Id $fpid
      $pname = if ($proc) { $proc.ProcessName } else { '' }

      if ($pname -and ($ignoreApps -notcontains $pname.ToLower())) {
        $lastFg[[int]$fpid] = @{ at = $now; name = $pname; title = $title }
        $notified.Remove([int]$fpid)
      }

      if ($browsers -contains $pname.ToLower()) {
        if ($title -ne $lastTitle -or ($now - $lastUrlAt).TotalSeconds -ge 3) {
          $lastTitle = $title
          $lastUrlAt = $now
          $url = Get-Url $hwnd
          $site = Match-Site $url $title
          if ($site -and $now -ge $cooldownUntil) {
            $r = New-Object Win+RECT
            [void][Win]::GetWindowRect($hwnd, [ref]$r)
            $cooldownUntil = $now.AddSeconds(2)
            $safeTitle = $title.Replace('|', '/')
            Emit ("DISTRACTION|{0}|{1}|{2}|{3}|{4}|{5}|{6}" -f [int64]$hwnd, $r.Left, $r.Top, $r.Right, $r.Bottom, $site, $safeTitle)
          }
        }
      }
    }
  }

  # --- apps not used for 5+ minutes ----------------------------------------
  if ($now -ge $nextIdleCheck) {
    $nextIdleCheck = $now.AddSeconds(5)
    if (($now - $lastIdleEmit).TotalSeconds -ge 60) {
      $curPid = [uint32]0
      [void][Win]::GetWindowThreadProcessId([Win]::GetForegroundWindow(), [ref]$curPid)
      foreach ($k in @($lastFg.Keys)) {
        $info = $lastFg[$k]
        if ($k -eq [int]$curPid) { continue }
        if ($notified.ContainsKey($k)) { continue }
        $mins = ($now - $info.at).TotalMinutes
        if ($mins -ge 5) {
          $pr = Get-Process -Id $k
          if (-not $pr -or $pr.MainWindowHandle -eq 0 -or $pr.ProcessName -ne $info.name) {
            $lastFg.Remove($k)
            continue
          }
          $notified[$k] = $true
          $lastIdleEmit = $now
          Emit ("IDLE_APP|{0}|{1}|{2}|{3}" -f $info.name, $k, [int]$mins, $pr.MainWindowTitle.Replace('|', '/'))
          break
        }
      }
    }
  }

  Start-Sleep -Milliseconds 40
}
