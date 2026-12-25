import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { ProjectEntry } from '../types';
import {
  AnimatedDrawerIcon,
  AnimatedSidebarIcon,
  BrandMarkIcon,
  WinCloseIcon,
  WinMaximizeIcon,
  WinMinimizeIcon,
} from './Icons';

interface TitleBarProps {
  activeProject: ProjectEntry | null;
  sidebarOpen: boolean;
  drawerOpen: boolean;
  onToggleSidebar: () => void;
  onToggleDrawer: () => void;
  onOpenPalette: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  activeProject,
  sidebarOpen,
  drawerOpen,
  onToggleSidebar,
  onToggleDrawer,
  onOpenPalette,
}) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    void window.consolidator.window.isMaximized().then(setMaximized);
    return window.consolidator.window.onMaximizedChange(setMaximized);
  }, []);

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <button
          className={`chrome-btn ${sidebarOpen ? 'is-active' : ''}`}
          onClick={onToggleSidebar}
          title="Toggle Projects Sidebar (Ctrl+B)"
          aria-label="Toggle Projects Sidebar"
        >
          <AnimatedSidebarIcon size={15} active={sidebarOpen} />
        </button>

        <div className="brand-lockup">
          <BrandMarkIcon size={15} />
          <span className="brand-name">Consolidator</span>
        </div>
      </div>

      <div className="titlebar-center">
        <button
          className="command-trigger"
          onClick={onOpenPalette}
          title="Open Command Palette (Ctrl+K)"
        >
          <Search size={12} className="command-trigger-icon" />
          <span className="command-trigger-label">
            {activeProject ? activeProject.name : 'Search projects & commands...'}
          </span>
          <kbd className="kbd">Ctrl K</kbd>
        </button>
      </div>

      <div className="titlebar-right">
        <button
          className={`chrome-btn ${drawerOpen ? 'is-active' : ''}`}
          onClick={onToggleDrawer}
          title="Toggle Runbook & Scripts (Ctrl+J)"
          aria-label="Toggle Runbook Drawer"
        >
          <AnimatedDrawerIcon size={15} active={drawerOpen} />
        </button>

        <div className="window-controls">
          <button
            className="win-btn"
            onClick={() => void window.consolidator.window.minimize()}
            title="Minimize"
            aria-label="Minimize"
          >
            <WinMinimizeIcon />
          </button>
          <button
            className="win-btn"
            onClick={() => void window.consolidator.window.maximizeToggle()}
            title={maximized ? 'Restore' : 'Maximize'}
            aria-label={maximized ? 'Restore' : 'Maximize'}
          >
            <WinMaximizeIcon maximized={maximized} />
          </button>
          <button
            className="win-btn close"
            onClick={() => void window.consolidator.window.close()}
            title="Close"
            aria-label="Close"
          >
            <WinCloseIcon />
          </button>
        </div>
      </div>
    </header>
  );
};
