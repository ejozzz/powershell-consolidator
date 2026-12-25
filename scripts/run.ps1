param(
  [switch]$Dev,
  [switch]$Build
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$IconIco = Join-Path $Root 'build\icon.ico'
if (-not (Test-Path $IconIco)) {
  Write-Host 'Generating PowerShell Consolidator icons...' -ForegroundColor DarkGray
  node (Join-Path $Root 'scripts\build-icons.mjs')
}

$ElectronExe = Join-Path $Root 'node_modules\electron\dist\electron.exe'
if (-not (Test-Path $ElectronExe)) {
  Write-Error 'Dependencies are missing. Run "npm install" once in this folder first.'
  exit 1
}

if ($Dev) {
  npm run dev
  exit $LASTEXITCODE
}

$DistHtml = Join-Path $Root 'dist\index.html'
$DistMain = Join-Path $Root 'dist-electron\main.js'
if ($Build -or -not (Test-Path $DistHtml) -or -not (Test-Path $DistMain)) {
  npm run build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# Launch detached without flashing a console window
Start-Process -FilePath $ElectronExe -ArgumentList '.' -WorkingDirectory $Root
