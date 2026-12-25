import { contextBridge, ipcRenderer } from 'electron';
import type { ConsolidatorAPI, PersistedState, ShellType } from '../src/types';

const api: ConsolidatorAPI = {
  app: {
    getCloseToTray: () => ipcRenderer.invoke('app:getCloseToTray'),
    setCloseToTray: (enabled: boolean) => ipcRenderer.invoke('app:setCloseToTray', enabled),
    onCloseToTrayChange: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, enabled: boolean) => cb(enabled);
      ipcRenderer.on('app:close-to-tray-change', listener);
      return () => ipcRenderer.removeListener('app:close-to-tray-change', listener);
    },
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximizeToggle: () => ipcRenderer.invoke('window:maximizeToggle'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    onMaximizedChange: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, maximized: boolean) => cb(maximized);
      ipcRenderer.on('window:maximized-change', listener);
      return () => ipcRenderer.removeListener('window:maximized-change', listener);
    },
  },
  projects: {
    load: () => ipcRenderer.invoke('projects:load'),
    save: (state: PersistedState) => ipcRenderer.invoke('projects:save', state),
    pickFolders: () => ipcRenderer.invoke('projects:pickFolders'),
    inspect: (folderPath: string) => ipcRenderer.invoke('projects:inspect', folderPath),
    openInExplorer: (folderPath: string) =>
      ipcRenderer.invoke('projects:openInExplorer', folderPath),
    openInEditor: (folderPath: string) =>
      ipcRenderer.invoke('projects:openInEditor', folderPath),
  },
  shell: {
    detect: () => ipcRenderer.invoke('shell:detect'),
    create: (params: {
      sessionId: string;
      projectId: string;
      cwd: string;
      shellType: ShellType;
      cols?: number;
      rows?: number;
    }) => ipcRenderer.invoke('shell:create', params),
    write: (sessionId: string, data: string) => ipcRenderer.invoke('shell:write', sessionId, data),
    executeLine: (sessionId: string, command: string) =>
      ipcRenderer.invoke('shell:executeLine', sessionId, command),
    resize: (sessionId: string, cols: number, rows: number) =>
      ipcRenderer.invoke('shell:resize', sessionId, cols, rows),
    interrupt: (sessionId: string) => ipcRenderer.invoke('shell:interrupt', sessionId),
    kill: (sessionId: string) => ipcRenderer.invoke('shell:kill', sessionId),
    onData: (cb) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: { sessionId: string; data: string }
      ) => cb(payload);
      ipcRenderer.on('shell:data', listener);
      return () => ipcRenderer.removeListener('shell:data', listener);
    },
    onExit: (cb) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        payload: { sessionId: string; code: number | null; signal: string | null }
      ) => cb(payload);
      ipcRenderer.on('shell:exit', listener);
      return () => ipcRenderer.removeListener('shell:exit', listener);
    },
  },
};

contextBridge.exposeInMainWorld('consolidator', api);
