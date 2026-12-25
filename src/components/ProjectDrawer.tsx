import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  FolderOpen,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  SquarePlus,
  X,
} from 'lucide-react';
import type { PinnedCommand, ProjectEntry, ProjectMeta } from '../types';

interface ProjectDrawerProps {
  open: boolean;
  project: ProjectEntry | null;
  meta: ProjectMeta | undefined;
  onRunCommand: (command: string) => void;
  onRunCommandInNewTab: (command: string, title?: string) => void;
  onAddPinnedCommand: (projectId: string, cmd: Omit<PinnedCommand, 'id'>) => void;
  onUpdatePinnedCommand: (
    projectId: string,
    cmdId: string,
    cmd: Omit<PinnedCommand, 'id'>
  ) => void;
  onMovePinnedCommand: (projectId: string, cmdId: string, direction: 'up' | 'down') => void;
  onRemovePinnedCommand: (projectId: string, cmdId: string) => void;
  onRefreshMeta: (project: ProjectEntry) => void;
}

export const ProjectDrawer: React.FC<ProjectDrawerProps> = ({
  open,
  project,
  meta,
  onRunCommand,
  onRunCommandInNewTab,
  onAddPinnedCommand,
  onUpdatePinnedCommand,
  onMovePinnedCommand,
  onRemovePinnedCommand,
  onRefreshMeta,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [command, setCommand] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);

  const resetForm = () => {
    setLabel('');
    setCommand('');
    setEditingId(null);
    setShowAddForm(false);
  };

  const handleOpenAdd = () => {
    if (showAddForm && !editingId) {
      resetForm();
      return;
    }
    setEditingId(null);
    setLabel('');
    setCommand('');
    setShowAddForm(true);
  };

  const handleStartEdit = (item: PinnedCommand) => {
    setEditingId(item.id);
    setLabel(item.label);
    setCommand(item.command);
    setShowAddForm(true);
  };

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !command.trim()) return;
    const payload = {
      label: label.trim() || command.trim(),
      command: command.trim(),
    };
    if (editingId) {
      onUpdatePinnedCommand(project.id, editingId, payload);
    } else {
      onAddPinnedCommand(project.id, payload);
    }
    resetForm();
  };

  const handleOpenEditor = async () => {
    if (!project) return;
    setEditorError(null);
    const res = await window.consolidator.projects.openInEditor(project.path);
    if (!res.ok) {
      setEditorError(res.error ?? 'Could not open VS Code.');
      setTimeout(() => setEditorError(null), 3500);
    }
  };

  const npmEntries = meta ? Object.entries(meta.npmScripts) : [];
  const pythonItems: Array<{ label: string; cmd: string }> = meta?.hasPython
    ? [
        ...(meta.hasVenv && meta.venvDir
          ? [{ label: 'activate venv', cmd: `.\\${meta.venvDir}\\Scripts\\Activate.ps1` }]
          : []),
        { label: 'python --version', cmd: 'python --version' },
        { label: 'pytest', cmd: 'pytest' },
        { label: 'pip list', cmd: 'pip list' },
      ]
    : [];

  return (
    <aside className={`drawer ${open ? '' : 'collapsed'}`}>
      <div className="drawer-header">
        <span className="section-heading">Runbook</span>
        {project && (
          <div className="drawer-header-actions">
            <button
              className="subtle-icon-btn xs"
              onClick={() => void handleOpenEditor()}
              title="Open in VS Code"
              aria-label="Open in VS Code"
            >
              <Code2 size={12} />
            </button>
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

      {editorError && <div className="drawer-inline-error">{editorError}</div>}

      {project ? (
        <div className="drawer-scroll">
          <section className="drawer-section">
            <div className="drawer-subheader">
              <span>Pinned</span>
              <button
                className="subtle-icon-btn xs"
                onClick={handleOpenAdd}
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
                  <button type="button" className="btn-ghost" onClick={resetForm}>
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary">
                    {editingId ? 'Save' : 'Pin'}
                  </button>
                </div>
              </form>
            )}

            <div className="runbook-list">
              {project.pinnedCommands.length === 0 && !showAddForm && (
                <div className="drawer-muted-note">No pinned commands for {project.name}.</div>
              )}
              {project.pinnedCommands.map((item, idx) => (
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
                  <div className="runbook-row-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      className="subtle-icon-btn xs runbook-hover-btn"
                      onClick={() => onRunCommandInNewTab(item.command, item.label)}
                      title="Run in new tab"
                    >
                      <SquarePlus size={11} />
                    </button>
                    <button
                      className="subtle-icon-btn xs runbook-hover-btn"
                      onClick={() => onMovePinnedCommand(project.id, item.id, 'up')}
                      disabled={idx === 0}
                      title="Move up"
                    >
                      <ArrowUp size={10} />
                    </button>
                    <button
                      className="subtle-icon-btn xs runbook-hover-btn"
                      onClick={() => onMovePinnedCommand(project.id, item.id, 'down')}
                      disabled={idx === project.pinnedCommands.length - 1}
                      title="Move down"
                    >
                      <ArrowDown size={10} />
                    </button>
                    <button
                      className="subtle-icon-btn xs runbook-hover-btn"
                      onClick={() => handleStartEdit(item)}
                      title="Edit command"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      className="subtle-icon-btn xs danger runbook-hover-btn"
                      onClick={() => onRemovePinnedCommand(project.id, item.id)}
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
                  <div
                    key={name}
                    className="runbook-row"
                    onClick={() => onRunCommand(`npm run ${name}`)}
                    title={script}
                  >
                    <div className="runbook-row-text">
                      <span className="runbook-label">{name}</span>
                      <span className="runbook-code">{script}</span>
                    </div>
                    <div className="runbook-row-actions" onClick={(e) => e.stopPropagation()}>
                      <span className="run-indicator">
                        <Play size={11} />
                      </span>
                      <button
                        className="subtle-icon-btn xs runbook-hover-btn"
                        onClick={() => onRunCommandInNewTab(`npm run ${name}`, name)}
                        title="Run in new tab"
                      >
                        <SquarePlus size={11} />
                      </button>
                    </div>
                  </div>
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
                  <div
                    key={item.label}
                    className="runbook-row"
                    onClick={() => onRunCommand(item.cmd)}
                  >
                    <div className="runbook-row-text">
                      <span className="runbook-label">{item.label}</span>
                      <span className="runbook-code">{item.cmd}</span>
                    </div>
                    <div className="runbook-row-actions" onClick={(e) => e.stopPropagation()}>
                      <span className="run-indicator">
                        <Play size={11} />
                      </span>
                      <button
                        className="subtle-icon-btn xs runbook-hover-btn"
                        onClick={() => onRunCommandInNewTab(item.cmd, item.label)}
                        title="Run in new tab"
                      >
                        <SquarePlus size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {pythonItems.length > 0 && (
            <section className="drawer-section">
              <div className="drawer-subheader">
                <span>Python</span>
              </div>
              <div className="runbook-list">
                {pythonItems.map((item) => (
                  <div
                    key={item.label}
                    className="runbook-row"
                    onClick={() => onRunCommand(item.cmd)}
                    title={item.cmd}
                  >
                    <div className="runbook-row-text">
                      <span className="runbook-label">{item.label}</span>
                      <span className="runbook-code">{item.cmd}</span>
                    </div>
                    <div className="runbook-row-actions" onClick={(e) => e.stopPropagation()}>
                      <span className="run-indicator">
                        <Play size={11} />
                      </span>
                      <button
                        className="subtle-icon-btn xs runbook-hover-btn"
                        onClick={() => onRunCommandInNewTab(item.cmd, item.label)}
                        title="Run in new tab"
                      >
                        <SquarePlus size={11} />
                      </button>
                    </div>
                  </div>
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
