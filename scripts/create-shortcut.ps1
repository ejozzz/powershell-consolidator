param(
  [switch]$StartMenu
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$IconIco = Join-Path $Root 'build\icon.ico'
$LauncherVbs = Join-Path $Root 'Launch-Consolidator.vbs'

if (-not (Test-Path $IconIco)) {
  node (Join-Path $Root 'scripts\build-icons.mjs')
}

$WshShell = New-Object -ComObject WScript.Shell

function Write-AppShortcut([string]$ShortcutPath) {
  $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
  $Shortcut.TargetPath = 'wscript.exe'
  $Shortcut.Arguments = "`"$LauncherVbs`""
  $Shortcut.WorkingDirectory = $Root
  $Shortcut.IconLocation = "$IconIco,0"
  $Shortcut.Description = 'PowerShell Consolidator'
  $Shortcut.WindowStyle = 7
  $Shortcut.Save()
  Write-Host "Created shortcut: $ShortcutPath"
}

$DesktopPath = [Environment]::GetFolderPath('Desktop')
Write-AppShortcut (Join-Path $DesktopPath 'PowerShell Consolidator.lnk')

if ($StartMenu) {
  $ProgramsPath = [Environment]::GetFolderPath('Programs')
  Write-AppShortcut (Join-Path $ProgramsPath 'PowerShell Consolidator.lnk')
}

# Ask Windows Explorer to refresh shell icon cache
if (Get-Command 'ie4uinit.exe' -ErrorAction SilentlyContinue) {
  Start-Process -FilePath 'ie4uinit.exe' -ArgumentList '-show' -WindowStyle Hidden -Wait:$false
}
