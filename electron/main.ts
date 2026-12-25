import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
} from 'electron';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  inspectProjectFolder,
  loadPersistedState,
  saveCloseToTray,
  savePersistedState,
  saveWindowBounds,
} from './projectStore';
import { detectAvailableShells, ShellManager } from './shellManager';
import type { PersistedState, ShellType, WindowBounds } from '../src/types';

const APP_NAME = 'PowerShell Consolidator';
const APP_USER_MODEL_ID = 'com.powershell-consolidator.app';

// Must run BEFORE requestSingleInstanceLock() so userData/lockfile always use the branded folder
app.setName(APP_NAME);
app.setPath('userData', path.join(app.getPath('appData'), APP_NAME));
if (process.platform === 'win32') {
  app.setAppUserModelId(APP_USER_MODEL_ID);
}

let mainWindow: BrowserWindow | null = null;
let shellManager: ShellManager | null = null;
let tray: Tray | null = null;
let boundsSaveTimer: NodeJS.Timeout | null = null;
let isQuitting = false;
let closeToTrayEnabled = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function isVisibleOnAnyDisplay(bounds: WindowBounds): boolean {
  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') return false;
  const displays = screen.getAllDisplays();
  return displays.some((d) => {
    const wa = d.workArea;
    const overlapX = Math.min(bounds.x! + bounds.width, wa.x + wa.width) - Math.max(bounds.x!, wa.x);
    const overlapY = Math.min(bounds.y! + bounds.height, wa.y + wa.height) - Math.max(bounds.y!, wa.y);
    return overlapX >= 120 && overlapY >= 60;
  });
}

function captureAndSaveBounds(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const isMaximized = mainWindow.isMaximized();
  const rect = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
  saveWindowBounds({
    x: rect.x,
    y: rect.y,
    width: Math.max(940, rect.width),
    height: Math.max(580, rect.height),
    isMaximized,
  });
}

function scheduleSaveBounds(): void {
  if (boundsSaveTimer) clearTimeout(boundsSaveTimer);
  boundsSaveTimer = setTimeout(() => {
    boundsSaveTimer = null;
    captureAndSaveBounds();
  }, 250);
}

function resolveAppIconPath(): string | undefined {
  const candidates =
    process.platform === 'win32'
      ? [
          path.join(process.resourcesPath ?? '', 'icon.ico'),
          path.join(__dirname, '../build/icon.ico'),
          path.join(__dirname, '../build/icon.png'),
          path.join(__dirname, '../public/icon.png'),
        ]
      : [
          path.join(process.resourcesPath ?? '', 'icon.png'),
          path.join(__dirname, '../build/icon.png'),
          path.join(__dirname, '../public/icon.png'),
        ];

  return candidates.find((p) => p && fs.existsSync(p));
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu(): void {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: 'Show PowerShell Consolidator',
      click: () => showMainWindow(),
    },
    { type: 'separator' },
    {
      label: 'Keep running in tray on close',
      type: 'checkbox',
      checked: closeToTrayEnabled,
      click: (item) => {
        closeToTrayEnabled = item.checked;
        saveCloseToTray(closeToTrayEnabled);
        mainWindow?.webContents.send('app:close-to-tray-change', closeToTrayEnabled);
        updateTrayMenu();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  if (tray) return;
  const iconPath = resolveAppIconPath();
  let trayIcon = iconPath ? nativeImage.createFromPath(iconPath) : nativeImage.createEmpty();
  if (!trayIcon.isEmpty() && process.platform === 'win32') {
    trayIcon = trayIcon.resize({ width: 16, height: 16 });
  }
  tray = new Tray(trayIcon);
  tray.setToolTip(APP_NAME);
  tray.on('click', () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createMainWindow();
      return;
    }
    if (mainWindow.isVisible() && !mainWindow.isMinimized()) {
      mainWindow.hide();
    } else {
      showMainWindow();
    }
  });
  tray.on('double-click', () => showMainWindow());
  updateTrayMenu();
}

function findVsCodeExecutable(): string | null {
  try {
    const res = spawnSync('where', ['code.cmd'], { encoding: 'utf-8', windowsHide: true });
    if (res.status === 0 && res.stdout) {
      const codeCmd = res.stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find((line) => line && fs.existsSync(line));
      if (codeCmd) {
        // Resolve <install>/bin/code.cmd -> <install>/Code.exe so we can spawn without shell: true
        const codeExe = path.resolve(path.dirname(codeCmd), '..', 'Code.exe');
        if (fs.existsSync(codeExe)) return codeExe;
      }
    }
    const localAppData = process.env.LOCALAPPDATA ?? '';
    const candidates = [
      path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Microsoft VS Code', 'Code.exe'),
    ];
    return candidates.find((p) => p && fs.existsSync(p)) ?? null;
  } catch {
    return null;
  }
}

