# PowerShell Consolidator

A multi-project PowerShell desktop workbench built with Electron, Vite, React, TypeScript, and `xterm.js`.

## Features
- **Multi-project workspace**: Add multiple project folders (persisted automatically across restarts).
- **Isolated per-project PowerShell sessions**: Run one or multiple PowerShell tabs inside each project's directory. Switching projects keeps background shells alive with full scrollback preserved.
- **Auto-detected PowerShell 7 (`pwsh`) & Windows PowerShell 5.1**: Choose the preferred shell per project.
- **Scripts & Pinned Commands Drawer**: Auto-detects `package.json` scripts and `.NET` projects, plus lets you pin custom PowerShell commands per project.
- **Frameless minimal window chrome**: Custom title bar with smooth collapsible left sidebar (`Ctrl+B`) and right utility drawer (`Ctrl+J`).

## Development
```bash
npm install
npm run dev
```

## Production Build Check
```bash
npm run build
```

## Windows Packaging
Build the Windows installer (`nsis`) and standalone `portable` executable into `release/`:
```bash
npm run dist:win
```
- **Installer:** `release/PowerShell Consolidator Setup 1.0.0.exe` (one-click per-user install with Desktop and Start Menu shortcuts)
- **Portable:** `release/PowerShell Consolidator 1.0.0.exe`

> No code-signing certificate is configured by default, so Windows SmartScreen may show a warning on first launch of an unsigned `.exe`. For GitHub distribution, attach the built `.exe` files to a **GitHub Release** rather than committing `release/`.

## Troubleshooting
- **`Electron failed to install correctly` on Node.js v26.x:** Electron 34's `extract-zip@2.0.1` (`yauzl@2.10.0`) can silently exit early on Node.js v26.x, leaving an empty `node_modules/electron/dist/locales/` folder and no `path.txt`. Use a Node.js LTS release (e.g. 22), or extract the cached `electron-v34.5.8-win32-x64.zip` from `%LOCALAPPDATA%\electron\Cache` into `node_modules/electron/dist`, move `electron.d.ts` up one level if present, and write `electron.exe` to `node_modules/electron/path.txt`.

## Security Notes
- When `node-pty` is not installed, `electron/shellManager.ts` uses a zero-dependency PowerShell pipe fallback launched with `-ExecutionPolicy Bypass`.
- `electron/main.ts` configures `contextIsolation: true` and `nodeIntegration: false`, with `sandbox: false` for the local preload bridge.

## License
MIT — see [LICENSE](LICENSE).
