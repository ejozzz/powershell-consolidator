import React, { useState } from 'react';
import { Check, GitBranch, Terminal } from 'lucide-react';
import type { ProjectEntry, ProjectMeta, ShellSessionInfo } from '../types';

interface StatusBarProps {
  activeProject: ProjectEntry | null;
  meta: ProjectMeta | undefined;
  activeSession: ShellSessionInfo | null;
  totalRunningShells: number;
  fontSize: number;
  onResetFontSize: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeProject,
  meta,
  activeSession,
  totalRunningShells,
  fontSize,
  onResetFontSize,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyPath = async () => {
    if (!activeProject) return;
    await navigator.clipboard.writeText(activeProject.path);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <footer className="statusbar">
      <div className="statusbar-left">
        {activeProject ? (
          <>
            <button
              className="status-item clickable"
              onClick={() => void handleCopyPath()}
              title="Click to copy working directory"
            >
              {copied ? (
                <>
                  <Check size={11} className="status-ok" />
                  <span className="status-ok">Path copied</span>
                </>
              ) : (
                <span className="status-mono">{activeProject.path}</span>
              )}
            </button>

            {meta?.gitBranch && (
              <span className="status-item" title={`Git branch: ${meta.gitBranch}`}>
                <GitBranch size={11} />
                <span>{meta.gitBranch}</span>
              </span>
            )}
          </>
        ) : (
          <span className="status-item muted">No workspace selected</span>
        )}
      </div>

      <div className="statusbar-right">
        {fontSize !== 13 && (
          <>
            <button
              className="status-item clickable muted tabular"
              onClick={onResetFontSize}
              title="Click to reset terminal font size (Ctrl+0)"
            >
              {fontSize}px
            </button>
            <span className="status-sep" />
          </>
        )}
        {activeSession && (
          <>
            <span className="status-item" title="Active PowerShell runtime">
              <Terminal size={11} />
              <span>
                {activeSession.shellType === 'pwsh' ? 'pwsh 7' : 'powershell 5.1'}
              </span>
            </span>
            <span className="status-sep" />
            <span className="status-item muted">
              {activeSession.engine === 'pty' ? 'ConPTY' : 'Pipe'}
            </span>
            {activeSession.pid && (
              <>
                <span className="status-sep" />
                <span className="status-item muted tabular">PID {activeSession.pid}</span>
              </>
            )}
            <span className="status-sep" />
          </>
        )}

        <span className="status-item tabular" title="Active PowerShell processes across all projects">
          <span className={`dot-xs ${totalRunningShells > 0 ? 'live' : ''}`} />
          <span>
            {totalRunningShells} {totalRunningShells === 1 ? 'session' : 'sessions'}
          </span>
        </span>
      </div>
    </footer>
  );
};
