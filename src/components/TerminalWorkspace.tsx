import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eraser,
  Plus,
  RotateCw,
  Search,
  Square,
  X,
} from 'lucide-react';
import type { DetectedShell, ProjectEntry, ShellSessionInfo, ShellType } from '../types';
import { TerminalPane, type TerminalPaneHandle } from './TerminalPane';

interface TerminalWorkspaceProps {
  activeProject: ProjectEntry | null;
  allSessions: ShellSessionInfo[];
  activeSessionIdByProject: Record<string, string>;
  detectedShells: DetectedShell[];
  onSelectSession: (projectId: string, sessionId: string) => void;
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
  detectedShells,
  onSelectSession,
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

  const projectSessions = activeProject
    ? allSessions.filter((s) => s.projectId === activeProject.id)
    : [];

  const activeSessionId = activeProject
    ? activeSessionIdByProject[activeProject.id] ?? projectSessions[0]?.sessionId ?? null
    : null;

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
              const isActive = session.sessionId === activeSessionId;
              const isEditing = editingSessionId === session.sessionId;
              return (
                <div
                  key={session.sessionId}
                  role="tab"
                  aria-selected={isActive}
                  className={`shell-tab ${isActive ? 'active' : ''}`}
                  onClick={() => onSelectSession(activeProject.id, session.sessionId)}
                  onDoubleClick={() => {
                    setEditingSessionId(session.sessionId);
                    setEditingTitle(session.title);
                  }}
                >
                  <span className={`dot-xs ${session.status === 'running' ? 'live' : ''}`} />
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

            {activeSessionId && (
              <div className="tool-group">
                <button
                  className={`subtle-icon-btn ${searchOpen ? 'is-active' : ''}`}
                  onClick={() => setSearchOpen((v) => !v)}
                  title="Find in output"
                >
                  <Search size={13} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onInterruptSession(activeSessionId)}
                  title="Stop running command (Ctrl+C)"
                >
                  <Square size={11} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onClearSession(activeSessionId)}
                  title="Clear output"
                >
                  <Eraser size={13} />
                </button>
                <button
                  className="subtle-icon-btn"
                  onClick={() => onRestartSession(activeSessionId)}
                  title="Restart PowerShell process"
                >
                  <RotateCw size={12} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="terminal-viewport-stack">
        {searchOpen && activeSessionId && (
          <div className="floating-search">
            <Search size={12} className="filter-icon" />
            <input
              type="text"
              autoFocus
              placeholder="Find in terminal..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearchSession(activeSessionId, e.target.value, 'next');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onSearchSession(activeSessionId, searchQuery, e.shiftKey ? 'prev' : 'next');
                }
                if (e.key === 'Escape') setSearchOpen(false);
              }}
            />
            <button
              className="subtle-icon-btn xs"
              onClick={() => onSearchSession(activeSessionId, searchQuery, 'prev')}
              title="Previous"
            >
              <ChevronUp size={13} />
            </button>
            <button
              className="subtle-icon-btn xs"
              onClick={() => onSearchSession(activeSessionId, searchQuery, 'next')}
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

        {allSessions.map((session) => (
          <TerminalPane
            key={session.sessionId}
            sessionId={session.sessionId}
            engine={session.engine}
            visible={
              Boolean(activeProject) &&
              session.projectId === activeProject?.id &&
              session.sessionId === activeSessionId
            }
            onRegisterHandle={onRegisterHandle}
            onOutputActivity={onOutputActivity}
          />
        ))}
      </div>
    </main>
  );
};