function createMainWindow(): void {
  Menu.setApplicationMenu(null);

  const iconPath = resolveAppIconPath();
  const appIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;
  const hasValidIcon = Boolean(appIcon && !appIcon.isEmpty());

  if (process.platform === 'darwin' && hasValidIcon && appIcon) {
    app.dock?.setIcon(appIcon);
  }

  const savedBounds = loadPersistedState().windowBounds;
  const hasVisiblePos = savedBounds ? isVisibleOnAnyDisplay(savedBounds) : false;

  mainWindow = new BrowserWindow({
    title: APP_NAME,
    width: savedBounds?.width ?? 1380,
    height: savedBounds?.height ?? 860,
    ...(hasVisiblePos && savedBounds ? { x: savedBounds.x, y: savedBounds.y } : {}),
    minWidth: 940,
    minHeight: 580,
    frame: false,
    backgroundColor: '#111113',
    icon: hasValidIcon ? appIcon : undefined,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (hasValidIcon && appIcon && process.platform !== 'darwin') {
    mainWindow.setIcon(appIcon);
  }

  mainWindow.once('ready-to-show', () => {
    if (savedBounds?.isMaximized) {
      mainWindow?.maximize();
    }
    mainWindow?.show();
  });

  mainWindow.on('resize', scheduleSaveBounds);
  mainWindow.on('move', scheduleSaveBounds);

  mainWindow.on('maximize', () => {
    scheduleSaveBounds();
    mainWindow?.webContents.send('window:maximized-change', true);
  });

  mainWindow.on('unmaximize', () => {
    scheduleSaveBounds();
    mainWindow?.webContents.send('window:maximized-change', false);
  });

  mainWindow.on('close', (event) => {
    if (boundsSaveTimer) {
      clearTimeout(boundsSaveTimer);
      boundsSaveTimer = null;
    }
    captureAndSaveBounds();

    if (!isQuitting && closeToTrayEnabled) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

function registerIpcHandlers(): void {
  shellManager = new ShellManager(
    (sessionId, data) => {
      mainWindow?.webContents.send('shell:data', { sessionId, data });
    },
    (sessionId, code, signal) => {
      mainWindow?.webContents.send('shell:exit', { sessionId, code, signal });
    }
  );

  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });

  ipcMain.handle('window:maximizeToggle', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });

  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });

  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false;
  });

  ipcMain.handle('projects:load', () => {
    return loadPersistedState();
  });

  ipcMain.handle('projects:save', (_event, state: PersistedState) => {
    savePersistedState(state);
  });

  ipcMain.handle('projects:pickFolders', async () => {
    if (!mainWindow) return [];
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Add Project Folder(s)',
      properties: ['openDirectory', 'multiSelections'],
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle('projects:inspect', (_event, folderPath: string) => {
    return inspectProjectFolder(folderPath);
  });

  ipcMain.handle('app:getCloseToTray', () => closeToTrayEnabled);

  ipcMain.handle('app:setCloseToTray', (_event, enabled: boolean) => {
    closeToTrayEnabled = Boolean(enabled);
    saveCloseToTray(closeToTrayEnabled);
    updateTrayMenu();
    mainWindow?.webContents.send('app:close-to-tray-change', closeToTrayEnabled);
  });

  ipcMain.handle('projects:openInExplorer', async (_event, folderPath: string) => {
    await shell.openPath(folderPath);
  });

  ipcMain.handle('projects:openInEditor', async (_event, folderPath: string) => {
    if (!fs.existsSync(folderPath)) {
      return { ok: false, error: 'Folder does not exist.' };
    }
    const codeExe = findVsCodeExecutable();
    if (!codeExe) {
      return { ok: false, error: 'VS Code (Code.exe) was not found.' };
    }
    try {
      const child = spawn(codeExe, [folderPath], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.unref();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to launch VS Code.' };
    }
  });

  ipcMain.handle('shell:detect', () => {
    return detectAvailableShells();
  });

  ipcMain.handle(
    'shell:create',
    (
      _event,
      params: {
        sessionId: string;
        projectId: string;
        cwd: string;
        shellType: ShellType;
        cols?: number;
        rows?: number;
      }
    ) => {
      if (!shellManager) throw new Error('ShellManager not initialized');
      return shellManager.createSession(params);
    }
  );

  ipcMain.handle('shell:write', (_event, sessionId: string, data: string) => {
    shellManager?.writeRaw(sessionId, data);
  });

  ipcMain.handle('shell:executeLine', (_event, sessionId: string, command: string) => {
    shellManager?.executeLine(sessionId, command);
  });

  ipcMain.handle('shell:resize', (_event, sessionId: string, cols: number, rows: number) => {
    shellManager?.resize(sessionId, cols, rows);
  });

  ipcMain.handle('shell:interrupt', (_event, sessionId: string) => {
    shellManager?.interrupt(sessionId);
  });

  ipcMain.handle('shell:kill', (_event, sessionId: string) => {
    shellManager?.killSession(sessionId);
  });
}

app.on('second-instance', () => {
  showMainWindow();
});

app.whenReady().then(() => {
  if (!gotLock) return;
  closeToTrayEnabled = Boolean(loadPersistedState().closeToTray);
  registerIpcHandlers();
  createMainWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    } else {
      showMainWindow();
    }
  });
});

app.on('before-quit', () => {
  isQuitting = true;
  shellManager?.killAll();
});

app.on('window-all-closed', () => {
  if (closeToTrayEnabled && !isQuitting) return;
  shellManager?.killAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
