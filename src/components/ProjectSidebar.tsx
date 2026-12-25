import React, { useMemo, useState } from 'react';
import { FolderOpen, FolderPlus, Plus, Radio, Search, X } from 'lucide-react';
import type { ProjectEntry, ProjectMeta } from '../types';

interface ProjectSidebarProps {
  open: boolean;
  projects: ProjectEntry[];
  activeProjectId: string | null;
  projectMetaMap: Record<string, ProjectMeta>;
  shellCountByProject: Record<string, number>;
  unreadByProject: Record<string, boolean>;
  onSelectProject: (projectId: string) => void;
  onAddProjects: () => void;
  onOpenBroadcast: () => void;
  onNewShellForProject: (projectId: string) => void;
  onRemoveProject: (projectId: string) => void;
}

export const ProjectSidebar: React.FC<ProjectSidebarProps> = ({
  open,
  projects,
  activeProjectId,
  projectMetaMap,
  shellCountByProject,
  unreadByProject,
  onSelectProject,
  onAddProjects,
  onOpenBroadcast,
  onNewShellForProject,
  onRemoveProject,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.path.toLowerCase().includes(q)
    );
  }, [projects, query]);

  return (
    <aside className={`sidebar ${open ? '' : 'collapsed'}`}>
      <div className="sidebar-header">
        <span className="section-heading">Workspaces</span>
        <div className="sidebar-header-actions">
          {projects.length > 0 && (
            <button
              className="subtle-icon-btn"
              onClick={onOpenBroadcast}
              title="Broadcast command to projects (Ctrl+Shift+B)"
              aria-label="Broadcast command"
            >
              <Radio size={13} />
            </button>
          )}
          <button
            className="subtle-icon-btn"
            onClick={onAddProjects}
            title="Add project folder (Ctrl+Shift+O)"
            aria-label="Add project folder"
          >
            <FolderPlus size={14} />
          </button>
        </div>
      </div>

      {projects.length > 4 && (
        <div className="sidebar-filter">
          <Search size={12} className="filter-icon" />
          <input
            type="text"
            placeholder="Filter workspaces"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="subtle-icon-btn xs" onClick={() => setQuery('')}>
              <X size={11} />
            </button>
          )}
        </div>
      )}

      <div className="project-list" role="list">
        {filtered.map((project) => {
          const isActive = project.id === activeProjectId;
          const shellCount = shellCountByProject[project.id] ?? 0;
          const hasUnread = Boolean(unreadByProject[project.id]) && !isActive;
          const meta = projectMetaMap[project.id];

          return (
            <div
              key={project.id}
              role="listitem"
              className={`project-row ${isActive ? 'active' : ''}`}
              onClick={() => onSelectProject(project.id)}
              title={project.path}
            >
              <span
                className={`dot-sm ${
                  hasUnread ? 'unread' : shellCount > 0 ? 'live' : 'idle'
                }`}
              />

              <div className="project-row-main">
                <span className="project-row-name">{project.name}</span>
                {meta?.gitBranch && (
                  <span className="project-row-branch">{meta.gitBranch}</span>
                )}
              </div>

              <div className="project-row-right">
                {shellCount > 0 && (
                  <span className="project-shell-count tabular">{shellCount}</span>
                )}

                <div className="project-row-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="subtle-icon-btn xs"
                    onClick={() => onNewShellForProject(project.id)}
                    title="New PowerShell tab"
                  >
                    <Plus size={12} />
                  </button>
                  <button
                    className="subtle-icon-btn xs"
                    onClick={() => void window.consolidator.projects.openInExplorer(project.path)}
                    title="Reveal in File Explorer"
                  >
                    <FolderOpen size={11} />
                  </button>
                  <button
                    className="subtle-icon-btn xs danger"
                    onClick={() => onRemoveProject(project.id)}
                    title="Remove workspace"
                  >
                    <X size={11} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="sidebar-footer">
        <button className="sidebar-add-row" onClick={onAddProjects}>
          <Plus size={13} />
          <span>Add project folder</span>
        </button>
      </div>
    </aside>
  );
};
