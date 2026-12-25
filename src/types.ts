export type ShellType = 'pwsh' | 'powershell';
export type ShellEngine = 'pty' | 'pipe';
export type SessionStatus = 'starting' | 'running' | 'exited' | 'error';

export interface DetectedShell {
  id: ShellType;
  label: string;
  executable: string;
  available: boolean;
}

export interface PinnedCommand {
  id: string;
  label: string;
  command: string;
}

export interface ProjectEntry {
  id: string;
  name: string;
  path: string;
  preferredShell: ShellType;
  pinnedCommands: PinnedCommand[];
  addedAt: string;
}

export interface ProjectMeta {
  exists: boolean;
  gitBranch: string | null;
  npmScripts: Record<string, string>;
  hasDotnet: boolean;
  hasPython: boolean;
  hasVenv?: boolean;
  venvDir?: string | null;
}

export interface ShellSessionInfo {
  sessionId: string;
  projectId: string;
  title: string;
  shellType: ShellType;
  engine: ShellEngine;
  pid: number | null;
  status: SessionStatus;
  cwd: string;
}

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
  isMaximized: boolean;
}

export interface SavedTab {
  title: string;
  shellType: ShellType;
}

export interface PersistedState {
  projects: ProjectEntry[];
  activeProjectId: string | null;
  defaultShell: ShellType;
  windowBounds?: WindowBounds;
  sidebarOpen?: boolean;
  drawerOpen?: boolean;
  terminalFontSize?: number;
  closeToTray?: boolean;
  savedTabsByProject?: Record<string, SavedTab[]>;
  activeTabIndexByProject?: Record<string, number>;
  splitTabIndexByProject?: Record<string, number | null>;
}

export interface ConsolidatorAPI {
  app: {
    getCloseToTray: () => Promise<boolean>;
    setCloseToTray: (enabled: boolean) => Promise<void>;
    onCloseToTrayChange: (cb: (enabled: boolean) => void) => () => void;
  };
  window: {
    minimize: () => Promise<void>;
    maximizeToggle: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
    onMaximizedChange: (cb: (maximized: boolean) => void) => () => void;
  };
  projects: {
    load: () => Promise<PersistedState>;
    save: (state: PersistedState) => Promise<void>;
    pickFolders: () => Promise<string[]>;
    inspect: (folderPath: string) => Promise<ProjectMeta>;
    openInExplorer: (folderPath: string) => Promise<void>;
    openInEditor: (folderPath: string) => Promise<{ ok: boolean; error?: string }>;
  };
  shell: {
    detect: () => Promise<DetectedShell[]>;
    create: (params: {
      sessionId: string;
      projectId: string;
      cwd: string;
      shellType: ShellType;
      cols?: number;
      rows?: number;
    }) => Promise<ShellSessionInfo>;
    write: (sessionId: string, data: string) => Promise<void>;
    executeLine: (sessionId: string, command: string) => Promise<void>;
    resize: (sessionId: string, cols: number, rows: number) => Promise<void>;
    interrupt: (sessionId: string) => Promise<void>;
    kill: (sessionId: string) => Promise<void>;
    onData: (cb: (payload: { sessionId: string; data: string }) => void) => () => void;
    onExit: (
      cb: (payload: { sessionId: string; code: number | null; signal: string | null }) => void
    ) => () => void;
  };
}

declare global {
  interface Window {
    consolidator: ConsolidatorAPI;
  }
}
