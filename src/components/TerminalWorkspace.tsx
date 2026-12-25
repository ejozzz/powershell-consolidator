import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Columns2,
  Eraser,
  Plus,
  RotateCw,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { DetectedShell, ProjectEntry, ShellSessionInfo, ShellType } from '../types';
import { TerminalPane, type PaneSlot, type TerminalPaneHandle } from './TerminalPane';

interface TerminalWorkspaceProps {
  activeProject: ProjectEntry | null;
  allSessions: ShellSessionInfo[];
  activeSessionIdByProject: Record<string, string>;
  splitSessionIdByProject: Record<string, string | null>;
  focusedPaneByProject: Record<string, 'left' | 'right'>;
  detectedShells: DetectedShell[];
  fontSize: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onSelectSession: (projectId: string, sessionId: string) => void;
  onFocusPane: (projectId: string, pane: 'left' | 'right') => void;
  onToggleSplit: (projectId: string) => void;
  onCreateSession: (projectId: string, shellType?: ShellType) => void;
  onCloseSession: (sessionId: string) => void;
  onRestartSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onInterruptSession: (sessionId: string) => void;
  onClearSession: (sessionId: string) => void;
  onRegisterHandle: (sessionId: string, handle: TerminalPaneHandle | null) => void;
  onSearchSession: (sessionId: string, query: string, dir: 'next' | 'prev') => void;
  onOutputActivity: (sessionId: string) => void;
  onChangeProjectShell: (projectId: string, shellType: ShellType) => void;
}

