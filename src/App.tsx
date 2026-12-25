import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { ProjectSidebar } from './components/ProjectSidebar';
import { TerminalWorkspace } from './components/TerminalWorkspace';
import { ProjectDrawer } from './components/ProjectDrawer';
import { StatusBar } from './components/StatusBar';
import { CommandPalette } from './components/CommandPalette';
import { BrandMarkIcon } from './components/Icons';
import type { TerminalPaneHandle } from './components/TerminalPane';
import type {
  DetectedShell,
  PinnedCommand,
  ProjectEntry,
  ProjectMeta,
  ShellSessionInfo,
  ShellType,
} from './types';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function basename(folderPath: string): string {
  const cleaned = folderPath.replace(/[\\/]+$/, '');
  const parts = cleaned.split(/[\\/]/);
  return parts[parts.length - 1] || folderPath;
}

export const App: React.FC = () => {
  const [projects, setProjects] = useState<ProjectEntry[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [defaultShell, setDefaultShell] = useState<ShellType>('powershell');
  const [detectedShells, setDetectedShells] = useState<DetectedShell[]>([]);
  const [projectMetaMap, setProjectMetaMap] = useState<Record<string, ProjectMeta>>({});
  const [sessions, setSessions] = useState<ShellSessionInfo[]>([]);
  const [activeSessionIdByProject, setActiveSessionIdByProject] = useState<Record<string, string>>(
    {}
  );
  const [unreadByProject, setUnreadByProject] = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const paneHandlesRef = useRef<Map<string, TerminalPaneHandle>>(new Map());
  const activeProjectIdRef = useRef<string | null>(null);
  const sessionsRef = useRef<ShellSessionInfo[]>([]);

  activeProjectIdRef.current = activeProjectId;
  sessionsRef.current = sessions;

  const inspectProject = useCallback(async (project: ProjectEntry) => {
    const meta = await window.consolidator.projects.inspect(project.path);
    setProjectMetaMap((prev) => ({ ...prev, [project.id]: meta }));
  }, []);

  const createSessionForProject = useCallback(
    async (project: ProjectEntry, shellType?: ShellType) => {
      const existingCount = sessionsRef.current.filter((s) => s.projectId === project.id).length;
      const sessionId = makeId('sh');
      const chosenShell = shellType ?? project.preferredShell ?? defaultShell;

      const created = await window.consolidator.shell.create({
        sessionId,
        projectId: project.id,
        cwd: project.path,
        shellType: chosenShell,
      });

      const titledSession: ShellSessionInfo = {
        ...created,
        title: `pwsh ${existingCount + 1}`,
      };

      setSessions((prev) => [...prev, titledSession]);
      setActiveSessionIdByProject((prev) => ({
        ...prev,
        [project.id]: titledSession.sessionId,
      }));
      return titledSession;
    },
    [defaultShell]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [shells, saved] = await Promise.all([
        window.consolidator.shell.detect(),
        window.consolidator.projects.load(),
      ]);
      if (!mounted) return;

      setDetectedShells(shells);
      const bestShell: ShellType = shells.find((s) => s.id === 'pwsh' && s.available)
        ? 'pwsh'
        : 'powershell';
      setDefaultShell(saved.defaultShell || bestShell);
      setProjects(saved.projects);

      const initialActive =
        saved.activeProjectId && saved.projects.some((p) => p.id === saved.activeProjectId)
          ? saved.activeProjectId
          : saved.projects[0]?.id ?? null;
      setActiveProjectId(initialActive);
      setHydrated(true);

      await Promise.all(saved.projects.map((p) => inspectProject(p)));

      const activeProj = saved.projects.find((p) => p.id === initialActive);
      if (activeProj) {
        await createSessionForProject(activeProj);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void window.consolidator.projects.save({
      projects,
      activeProjectId,
      defaultShell,
    });
  }, [projects, activeProjectId, defaultShell, hydrated]);

  const handleAddProjects = useCallback(async () => {
    const picked = await window.consolidator.projects.pickFolders();
    if (picked.length === 0) return;

    const preferred: ShellType = detectedShells.find((s) => s.id === 'pwsh' && s.available)
      ? 'pwsh'
      : 'powershell';

    const newProjects: ProjectEntry[] = [];
    for (const folderPath of picked) {
      const exists = projects.some(
        (p) => p.path.toLowerCase() === folderPath.toLowerCase()
      );
      if (exists) continue;
      newProjects.push({
        id: makeId('proj'),
        name: basename(folderPath),
        path: folderPath,
        preferredShell: preferred,
        pinnedCommands: [],
        addedAt: new Date().toISOString(),
      });
    }

    if (newProjects.length === 0) {
      const existing = projects.find(
        (p) => p.path.toLowerCase() === picked[0].toLowerCase()
      );
      if (existing) setActiveProjectId(existing.id);
      return;
    }

    setProjects((prev) => [...prev, ...newProjects]);
    const firstNew = newProjects[0];
    setActiveProjectId(firstNew.id);

    for (const proj of newProjects) {
      void inspectProject(proj);
    }
    await createSessionForProject(firstNew, firstNew.preferredShell);
  }, [projects, detectedShells, inspectProject, createSessionForProject]);

  const handleSelectProject = useCallback(
    async (projectId: string) => {
      setActiveProjectId(projectId);
      setUnreadByProject((prev) => ({ ...prev, [projectId]: false }));

      const proj = projects.find((p) => p.id === projectId);
      if (!proj) return;

      const hasSession = sessionsRef.current.some((s) => s.projectId === projectId);
      if (!hasSession) {
        await createSessionForProject(proj);
      }
    },
    [projects, createSessionForProject]
  );

  const handleRemoveProject = useCallback(async (projectId: string) => {
    const projSessions = sessionsRef.current.filter((s) => s.projectId === projectId);
    for (const s of projSessions) {
      await window.consolidator.shell.kill(s.sessionId);
    }
    setSessions((prev) => prev.filter((s) => s.projectId !== projectId));
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== projectId);
      if (activeProjectIdRef.current === projectId) {
        setActiveProjectId(next[0]?.id ?? null);
      }
      return next;
    });
  }, []);

  const handleCloseSession = useCallback(async (sessionId: string) => {
    await window.consolidator.shell.kill(sessionId);
    setSessions((prev) => {
      const target = prev.find((s) => s.sessionId === sessionId);
      const next = prev.filter((s) => s.sessionId !== sessionId);
      if (target) {
        const remainingForProj = next.filter((s) => s.projectId === target.projectId);
        setActiveSessionIdByProject((map) => ({
          ...map,
          [target.projectId]: remainingForProj[0]?.sessionId ?? '',
        }));
      }
      return next;
    });
  }, []);

  const handleRestartSession = useCallback(async (sessionId: string) => {
    const target = sessionsRef.current.find((s) => s.sessionId === sessionId);
    if (!target) return;
    paneHandlesRef.current.get(sessionId)?.clear();
    const recreated = await window.consolidator.shell.create({
      sessionId: target.sessionId,
      projectId: target.projectId,
      cwd: target.cwd,
      shellType: target.shellType,
    });
    setSessions((prev) =>
      prev.map((s) => (s.sessionId === sessionId ? { ...recreated, title: s.title } : s))
    );
  }, []);

  const handleRenameSession = useCallback((sessionId: string, newTitle: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.sessionId === sessionId ? { ...s, title: newTitle } : s))
    );
  }, []);

  const handleRegisterHandle = useCallback(
    (sessionId: string, handle: TerminalPaneHandle | null) => {
      if (handle) paneHandlesRef.current.set(sessionId, handle);
      else paneHandlesRef.current.delete(sessionId);
    },
    []
  );

  const handleOutputActivity = useCallback((sessionId: string) => {
    const sess = sessionsRef.current.find((s) => s.sessionId === sessionId);
    if (!sess) return;
    if (sess.projectId !== activeProjectIdRef.current) {
      setUnreadByProject((prev) =>
        prev[sess.projectId] ? prev : { ...prev, [sess.projectId]: true }
      );
    }
  }, []);

  const handleChangeProjectShell = useCallback((projectId: string, shellType: ShellType) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, preferredShell: shellType } : p))
    );
  }, []);

  const handleAddPinnedCommand = useCallback(
    (projectId: string, cmd: Omit<PinnedCommand, 'id'>) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                pinnedCommands: [...p.pinnedCommands, { ...cmd, id: makeId('cmd') }],
              }
            : p
        )
      );
    },
    []
  );

  const handleRemovePinnedCommand = useCallback((projectId: string, cmdId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              pinnedCommands: p.pinnedCommands.filter((c) => c.id !== cmdId),
            }
          : p
      )
    );
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const activeSession = useMemo(() => {
    if (!activeProject) return null;
    const activeId = activeSessionIdByProject[activeProject.id];
    return (
      sessions.find((s) => s.sessionId === activeId) ??
      sessions.find((s) => s.projectId === activeProject.id) ??
      null
    );
  }, [activeProject, activeSessionIdByProject, sessions]);

  const handleRunCommandInActive = useCallback(
    async (command: string) => {
      if (!activeProject) return;
      let targetSession = activeSession;
      if (!targetSession) {
        targetSession = await createSessionForProject(activeProject);
        setTimeout(() => {
          paneHandlesRef.current.get(targetSession!.sessionId)?.echoAndRun(command);
        }, 350);
        return;
      }
      paneHandlesRef.current.get(targetSession.sessionId)?.echoAndRun(command);
    },
    [activeProject, activeSession, createSessionForProject]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
      } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setDrawerOpen((v) => !v);
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleAddProjects();
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        if (activeProject) {
          void createSessionForProject(activeProject);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProject, handleAddProjects, createSessionForProject]);

  const shellCountByProject = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of sessions) {
      counts[s.projectId] = (counts[s.projectId] ?? 0) + 1;
    }
    return counts;
  }, [sessions]);

  return (
    <div className="app-shell">
      <TitleBar
        activeProject={activeProject}
        sidebarOpen={sidebarOpen}
        drawerOpen={drawerOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onOpenPalette={() => setPaletteOpen(true)}
      />

      <div className="workspace-body">
        <ProjectSidebar
          open={sidebarOpen}
          projects={projects}
          activeProjectId={activeProjectId}
          projectMetaMap={projectMetaMap}
          shellCountByProject={shellCountByProject}
          unreadByProject={unreadByProject}
          onSelectProject={(id) => void handleSelectProject(id)}
          onAddProjects={() => void handleAddProjects()}
          onNewShellForProject={(id) => {
            const proj = projects.find((p) => p.id === id);
            if (proj) {
              setActiveProjectId(proj.id);
              void createSessionForProject(proj);
            }
          }}
          onRemoveProject={(id) => void handleRemoveProject(id)}
        />

        {projects.length === 0 ? (
          <main className="terminal-stage">
            <div className="empty-state">
              <div className="empty-header">
                <BrandMarkIcon size={22} />
                <h1>PowerShell Consolidator</h1>
              </div>
              <p className="empty-desc">
                Open a project folder to start an isolated PowerShell session.
              </p>

              <button className="btn-primary lg" onClick={() => void handleAddProjects()}>
                <FolderPlus size={14} />
                <span>Open Project Folder</span>
              </button>

              <div className="shortcut-grid">
                <div className="shortcut-row">
                  <span>Add project folder</span>
                  <kbd className="kbd">Ctrl+Shift+O</kbd>
                </div>
                <div className="shortcut-row">
                  <span>Command palette</span>
                  <kbd className="kbd">Ctrl+K</kbd>
                </div>
                <div className="shortcut-row">
                  <span>New PowerShell tab</span>
                  <kbd className="kbd">Ctrl+Shift+N</kbd>
                </div>
                <div className="shortcut-row">
                  <span>Toggle runbook drawer</span>
                  <kbd className="kbd">Ctrl+J</kbd>
                </div>
              </div>
            </div>
          </main>
        ) : (
          <TerminalWorkspace
            activeProject={activeProject}
            allSessions={sessions}
            activeSessionIdByProject={activeSessionIdByProject}
            detectedShells={detectedShells}
            onSelectSession={(projectId, sessionId) =>
              setActiveSessionIdByProject((prev) => ({ ...prev, [projectId]: sessionId }))
            }
            onCreateSession={(projectId, shellType) => {
              const proj = projects.find((p) => p.id === projectId);
              if (proj) void createSessionForProject(proj, shellType);
            }}
            onCloseSession={(sessionId) => void handleCloseSession(sessionId)}
            onRestartSession={(sessionId) => void handleRestartSession(sessionId)}
            onRenameSession={handleRenameSession}
            onInterruptSession={(sessionId) =>
              void window.consolidator.shell.interrupt(sessionId)
            }
            onClearSession={(sessionId) => paneHandlesRef.current.get(sessionId)?.clear()}
            onRegisterHandle={handleRegisterHandle}
            onSearchSession={(sessionId, q, dir) =>
              paneHandlesRef.current.get(sessionId)?.search(q, dir)
            }
            onOutputActivity={handleOutputActivity}
            onChangeProjectShell={handleChangeProjectShell}
          />
        )}

        <ProjectDrawer
          open={drawerOpen}
          project={activeProject}
          meta={activeProject ? projectMetaMap[activeProject.id] : undefined}
          onRunCommand={(cmd) => void handleRunCommandInActive(cmd)}
          onAddPinnedCommand={handleAddPinnedCommand}
          onRemovePinnedCommand={handleRemovePinnedCommand}
          onRefreshMeta={(proj) => void inspectProject(proj)}
        />
      </div>

      <StatusBar
        activeProject={activeProject}
        meta={activeProject ? projectMetaMap[activeProject.id] : undefined}
        activeSession={activeSession}
        totalRunningShells={sessions.length}
      />

      <CommandPalette
        open={paletteOpen}
        projects={projects}
        activeProject={activeProject}
        activeMeta={activeProject ? projectMetaMap[activeProject.id] : undefined}
        onClose={() => setPaletteOpen(false)}
        onSelectProject={(id) => void handleSelectProject(id)}
        onAddProjects={() => void handleAddProjects()}
        onNewShell={() => {
          if (activeProject) void createSessionForProject(activeProject);
        }}
        onRunCommand={(cmd) => void handleRunCommandInActive(cmd)}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onRestartActive={() => {
          if (activeSession) void handleRestartSession(activeSession.sessionId);
        }}
      />
    </div>
  );
};
