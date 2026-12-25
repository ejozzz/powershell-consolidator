import React, { useState } from 'react';
import { FolderOpen, Play, Plus, RefreshCw, X } from 'lucide-react';
import type { PinnedCommand, ProjectEntry, ProjectMeta } from '../types';

interface ProjectDrawerProps {
  open: boolean;
  project: ProjectEntry | null;
  meta: ProjectMeta | undefined;
  onRunCommand: (command: string) => void;
  onAddPinnedCommand: (projectId: string, cmd: Omit<PinnedCommand, 'id'>) => void;
  onRemovePinnedCommand: (projectId: string, cmdId: string) => void;
  onRefreshMeta: (project: ProjectEntry) => void;
}

export const ProjectDrawer: React.FC<ProjectDrawerProps> = ({
  open,
  project,
  meta,
  onRunCommand,
  onAddPinnedCommand,
  onRemovePinnedCommand,
  onRefreshMeta,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [label, setLabel] = useState('');
  const [command, setCommand] = useState('');

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !command.trim()) return;
    onAddPinnedCommand(project.id, {
      label: label.trim() || command.trim(),
      command: command.trim(),
    });
    setLabel('');
    setCommand('');
    setShowAddForm(false);
  };

  const npmEntries = meta ? Object.entries(meta.npmScripts) : [];

  return (
    <aside className={`drawer ${open ? '' : 'collapsed'}`}>
      <div className="drawer-header">
        <span className="section-heading">Runbook</span>
        {project && (
          <div className="drawer-header-actions">
            <button
              className="subtle-icon-btn xs"
              onClick={() => onRefreshMeta(project)}
              title="Rescan project scripts"
            >
              <RefreshCw size={12} />
            </button>
            <button
              className="subtle-icon-btn xs"
              onClick={() => void window.consolidator.projects.openInExplorer(project.path)}
              title="Open in File Explorer"
            >
              <FolderOpen size={12} />
            </button>
          </div>
        )}
      </div>

      {project ? (
        <div className="drawer-scroll">
          <section className="drawer-section">
            <div className="drawer-subheader">
              <span>Pinned</span>
              <button
                className="subtle-icon-btn xs"
                onClick={() => setShowAddForm((v) => !v)}
                title="Pin a PowerShell command"
              >
                <Plus size={12} />
              </button>
            </div>

            {showAddForm && (
              <form className="pin-form" onSubmit={handleSavePin}>
                <input
                  type="text"
                  placeholder="Name (optional)"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
                <input
                  type="text"
                  placeholder="Command (e.g. git status)"
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  autoFocus
                  required
                />
                <div className="pin-form-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setShowAddForm(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    Pin
                  </button>
                </div>
              </form>
            )}

            <div className="runbook-list">
              {project.pinnedCommands.length === 0 && !showAddForm && (
                <div className="drawer-muted-note">No pinned commands for {project.name}.</div>
              )}
              {project.pinnedCommands.map((item) => (
                <div
                  key={item.id}
                  className="runbook-row"
                  onClick={() => onRunCommand(item.command)}
                  title={item.command}
                >
                  <div className="runbook-row-text">
                    <span className="runbook-label">{item.label}</span>
                    <span className="runbook-code">{item.command}</span>
                  </div>
                  <div className="runbook-row-actions">
                    <span className="run-indicator">
                      <Play size={11} />
                    </span>
                    <button
                      className="subtle-icon-btn xs danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemovePinnedCommand(project.id, item.id);
                      }}
                      title="Remove pinned command"
                    >
                      <X size={11} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {npmEntries.length > 0 && (
            <section className="drawer-section">
              <div className="drawer-subheader">
                <span>package.json</span>
                <span className="tabular muted-count">{npmEntries.length}</span>
              </div>
              <div className="runbook-list">
                {npmEntries.map(([name, script]) => (
                  <button
                    key={name}
                    className="runbook-row"
                    onClick={() => onRunCommand(`npm run ${name}`)}
                    title={script}
                  >
                    <div className="runbook-row-text">
                      <span className="runbook-label">{name}</span>
                      <span className="runbook-code">{script}</span>
                    </div>
                    <span className="run-indicator">
                      <Play size={11} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {meta?.hasDotnet && (
            <section className="drawer-section">
              <div className="drawer-subheader">
                <span>.NET</span>
              </div>
              <div className="runbook-list">
                {[
                  { label: 'build', cmd: 'dotnet build' },
                  { label: 'run', cmd: 'dotnet run' },
                  { label: 'test', cmd: 'dotnet test' },
                ].map((item) => (
                  <button
                    key={item.label}
                    className="runbook-row"
                    onClick={() => onRunCommand(item.cmd)}
                  >
                    <div className="runbook-row-text">
                      <span className="runbook-label">{item.label}</span>
                      <span className="runbook-code">{item.cmd}</span>
                    </div>
                    <span className="run-indicator">
                      <Play size={11} />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="drawer-scroll">
          <div className="drawer-muted-note">Select a workspace to view scripts.</div>
        </div>
      )}
    </aside>
  );
};
