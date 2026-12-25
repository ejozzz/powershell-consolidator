import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { PersistedState, ProjectMeta } from '../src/types';

const STORE_FILENAME = 'consolidator-workspace.json';

function getStorePath(): string {
  return path.join(app.getPath('userData'), STORE_FILENAME);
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
  fs.writeFileSync(storePath, JSON.stringify(state, null, 2), 'utf-8');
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
  try {
    const entries = fs.readdirSync(folderPath);
    hasDotnet = entries.some((f) => f.endsWith('.sln') || f.endsWith('.csproj'));
    hasPython = entries.some(
      (f) => f === 'pyproject.toml' || f === 'requirements.txt' || f.endsWith('.py')
    );
  } catch {
    // ignore permission errors
  }

  return {
    exists: true,
    gitBranch: detectGitBranch(folderPath),
    npmScripts,
    hasDotnet,
    hasPython,
  };
}
