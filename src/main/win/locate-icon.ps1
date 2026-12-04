# 奶蛙桌宠：找文件图标在屏幕上的位置（物理像素）。输出一行 JSON。
# 由 locate.js 通过 stdin 喂给 powershell.exe；$NaiwaPathB64 由调用方在前面注入。
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
function Out-Json($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); exit 0 }
try {
  $path = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($NaiwaPathB64))
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class NaiwaWin {
  [DllImport("user32.dll")] public static extern IntPtr SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr after, string c, string n);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  public static IntPtr DesktopListView() {
    IntPtr progman = FindWindow("Progman", null);
    IntPtr def = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    IntPtr w = IntPtr.Zero;
    while (def == IntPtr.Zero) {
      w = FindWindowEx(IntPtr.Zero, w, "WorkerW", null);
      if (w == IntPtr.Zero) break;
      def = FindWindowEx(w, IntPtr.Zero, "SHELLDLL_DefView", null);
    }
    if (def == IntPtr.Zero) return IntPtr.Zero;
    return FindWindowEx(def, IntPtr.Zero, "SysListView32", null);
  }
}
'@
  # 每显示器 DPI 感知 v2 → UI Automation 返回真实物理像素
  try { [void][NaiwaWin]::SetProcessDpiAwarenessContext([IntPtr](-4)) } catch { try { [void][NaiwaWin]::SetProcessDPIAware() } catch {} }
  Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes

  $name = [IO.Path]::GetFileName($path.TrimEnd('\'))
  $base = [IO.Path]::GetFileNameWithoutExtension($name)
  $parent = [IO.Path]::GetDirectoryName($path.TrimEnd('\'))
  $names = @($name); if ($base -and $base -ne $name) { $names += $base }

  function Find-Item($root) {
    $A = [System.Windows.Automation.AutomationElement]
    $types = New-Object System.Windows.Automation.OrCondition(
      (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)),
      (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::DataItem)))
    foreach ($n in $names) {
      $c = New-Object System.Windows.Automation.AndCondition($types, (New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, $n, [System.Windows.Automation.PropertyConditionFlags]::IgnoreCase)))
      $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $c)
      if ($el) { return $el }
    }
    return $null
  }
  function Emit($el, $src) {
    $r = $el.Current.BoundingRectangle
    if ($r.IsEmpty -or $r.Width -le 0) { return $false }
    Out-Json @{ ok = $true; src = $src; x = [int]$r.X; y = [int]$r.Y; w = [int]$r.Width; h = [int]$r.Height; name = $el.Current.Name }
  }

  # (a) 桌面
  $desk = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory')) | Where-Object { $_ }
  $onDesktop = $false
  foreach ($d in $desk) { if ($parent -and ([IO.Path]::GetFullPath($parent).TrimEnd('\') -ieq [IO.Path]::GetFullPath($d).TrimEnd('\'))) { $onDesktop = $true } }
  if ($onDesktop) {
    $lv = [NaiwaWin]::DesktopListView()
    if ($lv -ne [IntPtr]::Zero) {
      $root = [System.Windows.Automation.AutomationElement]::FromHandle($lv)
      $el = Find-Item $root
      if ($el) { Emit $el 'desktop' | Out-Null }
    }
  }

  # (b) 资源管理器窗口（优先前台那个）
  $shell = New-Object -ComObject Shell.Application
  $fg = [NaiwaWin]::GetForegroundWindow()
  $cands = @()
  foreach ($w in @($shell.Windows())) {
    try {
      $p = $w.Document.Folder.Self.Path
      if ($p -and $parent -and ($p.TrimEnd('\') -ieq $parent.TrimEnd('\'))) {
        $h = [IntPtr][long]$w.HWND
        if ([NaiwaWin]::IsWindowVisible($h)) { $cands += ,@($w, $h, ($h -eq $fg)) }
      }
    } catch {}
  }
  $cands = @($cands | Sort-Object { -not $_[2] })
  foreach ($c in $cands) {
    $w = $c[0]; $h = $c[1]
    try { $it = $w.Document.Folder.ParseName($name); if ($it) { $w.Document.SelectItem($it, 1 + 8) } } catch {}  # 选中 + 滚到可见
    Start-Sleep -Milliseconds 60
    $root = [System.Windows.Automation.AutomationElement]::FromHandle($h)
    $el = Find-Item $root
    if ($el) { Emit $el 'explorer' | Out-Null }
  }
  Out-Json @{ ok = $false; reason = 'not-found'; desktop = $onDesktop; windows = $cands.Count }
} catch {
  Out-Json @{ ok = $false; reason = 'error'; error = $_.Exception.Message }
}
