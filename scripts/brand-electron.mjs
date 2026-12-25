import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ICON_PATH = path.join(ROOT, 'build', 'icon.ico');
const ELECTRON_EXE = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');

if (process.platform !== 'win32') {
  console.log('brand-electron: Windows only; skipping PE icon patch.');
  process.exit(0);
}

if (!fs.existsSync(ICON_PATH)) {
  console.error('Missing build/icon.ico. Run "npm run build:icons" first.');
  process.exit(1);
}

if (!fs.existsSync(ELECTRON_EXE)) {
  console.log('brand-electron: electron.exe not installed yet; skipping.');
  process.exit(0);
}

function quoteWin(arg) {
  return `"${String(arg).replace(/"/g, '\\"')}"`;
}

const rceditArgs = [
  'npx',
  '--yes',
  'rcedit-x64',
  ELECTRON_EXE,
  '--set-icon',
  ICON_PATH,
  '--set-version-string',
  'ProductName',
  'PowerShell Consolidator',
  '--set-version-string',
  'FileDescription',
  'PowerShell Consolidator',
  '--set-version-string',
  'InternalName',
  'PowerShellConsolidator',
  '--set-version-string',
  'OriginalFilename',
  'PowerShellConsolidator.exe',
];

const commandLine = rceditArgs.map((arg, i) => (i === 0 ? arg : quoteWin(arg))).join(' ');

const res = spawnSync(commandLine, {
  stdio: 'inherit',
  shell: true,
});

if (res.status !== 0) {
  console.warn(
    'Could not patch electron.exe (make sure Electron is closed and rcedit-x64 can run).'
  );
  process.exit(0);
}

console.log('Patched node_modules/electron/dist/electron.exe with PowerShell Consolidator icon.');
