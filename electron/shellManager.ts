import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { DetectedShell, ShellEngine, ShellSessionInfo, ShellType } from '../src/types';

interface PtyProcess {
  pid: number;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: (signal?: string) => void;
  onData: (cb: (data: string) => void) => void;
  onExit: (cb: (e: { exitCode: number; signal?: number }) => void) => void;
}

interface NodePtyModule {
  spawn: (
    file: string,
    args: string[],
    options: {
      name?: string;
      cols?: number;
      rows?: number;
      cwd?: string;
      env?: Record<string, string>;
    }
  ) => PtyProcess;
}

interface ManagedSession {
  info: ShellSessionInfo;
  engine: ShellEngine;
  pty?: PtyProcess;
  proc?: ChildProcessWithoutNullStreams;
}

function tryLoadNodePty(): NodePtyModule | null {
  const candidates: string[] = [];
  if (__dirname.includes('app.asar') && process.resourcesPath) {
    // Load directly from app.asar.unpacked so node-pty's worker & ConPTY DLL paths resolve outside asar
    candidates.push(
      path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'node-pty')
    );
  }
  candidates.push('node-pty');

  for (const modPath of candidates) {
    try {
      // Dynamic require so missing native addon never breaks startup
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(modPath) as NodePtyModule;
      if (mod && typeof mod.spawn === 'function') {
        return mod;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

function commandExistsOnPath(exe: string): string | null {
  try {
    const checker = process.platform === 'win32' ? 'where' : 'which';
    const res = spawnSync(checker, [exe], { encoding: 'utf-8', windowsHide: true });
    if (res.status === 0 && res.stdout) {
      const firstLine = res.stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(Boolean);
      if (firstLine && fs.existsSync(firstLine)) {
        return firstLine;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function detectAvailableShells(): DetectedShell[] {
  const pwshPath = commandExistsOnPath('pwsh.exe') ?? commandExistsOnPath('pwsh');
  const winPsPath =
    commandExistsOnPath('powershell.exe') ??
    (process.platform === 'win32'
      ? 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
      : null);

  return [
    {
      id: 'pwsh',
      label: 'PowerShell 7 (pwsh)',
      executable: pwshPath ?? 'pwsh.exe',
      available: Boolean(pwshPath),
    },
    {
      id: 'powershell',
      label: 'Windows PowerShell 5.1',
      executable: winPsPath ?? 'powershell.exe',
      available: Boolean(winPsPath && fs.existsSync(winPsPath)),
    },
  ];
}

export class ShellManager {
  private sessions = new Map<string, ManagedSession>();
  private nodePty: NodePtyModule | null;
  private onDataCallback: (sessionId: string, data: string) => void;
  private onExitCallback: (
    sessionId: string,
    code: number | null,
    signal: string | null
  ) => void;

  constructor(
    onData: (sessionId: string, data: string) => void,
    onExit: (sessionId: string, code: number | null, signal: string | null) => void
  ) {
    this.nodePty = tryLoadNodePty();
    this.onDataCallback = onData;
    this.onExitCallback = onExit;
  }

  private resolveExecutable(shellType: ShellType): string {
    const detected = detectAvailableShells();
    const preferred = detected.find((s) => s.id === shellType && s.available);
    if (preferred) return preferred.executable;
    const fallback = detected.find((s) => s.available);
    if (fallback) return fallback.executable;
    return process.platform === 'win32' ? 'powershell.exe' : 'pwsh';
  }

  createSession(params: {
    sessionId: string;
    projectId: string;
    cwd: string;
    shellType: ShellType;
    cols?: number;
    rows?: number;
  }): ShellSessionInfo {
    this.killSession(params.sessionId);

    const executable = this.resolveExecutable(params.shellType);
    const validCwd = fs.existsSync(params.cwd) ? params.cwd : process.cwd();
    const cols = params.cols ?? 120;
    const rows = params.rows ?? 30;

    if (this.nodePty) {
      try {
        const ptyProc = this.nodePty.spawn(executable, ['-NoLogo'], {
          name: 'xterm-256color',
          cols,
          rows,
          cwd: validCwd,
          env: {
            ...(process.env as Record<string, string>),
            TERM: 'xterm-256color',
            COLORTERM: 'truecolor',
          },
        });

        const info: ShellSessionInfo = {
          sessionId: params.sessionId,
          projectId: params.projectId,
          title: params.shellType === 'pwsh' ? 'PowerShell 7' : 'PowerShell',
          shellType: params.shellType,
          engine: 'pty',
          pid: ptyProc.pid ?? null,
          status: 'running',
          cwd: validCwd,
        };

        const managed: ManagedSession = { info, engine: 'pty', pty: ptyProc };
        this.sessions.set(params.sessionId, managed);

        ptyProc.onData((data) => {
          this.onDataCallback(params.sessionId, data);
        });

        ptyProc.onExit(({ exitCode, signal }) => {
          managed.info.status = 'exited';
          this.sessions.delete(params.sessionId);
          this.onExitCallback(
            params.sessionId,
            exitCode ?? null,
            signal !== undefined ? String(signal) : null
          );
        });

        return info;
      } catch {
        // Fall through to zero-dependency PowerShell pipe engine
      }
    }

    // Zero-dependency PowerShell pipe engine (works out of the box without node-gyp)
    const proc = spawn(
      executable,
      ['-NoLogo', '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', '-'],
      {
        cwd: validCwd,
        windowsHide: true,
        env: {
          ...process.env,
          FORCE_COLOR: '1',
          CLICOLOR_FORCE: '1',
          TERM: 'xterm-256color',
        },
      }
    );

    const info: ShellSessionInfo = {
      sessionId: params.sessionId,
      projectId: params.projectId,
      title: params.shellType === 'pwsh' ? 'PowerShell 7' : 'PowerShell',
      shellType: params.shellType,
      engine: 'pipe',
      pid: proc.pid ?? null,
      status: 'running',
      cwd: validCwd,
    };

    const managed: ManagedSession = { info, engine: 'pipe', proc };
    this.sessions.set(params.sessionId, managed);

    proc.stdout.setEncoding('utf-8');
    proc.stderr.setEncoding('utf-8');

    proc.stdout.on('data', (chunk: string) => {
      const normalized = chunk.replace(/\r?\n/g, '\r\n');
      this.onDataCallback(params.sessionId, normalized);
    });

    proc.stderr.on('data', (chunk: string) => {
      const normalized = chunk.replace(/\r?\n/g, '\r\n');
      this.onDataCallback(params.sessionId, `\x1b[38;5;203m${normalized}\x1b[0m`);
    });

    proc.on('exit', (code, signal) => {
      managed.info.status = 'exited';
      this.sessions.delete(params.sessionId);
      this.onExitCallback(params.sessionId, code, signal);
    });

    proc.on('error', (err) => {
      managed.info.status = 'error';
      this.onDataCallback(
        params.sessionId,
        `\r\n\x1b[31m[PowerShell launch error] ${err.message}\x1b[0m\r\n`
      );
    });

    const initScript = [
      '[Console]::InputEncoding = [System.Text.Encoding]::UTF8',
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
      '$OutputEncoding = [System.Text.Encoding]::UTF8',
      'if ($PSVersionTable.PSVersion.Major -ge 7) { $PSStyle.OutputRendering = "Ansi" }',
      'function global:__pc_prompt { $e = [char]27; $p = (Get-Location).Path; [Console]::Write("$e[36mPS$e[0m $e[38;5;222m$p$e[0m$e[90m>$e[0m ") }',
      '__pc_prompt',
    ].join('; ');

    proc.stdin.write(`${initScript}\r\n`);

    return info;
  }

  writeRaw(sessionId: string, data: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    if (session.engine === 'pty' && session.pty) {
      session.pty.write(data);
    } else if (session.proc && !session.proc.killed && session.proc.stdin.writable) {
      session.proc.stdin.write(data);
    }
  }

  executeLine(sessionId: string, command: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    if (session.engine === 'pty' && session.pty) {
      session.pty.write(`${command}\r`);
      return;
    }

    if (session.proc && !session.proc.killed && session.proc.stdin.writable) {
      const trimmed = command.trim();
      if (!trimmed) {
        session.proc.stdin.write('__pc_prompt\r\n');
        return;
      }
      if (trimmed.toLowerCase() === 'cls' || trimmed.toLowerCase() === 'clear') {
        this.onDataCallback(sessionId, '\x1b[2J\x1b[3J\x1b[H');
        session.proc.stdin.write('__pc_prompt\r\n');
        return;
      }
      session.proc.stdin.write(`${command}\r\n__pc_prompt\r\n`);
    }
  }

  resize(sessionId: string, cols: number, rows: number): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    if (session.engine === 'pty' && session.pty) {
      session.pty.resize(Math.max(20, cols), Math.max(5, rows));
    }
  }

  interrupt(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    if (session.engine === 'pty' && session.pty) {
      session.pty.write('\x03');
      return;
    }

    if (session.proc?.pid && process.platform === 'win32') {
      const pid = session.proc.pid;
      spawn(
        'powershell.exe',
        [
          '-NoLogo',
          '-NoProfile',
          '-Command',
          `Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq ${pid} } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
        ],
        { windowsHide: true }
      );
      this.onDataCallback(sessionId, '\r\n\x1b[33m^C (stopped child processes)\x1b[0m\r\n');
      if (!session.proc.killed && session.proc.stdin.writable) {
        session.proc.stdin.write('__pc_prompt\r\n');
      }
    }
  }

  killSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);

    try {
      if (session.engine === 'pty' && session.pty) {
        session.pty.kill();
      } else if (session.proc) {
        const pid = session.proc.pid;
        if (pid && process.platform === 'win32') {
          spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
        } else {
          session.proc.kill('SIGKILL');
        }
      }
    } catch {
      // ignore already-terminated processes
    }
  }

  killAll(): void {
    for (const sessionId of Array.from(this.sessions.keys())) {
      this.killSession(sessionId);
    }
  }
}
