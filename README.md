# PowerShell Consolidator

A multi-project PowerShell desktop workbench built with Electron, Vite, React, TypeScript, `xterm.js`, and real ConPTY (`node-pty`).

## Download (Windows)
Grab the latest installer or portable executable from **[GitHub Releases](https://github.com/ejozzz/powershell-consolidator/releases/latest)**:
- **Installer:** `PowerShell.Consolidator.Setup.1.2.1.exe` (one-click per-user install with Desktop and Start Menu shortcuts)
- **Portable:** `PowerShell.Consolidator.Portable.1.2.1.exe` (standalone, no install required)

> Builds are currently unsigned, so Windows SmartScreen may show a warning on first launch.

## Features
- **Real ConPTY terminal (`node-pty`)**: Full interactive PowerShell sessions with tab completion, arrow-key editing, native `Ctrl+C`, ANSI colors, and interactive CLIs/TUIs — plus an automatic zero-dependency pipe fallback if `node-pty` fails to load.
- **Multi-project workspace**: Keep multiple project folders organized with isolated per-project PowerShell tabs. Switching projects keeps background shells alive with full scrollback preserved.
- **Side-by-side split panes (`Ctrl+\`)**: View two tabs inside a project side-by-side with a draggable divider (`20%–80%`), `L`/`R` tab badges, and focused-pane routing without remounting terminals.
- **Multi-project Broadcast Commands (`Ctrl+Shift+B`)**: Run a command (with quick presets like `git status`, `git pull`, `npm install`) across selected workspaces or all projects at once, auto-starting stopped shells and reporting per-project status.
- **Full state persistence**: Remembers projects, active workspace, open tabs (with custom names and shell types), split pane layout, sidebar/drawer state, terminal font size, tray preference, and window size/position/monitor (validated against connected displays).
- **Runbook & Scripts Drawer (`Ctrl+J`)**:
  - Auto-detects `package.json` scripts, `.NET` projects, and **Python** projects (including `.venv` / `venv` activation).
  - Pin, **edit**, and **reorder** custom PowerShell commands per project.
  - **Run in new tab** button on every command/script so running servers aren't interrupted.
  - **Open in VS Code** and **Open in File Explorer** quick buttons.
- **Command Palette (`Ctrl+K`)**: Quickly switch projects, **jump to any open tab across all projects**, run scripts/pinned commands, toggle split panes, zoom font size, or open Broadcast.
- **Terminal polish**: Right-click context menu (Copy, Paste, Select All, Find, Clear, Zoom), font size zoom (`Ctrl++` / `Ctrl+-` / `Ctrl+0`), in-terminal search, and double-click tab renaming.
- **System tray & single-instance lock**: Focuses the existing window on re-launch, with a tray menu offering Show/Hide, an optional **Keep running in tray on close** toggle, and Quit.
- **Auto-detected PowerShell 7 (`pwsh`) & Windows PowerShell 5.1**: Choose the preferred runtime per project.
- **Frameless minimal window chrome**: Draggable custom title bar, collapsible left sidebar (`Ctrl+B`), and right runbook drawer (`Ctrl+J`).

## Keyboard Shortcuts
| Shortcut | Action |
| --- | --- |
| `Ctrl+K` | Open Command Palette (projects, tabs, commands, actions) |
| `Ctrl+Shift+O` | Add project folder(s) |
| `Ctrl+Shift+N` | New PowerShell tab in active project |
| `Ctrl+\` | Toggle side-by-side split pane |
| `Ctrl+Shift+B` | Open Broadcast Command modal |
| `Ctrl+B` | Toggle left Projects sidebar |
| `Ctrl+J` | Toggle right Runbook & Scripts drawer |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Zoom terminal font in / out / reset (`10–24px`) |

## Development
```bash
npm install
npm run dev
```

## Production Build Check
```bash
npm run build
```

## Windows Packaging & Releases
Build locally into `release/`:
```bash
npm run dist:win
```
- **Automated CI Releases:** Pushing a version tag (`v*`, e.g. `git tag v1.3.0 && git push origin v1.3.0`) triggers [`.github/workflows/release.yml`](.github/workflows/release.yml) on `windows-latest` (Node.js 22 LTS), builds the NSIS installer, portable `.exe`, and `.blockmap`, and publishes them automatically to GitHub Releases. You can also trigger a manual build via **Actions → Release Windows → Run workflow**.
- `node-pty` uses prebuilt Windows N-API binaries (`npmRebuild: false`, `asarUnpack: ["node_modules/node-pty/**/*"]`), so no local C++ build tools are required.

## Troubleshooting
- **`Electron failed to install correctly` on Node.js v26.x:** Electron 34's `extract-zip@2.0.1` (`yauzl@2.10.0`) can silently exit early on Node.js v26.x, leaving an empty `node_modules/electron/dist/locales/` folder and no `path.txt`. Use a Node.js LTS release (e.g. 22), or extract the cached `electron-v34.5.8-win32-x64.zip` from `%LOCALAPPDATA%\electron\Cache` into `node_modules/electron/dist`, move `electron.d.ts` up one level if present, and write `electron.exe` to `node_modules/electron/path.txt`.

## Security Notes
- When `node-pty` is unavailable at runtime, `electron/shellManager.ts` falls back to a zero-dependency PowerShell pipe engine launched with `-ExecutionPolicy Bypass`.
- `electron/main.ts` configures `contextIsolation: true` and `nodeIntegration: false`, with `sandbox: false` for the local preload bridge.
- **Open in VS Code** resolves `Code.exe` directly and spawns it without `shell: true`.

## License
MIT — see [LICENSE](LICENSE).
