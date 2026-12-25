import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PersistedState, ProjectMeta, SavedTab, ShellType, WindowBounds } from '../src/types';

const STORE_FILENAME = 'consolidator-workspace.json';

function getStorePath(): string {
  return path.join(app.getPath('userData'), STORE_FILENAME);
}

function sanitizeBounds(raw: unknown): WindowBounds | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const width = typeof obj.width === 'number' && Number.isFinite(obj.width) ? Math.round(obj.width) : 1380;
  const height = typeof obj.height === 'number' && Number.isFinite(obj.height) ? Math.round(obj.height) : 860;
  const bounds: WindowBounds = {
    width: Math.max(940, width),
    height: Math.max(580, height),
    isMaximized: Boolean(obj.isMaximized),
  };
  if (typeof obj.x === 'number' && Number.isFinite(obj.x)) bounds.x = Math.round(obj.x);
  if (typeof obj.y === 'number' && Number.isFinite(obj.y)) bounds.y = Math.round(obj.y);
  return bounds;
}

function sanitizeSavedTabs(raw: unknown): Record<string, SavedTab[]> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, SavedTab[]> = {};
  for (const [projId, tabs] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(tabs)) continue;
    const cleaned: SavedTab[] = tabs
      .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
      .map((t) => ({
        title: typeof t.title === 'string' && t.title.trim() ? t.title.trim() : 'pwsh',
        shellType: (t.shellType === 'pwsh' ? 'pwsh' : 'powershell') as ShellType,
      }));
    if (cleaned.length > 0) out[projId] = cleaned;
  }
  return out;
}

function sanitizeIndexMap(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) out[k] = v;
  }
  return out;
}

function sanitizeNullableIndexMap(raw: unknown): Record<string, number | null> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number | null> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === null) out[k] = null;
    else if (typeof v === 'number' && Number.isInteger(v) && v >= 0) out[k] = v;
  }
  return out;
}

export function loadPersistedState(): PersistedState {
  const storePath = getStorePath();
  try {
    if (!fs.existsSync(storePath)) {
      return {
        projects: [],
        activeProjectId: null,
        defaultShell: 'powershell',
      };
    }
    const raw = fs.readFileSync(storePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      activeProjectId: typeof parsed.activeProjectId === 'string' ? parsed.activeProjectId : null,
      defaultShell: parsed.defaultShell === 'pwsh' ? 'pwsh' : 'powershell',
      windowBounds: sanitizeBounds(parsed.windowBounds),
      sidebarOpen: typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : undefined,
      drawerOpen: typeof parsed.drawerOpen === 'boolean' ? parsed.drawerOpen : undefined,
      terminalFontSize:
        typeof parsed.terminalFontSize === 'number' && Number.isFinite(parsed.terminalFontSize)
          ? Math.max(10, Math.min(24, Math.round(parsed.terminalFontSize)))
          : undefined,
      closeToTray: typeof parsed.closeToTray === 'boolean' ? parsed.closeToTray : undefined,
      savedTabsByProject: sanitizeSavedTabs(parsed.savedTabsByProject),
      activeTabIndexByProject: sanitizeIndexMap(parsed.activeTabIndexByProject),
      splitTabIndexByProject: sanitizeNullableIndexMap(parsed.splitTabIndexByProject),
    };
  } catch {
    return {
      projects: [],
      activeProjectId: null,
      defaultShell: 'powershell',
    };
  }
}

export function savePersistedState(state: PersistedState): void {
  const storePath = getStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const existing = loadPersistedState();
  const merged: PersistedState = {
    ...state,
    // Main process owns windowBounds and closeToTray to avoid race conditions
    windowBounds: state.windowBounds ?? existing.windowBounds,
    closeToTray: state.closeToTray ?? existing.closeToTray,
  };
  fs.writeFileSync(storePath, JSON.stringify(merged, null, 2), 'utf-8');
}

export function saveCloseToTray(enabled: boolean): void {
  const storePath = getStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const existing = loadPersistedState();
  const merged: PersistedState = {
    ...existing,
    closeToTray: Boolean(enabled),
  };
  fs.writeFileSync(storePath, JSON.stringify(merged, null, 2), 'utf-8');
}

export function saveWindowBounds(bounds: WindowBounds): void {
  const storePath = getStorePath();
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const existing = loadPersistedState();
  const merged: PersistedState = {
    ...existing,
    windowBounds: sanitizeBounds(bounds),
  };
  fs.writeFileSync(storePath, JSON.stringify(merged, null, 2), 'utf-8');
}

function detectGitBranch(folderPath: string): string | null {
  try {
    const gitPath = path.join(folderPath, '.git');
    if (!fs.existsSync(gitPath)) return null;

    let headFile = path.join(gitPath, 'HEAD');
    const stat = fs.statSync(gitPath);
    if (stat.isFile()) {
      const content = fs.readFileSync(gitPath, 'utf-8').trim();
      const match = content.match(/^gitdir:\s*(.+)$/i);
      if (match) {
        const resolved = path.resolve(folderPath, match[1].trim());
        headFile = path.join(resolved, 'HEAD');
      }
    }

    if (!fs.existsSync(headFile)) return null;
    const head = fs.readFileSync(headFile, 'utf-8').trim();
    const refMatch = head.match(/^ref:\s*refs\/heads\/(.+)$/);
    if (refMatch) return refMatch[1];
    return head.slice(0, 8);
  } catch {
    return null;
  }
}

export function inspectProjectFolder(folderPath: string): ProjectMeta {
  const exists = fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory();
  if (!exists) {
    return {
      exists: false,
      gitBranch: null,
      npmScripts: {},
      hasDotnet: false,
      hasPython: false,
    };
  }

  let npmScripts: Record<string, string> = {};
  try {
    const pkgPath = path.join(folderPath, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
      if (pkg && typeof pkg.scripts === 'object' && pkg.scripts !== null) {
        npmScripts = Object.fromEntries(
          Object.entries(pkg.scripts).filter(
            ([k, v]) => typeof k === 'string' && typeof v === 'string'
          ) as [string, string][]
        );
      }
    }
  } catch {
    npmScripts = {};
  }

  let hasDotnet = false;
  let hasPython = false;
  let venvDir: string | null = null;
  try {
    const entries = fs.readdirSync(folderPath);
    hasDotnet = entries.some((f) => f.endsWith('.sln') || f.endsWith('.csproj'));
    hasPython = entries.some(
      (f) => f === 'pyproject.toml' || f === 'requirements.txt' || f.endsWith('.py')
    );
    if (fs.existsSync(path.join(folderPath, '.venv', 'Scripts', 'Activate.ps1'))) {
      venvDir = '.venv';
    } else if (fs.existsSync(path.join(folderPath, 'venv', 'Scripts', 'Activate.ps1'))) {
      venvDir = 'venv';
    }
  } catch {
    // ignore permission errors
  }

  return {
    exists: true,
    gitBranch: detectGitBranch(folderPath),
    npmScripts,
    hasDotnet,
    hasPython,
    hasVenv: Boolean(venvDir),
    venvDir,
  };
}
