import React, { useEffect, useState } from 'react';
import { Check, Radio, Send, X } from 'lucide-react';
import type { ProjectEntry } from '../types';

export interface BroadcastResult {
  ok: boolean;
  note: string;
}

interface BroadcastModalProps {
  open: boolean;
  projects: ProjectEntry[];
  shellCountByProject: Record<string, number>;
  onClose: () => void;
  onBroadcast: (
    projectIds: string[],
    command: string
  ) => Promise<Record<string, BroadcastResult>>;
}

const PRESET_COMMANDS = ['git status', 'git pull', 'npm install'];

export const BroadcastModal: React.FC<BroadcastModalProps> = ({
  open,
  projects,
  shellCountByProject,
  onClose,
  onBroadcast,
}) => {
  const [command, setCommand] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<Record<string, BroadcastResult> | null>(null);

  useEffect(() => {
    if (!open) return;
    setResults(null);
    setRunning(false);
    // Default to running projects if any, otherwise all projects
    const runningIds = projects
      .filter((p) => (shellCountByProject[p.id] ?? 0) > 0)
      .map((p) => p.id);
    setSelectedIds(runningIds.length > 0 ? runningIds : projects.map((p) => p.id));
  }, [open, projects]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleProject = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAll = () => setSelectedIds(projects.map((p) => p.id));
  const selectRunning = () =>
    setSelectedIds(
      projects.filter((p) => (shellCountByProject[p.id] ?? 0) > 0).map((p) => p.id)
    );
  const selectNone = () => setSelectedIds([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || selectedIds.length === 0 || running) return;
    setRunning(true);
    setResults(null);
    try {
      const outcome = await onBroadcast(selectedIds, trimmed);
      setResults(outcome);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette-dialog broadcast-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="broadcast-header">
          <div className="broadcast-title">
            <Radio size={14} />
            <span>Broadcast Command</span>
          </div>
          <button
            className="subtle-icon-btn xs"
            onClick={onClose}
            title="Close (Esc)"
            aria-label="Close"
          >
            <X size={13} />
          </button>
        </div>

        <form className="broadcast-body" onSubmit={(e) => void handleSubmit(e)}>
          <div className="broadcast-input-wrap">
            <span className="broadcast-prompt">&gt;</span>
            <input
              type="text"
              autoFocus
              placeholder="PowerShell command to run across selected workspaces..."
              value={command}
              onChange={(e) => setCommand(e.target.value)}
            />
          </div>

          <div className="broadcast-presets">
            {PRESET_COMMANDS.map((preset) => (
              <button
                key={preset}
                type="button"
                className="preset-chip"
                onClick={() => setCommand(preset)}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="broadcast-targets-bar">
            <span className="broadcast-section-label">
              Targets ({selectedIds.length}/{projects.length})
            </span>
            <div className="broadcast-quick-select">
              <button type="button" className="link-btn" onClick={selectAll}>
                All
              </button>
              <button type="button" className="link-btn" onClick={selectRunning}>
                Running
              </button>
              <button type="button" className="link-btn" onClick={selectNone}>
                None
              </button>
            </div>
          </div>

          <div className="broadcast-project-list">
            {projects.length === 0 ? (
              <div className="palette-empty">No workspaces added yet.</div>
            ) : (
              projects.map((proj) => {
                const checked = selectedIds.includes(proj.id);
                const activeCount = shellCountByProject[proj.id] ?? 0;
                const result = results?.[proj.id];

                return (
                  <label key={proj.id} className={`broadcast-project-row ${checked ? 'checked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProject(proj.id)}
                    />
                    <span className={`dot-sm ${activeCount > 0 ? 'live' : 'idle'}`} />
                    <span className="broadcast-project-name">{proj.name}</span>
                    <span className="broadcast-project-meta">
                      {result ? (
                        <span className={result.ok ? 'status-ok' : 'broadcast-err'}>
                          {result.ok ? <Check size={11} /> : null}
                          {result.note}
                        </span>
                      ) : activeCount > 0 ? (
                        `${activeCount} live`
                      ) : (
                        'will start'
                      )}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <div className="broadcast-footer">
            <button type="button" className="btn-ghost" onClick={onClose}>
              {results ? 'Done' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={!command.trim() || selectedIds.length === 0 || running}
            >
              <Send size={12} />
              <span>{running ? 'Sending...' : `Run on ${selectedIds.length}`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
