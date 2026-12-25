import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Columns2,
  Folder,
  FolderPlus,
  Play,
  Plus,
  Radio,
  RotateCw,
  Search,
  Terminal,
} from 'lucide-react';
import type { ProjectEntry, ProjectMeta, ShellSessionInfo } from '../types';

export interface PaletteItem {
  id: string;
  group: 'Projects' | 'Tabs' | 'Commands' | 'Actions';
  label: string;
  detail?: string;
  shortcut?: string;
  icon: 'project' | 'tab' | 'script' | 'action' | 'shell' | 'add' | 'restart' | 'broadcast' | 'split';
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  projects: ProjectEntry[];
  allSessions: ShellSessionInfo[];
  activeProject: ProjectEntry | null;
  activeMeta: ProjectMeta | undefined;
  onClose: () => void;
  onSelectProject: (projectId: string) => void;
  onJumpToSession: (projectId: string, sessionId: string) => void;
  onAddProjects: () => void;
  onNewShell: () => void;
  onRunCommand: (cmd: string) => void;
  onToggleSidebar: () => void;
  onToggleDrawer: () => void;
  onToggleSplit: () => void;
  onOpenBroadcast: () => void;
  onRestartActive: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  projects,
  allSessions,
  activeProject,
  activeMeta,
  onClose,
  onSelectProject,
  onJumpToSession,
  onAddProjects,
  onNewShell,
  onRunCommand,
  onToggleSidebar,
  onToggleDrawer,
  onToggleSplit,
  onOpenBroadcast,
  onRestartActive,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const list: PaletteItem[] = [];

    for (const p of projects) {
      list.push({
        id: `proj_${p.id}`,
        group: 'Projects',
        label: p.name,
        detail: p.path,
        icon: 'project',
        run: () => onSelectProject(p.id),
      });
    }

    const projectNameMap = new Map(projects.map((p) => [p.id, p.name]));
    for (const sess of allSessions) {
      list.push({
        id: `tab_${sess.sessionId}`,
        group: 'Tabs',
        label: sess.title,
        detail: projectNameMap.get(sess.projectId) ?? '',
        icon: 'tab',
        run: () => onJumpToSession(sess.projectId, sess.sessionId),
      });
    }

    if (activeProject) {
      for (const pinned of activeProject.pinnedCommands) {
        list.push({
          id: `pin_${pinned.id}`,
          group: 'Commands',
          label: pinned.label,
          detail: pinned.command,
          icon: 'script',
          run: () => onRunCommand(pinned.command),
        });
      }

      if (activeMeta) {
        for (const [name, script] of Object.entries(activeMeta.npmScripts)) {
          list.push({
            id: `npm_${name}`,
            group: 'Commands',
            label: `npm run ${name}`,
            detail: script,
            icon: 'script',
            run: () => onRunCommand(`npm run ${name}`),
          });
        }
      }
    }

    list.push(
      {
        id: 'act_add_folder',
        group: 'Actions',
        label: 'Add Project Folder...',
        shortcut: 'Ctrl+Shift+O',
        icon: 'add',
        run: onAddProjects,
      },
      {
        id: 'act_new_shell',
        group: 'Actions',
        label: 'New PowerShell Tab',
        shortcut: 'Ctrl+Shift+N',
        icon: 'shell',
        run: onNewShell,
      },
      {
        id: 'act_broadcast',
        group: 'Actions',
        label: 'Broadcast Command to Projects...',
        shortcut: 'Ctrl+Shift+B',
        icon: 'broadcast',
        run: onOpenBroadcast,
      },
      {
        id: 'act_toggle_split',
        group: 'Actions',
        label: 'Toggle Split Pane',
        shortcut: 'Ctrl+\\',
        icon: 'split',
        run: onToggleSplit,
      },
      {
        id: 'act_restart_shell',
        group: 'Actions',
        label: 'Restart Active PowerShell Session',
        icon: 'restart',
        run: onRestartActive,
      },
      {
        id: 'act_toggle_sidebar',
        group: 'Actions',
        label: 'Toggle Projects Sidebar',
        shortcut: 'Ctrl+B',
        icon: 'action',
        run: onToggleSidebar,
      },
      {
        id: 'act_toggle_drawer',
        group: 'Actions',
        label: 'Toggle Runbook & Scripts Drawer',
        shortcut: 'Ctrl+J',
        icon: 'action',
        run: onToggleDrawer,
      },
      {
        id: 'act_zoom_in',
        group: 'Actions',
        label: 'Zoom In Terminal Font',
        shortcut: 'Ctrl++',
        icon: 'action',
        run: onZoomIn,
      },
      {
        id: 'act_zoom_out',
        group: 'Actions',
        label: 'Zoom Out Terminal Font',
        shortcut: 'Ctrl+-',
        icon: 'action',
        run: onZoomOut,
      },
      {
        id: 'act_zoom_reset',
        group: 'Actions',
        label: 'Reset Terminal Font Size',
        shortcut: 'Ctrl+0',
        icon: 'action',
        run: onZoomReset,
      }
    );

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.detail && item.detail.toLowerCase().includes(q)) ||
        item.group.toLowerCase().includes(q)
    );
  }, [
    projects,
    allSessions,
    activeProject,
    activeMeta,
    query,
    onSelectProject,
    onJumpToSession,
    onAddProjects,
    onNewShell,
    onRunCommand,
    onToggleSidebar,
    onToggleDrawer,
    onToggleSplit,
    onOpenBroadcast,
    onRestartActive,
    onZoomIn,
    onZoomOut,
    onZoomReset,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const executeItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const renderIcon = (kind: PaletteItem['icon']) => {
    switch (kind) {
      case 'project':
        return <Folder size={13} />;
      case 'script':
        return <Play size={12} />;
      case 'shell':
        return <Plus size={13} />;
      case 'add':
        return <FolderPlus size={13} />;
      case 'restart':
        return <RotateCw size={12} />;
      case 'broadcast':
        return <Radio size={12} />;
      case 'split':
        return <Columns2 size={12} />;
      default:
        return <Terminal size={12} />;
    }
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette-dialog" onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input-row">
          <Search size={14} className="palette-search-icon" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Switch project, run script, or type a command..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => (items.length ? (i + 1) % items.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) =>
                  items.length ? (i - 1 + items.length) % items.length : 0
                );
              } else if (e.key === 'Enter') {
                e.preventDefault();
                executeItem(items[selectedIndex]);
              }
            }}
          />
          <kbd className="kbd">ESC</kbd>
        </div>

        <div className="palette-list">
          {items.length === 0 ? (
            <div className="palette-empty">No matching projects or commands</div>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showHeader = item.group !== prevGroup;
              const isSelected = idx === selectedIndex;

              return (
                <React.Fragment key={item.id}>
                  {showHeader && <div className="palette-group">{item.group}</div>}
                  <button
                    className={`palette-row ${isSelected ? 'selected' : ''}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeItem(item)}
                  >
                    <span className="palette-row-icon">{renderIcon(item.icon)}</span>
                    <span className="palette-row-label">{item.label}</span>
                    {item.detail && <span className="palette-row-detail">{item.detail}</span>}
                    {item.shortcut && <kbd className="kbd">{item.shortcut}</kbd>}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