export const TerminalWorkspace: React.FC<TerminalWorkspaceProps> = ({
  activeProject,
  allSessions,
  activeSessionIdByProject,
  splitSessionIdByProject,
  focusedPaneByProject,
  detectedShells,
  fontSize,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onSelectSession,
  onFocusPane,
  onToggleSplit,
  onCreateSession,
  onCloseSession,
  onRestartSession,
  onRenameSession,
  onInterruptSession,
  onClearSession,
  onRegisterHandle,
  onSearchSession,
  onOutputActivity,
  onChangeProjectShell,
}) => {
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [splitRatio, setSplitRatio] = useState(50);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!draggingSplit) return;
    const handleMove = (e: PointerEvent) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(20, Math.min(80, pct)));
    };
    const handleUp = () => setDraggingSplit(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [draggingSplit]);

  const projectSessions = activeProject
    ? allSessions.filter((s) => s.projectId === activeProject.id)
    : [];

  const leftSessionId = activeProject
    ? activeSessionIdByProject[activeProject.id] ?? projectSessions[0]?.sessionId ?? null
    : null;
  const rawRightSessionId = activeProject
    ? splitSessionIdByProject[activeProject.id] ?? null
    : null;
  const rightSessionExists =
    rawRightSessionId &&
    rawRightSessionId !== leftSessionId &&
    projectSessions.some((s) => s.sessionId === rawRightSessionId);
  const rightSessionId = rightSessionExists ? rawRightSessionId : null;
  const isSplitActive = Boolean(leftSessionId && rightSessionId);
  const focusedPane: 'left' | 'right' =
    isSplitActive && activeProject ? focusedPaneByProject[activeProject.id] ?? 'left' : 'left';
  const focusedSessionId = isSplitActive && focusedPane === 'right' ? rightSessionId : leftSessionId;

  const commitRename = () => {
    if (editingSessionId && editingTitle.trim()) {
      onRenameSession(editingSessionId, editingTitle.trim());
    }
    setEditingSessionId(null);
  };

  return (
    <main className="terminal-stage">
      {activeProject && (
        <div className="tabbar">
          <div className="tabs-strip" role="tablist">
            {projectSessions.map((session) => {
              const isLeft = session.sessionId === leftSessionId;
              const isRight = isSplitActive && session.sessionId === rightSessionId;
              const isActive = isLeft || isRight;
              const isFocusedTab =
                isSplitActive &&
                ((focusedPane === 'left' && isLeft) || (focusedPane === 'right' && isRight));
              const isEditing = editingSessionId === session.sessionId;
              return (
                <div
                  key={session.sessionId}
                  role="tab"
                  aria-selected={isActive}
                  className={`shell-tab ${isLeft ? 'active' : isRight ? 'split-active' : ''} ${
                    isFocusedTab ? 'is-focused-pane' : ''
                  }`}
                  onClick={() => onSelectSession(activeProject.id, session.sessionId)}
                  onDoubleClick={() => {
                    setEditingSessionId(session.sessionId);
                    setEditingTitle(session.title);
                  }}
                >
                  <span className={`dot-xs ${session.status === 'running' ? 'live' : ''}`} />
                  {isSplitActive && (isLeft || isRight) && (
                    <span className="pane-badge">{isLeft ? 'L' : 'R'}</span>
                  )}
                  {isEditing ? (
                    <input
                      className="tab-rename-input"
                      value={editingTitle}
                      autoFocus
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename();
                        if (e.key === 'Escape') setEditingSessionId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <span className="tab-title">{session.title}</span>
                  )}
                  <button
                    className="tab-close-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseSession(session.sessionId);
                    }}
                    title="Close tab"
                    aria-label="Close tab"
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}

            <button
              className="tab-new-btn"
              onClick={() => onCreateSession(activeProject.id, activeProject.preferredShell)}
              title="New PowerShell tab (Ctrl+Shift+N)"
              aria-label="New PowerShell tab"
            >
              <Plus size={13} />
            </button>
          </div>

          <div className="tabbar-tools">
            <select
              className="shell-select"
              value={activeProject.preferredShell}
              onChange={(e) =>
                onChangeProjectShell(activeProject.id, e.target.value as ShellType)
              }
              title="Default PowerShell runtime for new tabs"
            >
              {detectedShells.map((sh) => (
                <option key={sh.id} value={sh.id} disabled={!sh.available}>
                  {sh.id === 'pwsh' ? 'pwsh 7' : 'powershell 5.1'}
                  {!sh.available ? ' (unavailable)' : ''}
                </option>
              ))}
            </select>

            {focusedSessionId && (
              <div className="tool-group">
                <button
                  className={`subtle-icon-btn ${isSplitActive ? 'is-active' : ''}`}
                  onClick={() => onToggleSplit(activeProject.id)}
                  title="Toggle split pane (Ctrl+\)"
                  aria-label="Toggle split pane"
                >
                  <Columns2 size={13} />
                </button>
                <button
                  className={`subtle-icon-btn ${searchOpen ? 'is-active' : ''}`}
                  onClick={() => setSearchOpen((v) => !v)}
                  title="Find in output"
                >
                  <Search size={13} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onInterruptSession(focusedSessionId)}
                  title="Stop running command (Ctrl+C)"
                >
                  <Square size={11} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onClearSession(focusedSessionId)}
                  title="Clear output"
                >
                  <Eraser size={13} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onRestartSession(focusedSessionId)}
                  title="Restart PowerShell process"
                >
                  <RotateCw size={12} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div
        ref={viewportRef}
        className="terminal-viewport-stack"
        style={{ '--split-ratio': `${splitRatio}%` } as React.CSSProperties}
      >
        {searchOpen && focusedSessionId && (
          <div className="floating-search">
            <Search size={12} className="filter-icon" />
            <input
              type="text"
              autoFocus
              placeholder="Find in terminal..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearchSession(focusedSessionId, e.target.value, 'next');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onSearchSession(focusedSessionId, searchQuery, e.shiftKey ? 'prev' : 'next');
                }
                if (e.key === 'Escape') setSearchOpen(false);
              }}
            />
            <button
              className="subtle-icon-btn xs"
              onClick={() => onSearchSession(focusedSessionId, searchQuery, 'prev')}
              title="Previous"
            >
              <ChevronUp size={13} />
            </button>
            <button
              className="subtle-icon-btn xs"
              onClick={() => onSearchSession(focusedSessionId, searchQuery, 'next')}
              title="Next"
            >
              <ChevronDown size={13} />
            </button>
            <button
              className="subtle-icon-btn xs"
              onClick={() => setSearchOpen(false)}
              title="Close"
            >
              <X size={12} />
            </button>
          </div>
        )}

        {isSplitActive && (
          <div
            className={`split-divider ${draggingSplit ? 'is-dragging' : ''}`}
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingSplit(true);
            }}
            title="Drag to resize split panes"
          />
        )}

        {allSessions.map((session) => {
          let slot: PaneSlot = 'hidden';
          let paneFocused = false;
          let targetPane: 'left' | 'right' = 'left';

          if (activeProject && session.projectId === activeProject.id) {
            if (isSplitActive) {
              if (session.sessionId === leftSessionId) {
                slot = 'left';
                targetPane = 'left';
                paneFocused = focusedPane === 'left';
              } else if (session.sessionId === rightSessionId) {
                slot = 'right';
                targetPane = 'right';
                paneFocused = focusedPane === 'right';
              }
            } else if (session.sessionId === leftSessionId) {
              slot = 'full';
              paneFocused = true;
            }
          }

          return (
            <TerminalPane
              key={session.sessionId}
              sessionId={session.sessionId}
              engine={session.engine}
              fontSize={fontSize}
              slot={slot}
              focused={paneFocused}
              onFocus={() => {
                if (activeProject && isSplitActive) {
                  onFocusPane(activeProject.id, targetPane);
                }
              }}
              onRequestFind={() => setSearchOpen(true)}
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
              onZoomReset={onZoomReset}
              onRegisterHandle={onRegisterHandle}
              onOutputActivity={onOutputActivity}
            />
          );
        })}
      </div>
    </main>
  );
};
