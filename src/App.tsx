import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { TitleBar } from './components/TitleBar';
import { ProjectSidebar } from './components/ProjectSidebar';
import { TerminalWorkspace } from './components/TerminalWorkspace';
import { ProjectDrawer } from './components/ProjectDrawer';
import { StatusBar } from './components/StatusBar';
import { CommandPalette } from './components/CommandPalette';
import { BroadcastModal, type BroadcastResult } from './components/BroadcastModal';
import { BrandMarkIcon } from './components/Icons';
import type { TerminalPaneHandle } from './components/TerminalPane';
import type {
  DetectedShell,
  PinnedCommand,
  ProjectEntry,
  ProjectMeta,
  SavedTab,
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
  const [splitSessionIdByProject, setSplitSessionIdByProject] = useState<
    Record<string, string | null>
  >({});
  const [focusedPaneByProject, setFocusedPaneByProject] = useState<
    Record<string, 'left' | 'right'>
  >({});
  const [unreadByProject, setUnreadByProject] = useState<Record<string, boolean>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [fontSize, setFontSize] = useState(13);
  const [hydrated, setHydrated] = useState(false);

  const paneHandlesRef = useRef<Map<string, TerminalPaneHandle>>(new Map());
  const activeProjectIdRef = useRef<string | null>(null);
  const sessionsRef = useRef<ShellSessionInfo[]>([]);
  const restoredProjectsRef = useRef<Set<string>>(new Set());
  const savedTabsCacheRef = useRef<Record<string, SavedTab[]>>({});
  const savedActiveIdxCacheRef = useRef<Record<string, number>>({});
  const savedSplitIdxCacheRef = useRef<Record<string, number | null>>({});

  activeProjectIdRef.current = activeProjectId;
  sessionsRef.current = sessions;

  const inspectProject = useCallback(async (project: ProjectEntry) => {
    const meta = await window.consolidator.projects.inspect(project.path);
    setProjectMetaMap((prev) => ({ ...prev, [project.id]: meta }));
  }, []);

  const createSessionForProject = useCallback(
    async (
      project: ProjectEntry,
      shellType?: ShellType,
      options?: { title?: string; activate?: boolean }
    ) => {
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
        title: options?.title ?? `pwsh ${existingCount + 1}`,
      };

      setSessions((prev) => [...prev, titledSession]);
      if (options?.activate !== false) {
        setActiveSessionIdByProject((prev) => ({
          ...prev,
          [project.id]: titledSession.sessionId,
        }));
      }
      return titledSession;
    },
    [defaultShell]
  );

  const ensureProjectSessions = useCallback(
    async (project: ProjectEntry) => {
      const existing = sessionsRef.current.filter((s) => s.projectId === project.id);
      if (existing.length > 0) return existing[0];

      const savedTabs = !restoredProjectsRef.current.has(project.id)
        ? savedTabsCacheRef.current[project.id]
        : undefined;
      restoredProjectsRef.current.add(project.id);

      if (savedTabs && savedTabs.length > 0) {
        const createdList: ShellSessionInfo[] = [];
        for (const tab of savedTabs) {
          const created = await createSessionForProject(project, tab.shellType, {
            title: tab.title,
            activate: false,
          });
          createdList.push(created);
        }

        const savedActiveIdx = savedActiveIdxCacheRef.current[project.id] ?? 0;
        const safeActiveIdx =
          savedActiveIdx >= 0 && savedActiveIdx < createdList.length ? savedActiveIdx : 0;
        const activeId = createdList[safeActiveIdx].sessionId;
        setActiveSessionIdByProject((prev) => ({ ...prev, [project.id]: activeId }));

        const savedSplitIdx = savedSplitIdxCacheRef.current[project.id];
        if (
          typeof savedSplitIdx === 'number' &&
          savedSplitIdx >= 0 &&
          savedSplitIdx < createdList.length &&
          savedSplitIdx !== safeActiveIdx
        ) {
          setSplitSessionIdByProject((prev) => ({
            ...prev,
            [project.id]: createdList[savedSplitIdx].sessionId,
          }));
        }

        return createdList[safeActiveIdx];
      }

      return createSessionForProject(project);
    },
    [createSessionForProject]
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
      if (typeof saved.sidebarOpen === 'boolean') setSidebarOpen(saved.sidebarOpen);
      if (typeof saved.drawerOpen === 'boolean') setDrawerOpen(saved.drawerOpen);
      if (typeof saved.terminalFontSize === 'number') setFontSize(saved.terminalFontSize);

      savedTabsCacheRef.current = { ...(saved.savedTabsByProject ?? {}) };
      savedActiveIdxCacheRef.current = { ...(saved.activeTabIndexByProject ?? {}) };
      savedSplitIdxCacheRef.current = { ...(saved.splitTabIndexByProject ?? {}) };

      const initialActive =
        saved.activeProjectId && saved.projects.some((p) => p.id === saved.activeProjectId)
          ? saved.activeProjectId
          : saved.projects[0]?.id ?? null;
      setActiveProjectId(initialActive);
      setHydrated(true);

      await Promise.all(saved.projects.map((p) => inspectProject(p)));

      const activeProj = saved.projects.find((p) => p.id === initialActive);
      if (activeProj) {
        await ensureProjectSessions(activeProj);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const savedTabsByProject: Record<string, SavedTab[]> = { ...savedTabsCacheRef.current };
    const activeTabIndexByProject: Record<string, number> = { ...savedActiveIdxCacheRef.current };
    const splitTabIndexByProject: Record<string, number | null> = {
      ...savedSplitIdxCacheRef.current,
    };

    const validProjectIds = new Set(projects.map((p) => p.id));
    for (const key of Object.keys(savedTabsByProject)) {
      if (!validProjectIds.has(key)) {
        delete savedTabsByProject[key];
        delete activeTabIndexByProject[key];
        delete splitTabIndexByProject[key];
      }
    }

    for (const proj of projects) {
      const projSessions = sessions.filter((s) => s.projectId === proj.id);
      if (projSessions.length > 0) {
        savedTabsByProject[proj.id] = projSessions.map((s) => ({
          title: s.title,
          shellType: s.shellType,
        }));
        const activeId = activeSessionIdByProject[proj.id];
        const activeIdx = projSessions.findIndex((s) => s.sessionId === activeId);
        activeTabIndexByProject[proj.id] = activeIdx >= 0 ? activeIdx : 0;

        const splitId = splitSessionIdByProject[proj.id];
        const splitIdx = splitId ? projSessions.findIndex((s) => s.sessionId === splitId) : -1;
        splitTabIndexByProject[proj.id] = splitIdx >= 0 ? splitIdx : null;
      } else if (restoredProjectsRef.current.has(proj.id)) {
        // User explicitly closed all tabs for this project
        delete savedTabsByProject[proj.id];
        delete activeTabIndexByProject[proj.id];
        delete splitTabIndexByProject[proj.id];
      }
    }

    savedTabsCacheRef.current = savedTabsByProject;
    savedActiveIdxCacheRef.current = activeTabIndexByProject;
    savedSplitIdxCacheRef.current = splitTabIndexByProject;

    void window.consolidator.projects.save({
      projects,
      activeProjectId,
      defaultShell,
      sidebarOpen,
      drawerOpen,
      terminalFontSize: fontSize,
      savedTabsByProject,
      activeTabIndexByProject,
      splitTabIndexByProject,
    });
  }, [
    projects,
    activeProjectId,
    defaultShell,
    sidebarOpen,
    drawerOpen,
    fontSize,
    sessions,
    activeSessionIdByProject,
    splitSessionIdByProject,
    hydrated,
  ]);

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

      await ensureProjectSessions(proj);
    },
    [projects, ensureProjectSessions]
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
        setActiveSessionIdByProject((map) => {
          if (map[target.projectId] !== sessionId) return map;
          const fallback = remainingForProj[0]?.sessionId ?? '';
          return { ...map, [target.projectId]: fallback };
        });
        setSplitSessionIdByProject((map) => {
          if (map[target.projectId] !== sessionId) return map;
          return { ...map, [target.projectId]: null };
        });
        setFocusedPaneByProject((map) => {
          if (map[target.projectId] === 'right') {
            return { ...map, [target.projectId]: 'left' };
          }
          return map;
        });
      }
      return next;
    });
  }, []);

  const handleSelectSessionInProject = useCallback(
    (projectId: string, sessionId: string) => {
      const leftId = activeSessionIdByProject[projectId];
      const rightId = splitSessionIdByProject[projectId];
      const isSplit =
        Boolean(leftId && rightId && leftId !== rightId) &&
        sessionsRef.current.some((s) => s.projectId === projectId && s.sessionId === rightId);
      const focusedPane = isSplit ? focusedPaneByProject[projectId] ?? 'left' : 'left';

      if (isSplit) {
        if (sessionId === leftId) {
          setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'left' }));
          return;
        }
        if (sessionId === rightId) {
          setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'right' }));
          return;
        }
        if (focusedPane === 'right') {
          setSplitSessionIdByProject((prev) => ({ ...prev, [projectId]: sessionId }));
          return;
        }
      }

      setActiveSessionIdByProject((prev) => ({ ...prev, [projectId]: sessionId }));
    },
    [activeSessionIdByProject, splitSessionIdByProject, focusedPaneByProject]
  );

  const handleToggleSplit = useCallback(
    async (projectId: string) => {
      const proj = projects.find((p) => p.id === projectId);
      if (!proj) return;

      const projSessions = sessionsRef.current.filter((s) => s.projectId === projectId);
      if (projSessions.length === 0) return;

      const leftId = activeSessionIdByProject[projectId] ?? projSessions[0].sessionId;
      const currentRightId = splitSessionIdByProject[projectId];
      const isSplit =
        Boolean(currentRightId && currentRightId !== leftId) &&
        projSessions.some((s) => s.sessionId === currentRightId);

      if (isSplit) {
        setSplitSessionIdByProject((prev) => ({ ...prev, [projectId]: null }));
        setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'left' }));
        return;
      }

      const other = projSessions.find((s) => s.sessionId !== leftId);
      if (other) {
        setSplitSessionIdByProject((prev) => ({ ...prev, [projectId]: other.sessionId }));
        setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'right' }));
        return;
      }

      const created = await createSessionForProject(proj, proj.preferredShell, {
        activate: false,
      });
      setSplitSessionIdByProject((prev) => ({ ...prev, [projectId]: created.sessionId }));
      setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'right' }));
    },
    [projects, activeSessionIdByProject, splitSessionIdByProject, createSessionForProject]
  );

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

  const handleUpdatePinnedCommand = useCallback(
    (projectId: string, cmdId: string, cmd: Omit<PinnedCommand, 'id'>) => {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? {
                ...p,
                pinnedCommands: p.pinnedCommands.map((c) =>
                  c.id === cmdId ? { ...c, ...cmd } : c
                ),
              }
            : p
        )
      );
    },
    []
  );

  const handleMovePinnedCommand = useCallback(
    (projectId: string, cmdId: string, direction: 'up' | 'down') => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== projectId) return p;
          const idx = p.pinnedCommands.findIndex((c) => c.id === cmdId);
          if (idx === -1) return p;
          const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (nextIdx < 0 || nextIdx >= p.pinnedCommands.length) return p;
          const next = [...p.pinnedCommands];
          const [moved] = next.splice(idx, 1);
          next.splice(nextIdx, 0, moved);
          return { ...p, pinnedCommands: next };
        })
      );
    },
    []
  );

  const handleZoomIn = useCallback(() => setFontSize((s) => Math.min(24, s + 1)), []);
  const handleZoomOut = useCallback(() => setFontSize((s) => Math.max(10, s - 1)), []);
  const handleZoomReset = useCallback(() => setFontSize(13), []);

  const handleJumpToSession = useCallback((projectId: string, sessionId: string) => {
    setActiveProjectId(projectId);
    setUnreadByProject((prev) => ({ ...prev, [projectId]: false }));
    setActiveSessionIdByProject((prev) => ({ ...prev, [projectId]: sessionId }));
    setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: 'left' }));
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const activeSession = useMemo(() => {
    if (!activeProject) return null;
    const projSessions = sessions.filter((s) => s.projectId === activeProject.id);
    if (projSessions.length === 0) return null;
    const leftId = activeSessionIdByProject[activeProject.id] ?? projSessions[0].sessionId;
    const rightId = splitSessionIdByProject[activeProject.id];
    const isSplit =
      Boolean(rightId && rightId !== leftId) && projSessions.some((s) => s.sessionId === rightId);
    const focusedPane = isSplit ? focusedPaneByProject[activeProject.id] ?? 'left' : 'left';
    const targetId = isSplit && focusedPane === 'right' ? rightId : leftId;
    return projSessions.find((s) => s.sessionId === targetId) ?? projSessions[0];
  }, [activeProject, activeSessionIdByProject, splitSessionIdByProject, focusedPaneByProject, sessions]);

  const handleBroadcast = useCallback(
    async (projectIds: string[], command: string): Promise<Record<string, BroadcastResult>> => {
      const results: Record<string, BroadcastResult> = {};
      for (const projId of projectIds) {
        const proj = projects.find((p) => p.id === projId);
        if (!proj) {
          results[projId] = { ok: false, note: 'missing' };
          continue;
        }
        try {
          const existing = sessionsRef.current.filter((s) => s.projectId === projId);
          if (existing.length > 0) {
            const preferredId = activeSessionIdByProject[projId];
            const target = existing.find((s) => s.sessionId === preferredId) ?? existing[0];
            paneHandlesRef.current.get(target.sessionId)?.echoAndRun(command);
            results[projId] = { ok: true, note: 'sent' };
          } else {
            const created = await ensureProjectSessions(proj);
            setTimeout(() => {
              paneHandlesRef.current.get(created.sessionId)?.echoAndRun(command);
            }, 350);
            results[projId] = { ok: true, note: 'started & sent' };
          }
        } catch (err) {
          results[projId] = {
            ok: false,
            note: err instanceof Error ? err.message : 'failed',
          };
        }
      }
      return results;
    },
    [projects, activeSessionIdByProject, ensureProjectSessions]
  );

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

  const handleRunCommandInNewTab = useCallback(
    async (command: string, title?: string) => {
      if (!activeProject) return;
      const created = await createSessionForProject(activeProject, activeProject.preferredShell, {
        title: title?.slice(0, 24),
        activate: true,
      });
      setTimeout(() => {
        paneHandlesRef.current.get(created.sessionId)?.echoAndRun(command);
      }, 350);
    },
    [activeProject, createSessionForProject]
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
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        if (projects.length > 0) {
          setBroadcastOpen((v) => !v);
        }
      } else if (e.ctrlKey && !e.shiftKey && e.key === '\\') {
        e.preventDefault();
        if (activeProject) {
          void handleToggleSplit(activeProject.id);
        }
      } else if (e.ctrlKey && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        handleZoomIn();
      } else if (e.ctrlKey && !e.shiftKey && e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.ctrlKey && !e.shiftKey && e.key === '0') {
        e.preventDefault();
        handleZoomReset();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeProject,
    projects.length,
    handleAddProjects,
    createSessionForProject,
    handleToggleSplit,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
  ]);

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
          onOpenBroadcast={() => setBroadcastOpen(true)}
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
            splitSessionIdByProject={splitSessionIdByProject}
            focusedPaneByProject={focusedPaneByProject}
            detectedShells={detectedShells}
            fontSize={fontSize}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onZoomReset={handleZoomReset}
            onSelectSession={handleSelectSessionInProject}
            onFocusPane={(projectId, pane) =>
              setFocusedPaneByProject((prev) => ({ ...prev, [projectId]: pane }))
            }
            onToggleSplit={(projectId) => void handleToggleSplit(projectId)}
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
          onRunCommandInNewTab={(cmd, title) => void handleRunCommandInNewTab(cmd, title)}
          onAddPinnedCommand={handleAddPinnedCommand}
          onUpdatePinnedCommand={handleUpdatePinnedCommand}
          onMovePinnedCommand={handleMovePinnedCommand}
          onRemovePinnedCommand={handleRemovePinnedCommand}
          onRefreshMeta={(proj) => void inspectProject(proj)}
        />
      </div>

      <StatusBar
        activeProject={activeProject}
        meta={activeProject ? projectMetaMap[activeProject.id] : undefined}
        activeSession={activeSession}
        totalRunningShells={sessions.length}
        fontSize={fontSize}
        onResetFontSize={handleZoomReset}
      />

      <CommandPalette
        open={paletteOpen}
        projects={projects}
        allSessions={sessions}
        activeProject={activeProject}
        activeMeta={activeProject ? projectMetaMap[activeProject.id] : undefined}
        onClose={() => setPaletteOpen(false)}
        onSelectProject={(id) => void handleSelectProject(id)}
        onJumpToSession={handleJumpToSession}
        onAddProjects={() => void handleAddProjects()}
        onNewShell={() => {
          if (activeProject) void createSessionForProject(activeProject);
        }}
        onRunCommand={(cmd) => void handleRunCommandInActive(cmd)}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onToggleSplit={() => {
          if (activeProject) void handleToggleSplit(activeProject.id);
        }}
        onOpenBroadcast={() => setBroadcastOpen(true)}
        onRestartActive={() => {
          if (activeSession) void handleRestartSession(activeSession.sessionId);
        }}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
      />

      <BroadcastModal
        open={broadcastOpen}
        projects={projects}
        shellCountByProject={shellCountByProject}
        onClose={() => setBroadcastOpen(false)}
        onBroadcast={handleBroadcast}
      />
    </div>
  );
};
