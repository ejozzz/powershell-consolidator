import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import type { ShellEngine } from '../types';

export interface TerminalPaneHandle {
  clear: () => void;
  focus: () => void;
  search: (query: string, direction: 'next' | 'prev') => void;
  echoAndRun: (command: string) => void;
}

export type PaneSlot = 'hidden' | 'full' | 'left' | 'right';

interface TerminalPaneProps {
  sessionId: string;
  engine: ShellEngine;
  fontSize: number;
  slot: PaneSlot;
  focused?: boolean;
  onFocus?: () => void;
  onRequestFind?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onZoomReset?: () => void;
  onRegisterHandle: (sessionId: string, handle: TerminalPaneHandle | null) => void;
  onOutputActivity: (sessionId: string) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  hasSelection: boolean;
}

export const TerminalPane: React.FC<TerminalPaneProps> = ({
  sessionId,
  engine,
  fontSize,
  slot,
  focused = false,
  onFocus,
  onRequestFind,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onRegisterHandle,
  onOutputActivity,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const searchRef = useRef<SearchAddon | null>(null);
  const engineRef = useRef<ShellEngine>(engine);
  const visibleRef = useRef<boolean>(slot !== 'hidden');
  const [menu, setMenu] = useState<ContextMenuState | null>(null);

  const inputBufferRef = useRef<string>('');
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef<number>(-1);

  engineRef.current = engine;
  visibleRef.current = slot !== 'hidden';

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'bar',
      cursorWidth: 2,
      fontFamily: "'Cascadia Code', 'JetBrains Mono', 'Consolas', monospace",
      fontSize: 13,
      lineHeight: 1.38,
      letterSpacing: 0,
      scrollback: 10000,
      theme: {
        background: '#0c0c0e',
        foreground: '#e4e4e7',
        cursor: '#e4e4e7',
        cursorAccent: '#0c0c0e',
        selectionBackground: 'rgba(255, 255, 255, 0.16)',
        black: '#18181b',
        red: '#e5534b',
        green: '#57ab5a',
        yellow: '#c69026',
        blue: '#539bf5',
        magenta: '#b083f0',
        cyan: '#39c5cf',
        white: '#d4d4d8',
        brightBlack: '#71717a',
        brightRed: '#ff7b72',
        brightGreen: '#6bc46d',
        brightYellow: '#daaa3f',
        brightBlue: '#6cb6ff',
        brightMagenta: '#dcbdfb',
        brightCyan: '#56d4dd',
        brightWhite: '#f4f4f5',
      },
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    const searchAddon = new SearchAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(searchAddon);
    term.open(container);

    termRef.current = term;
    fitRef.current = fitAddon;
    searchRef.current = searchAddon;

    const safeFit = () => {
      try {
        if (!visibleRef.current) return;
        fitAddon.fit();
        void window.consolidator.shell.resize(sessionId, term.cols, term.rows);
      } catch {
        // ignore layout race
      }
    };

    const replaceInputLine = (nextValue: string) => {
      const prevLen = inputBufferRef.current.length;
      if (prevLen > 0) {
        term.write('\b \b'.repeat(prevLen));
      }
      inputBufferRef.current = nextValue;
      if (nextValue.length > 0) {
        term.write(nextValue);
      }
    };

    const submitPipeCommand = (cmd: string) => {
      if (cmd.trim().length > 0) {
        const hist = historyRef.current;
        if (hist[hist.length - 1] !== cmd) {
          hist.push(cmd);
          if (hist.length > 200) hist.shift();
        }
      }
      historyIndexRef.current = -1;
      inputBufferRef.current = '';
      void window.consolidator.shell.executeLine(sessionId, cmd);
    };

    const dataDisposable = term.onData((data) => {
      if (engineRef.current === 'pty') {
        void window.consolidator.shell.write(sessionId, data);
        return;
      }

      if (data === '\r') {
        term.write('\r\n');
        submitPipeCommand(inputBufferRef.current);
        return;
      }

      if (data === '\x03') {
        if (inputBufferRef.current.length > 0) {
          inputBufferRef.current = '';
          term.write('^C\r\n');
          void window.consolidator.shell.executeLine(sessionId, '');
        } else {
          void window.consolidator.shell.interrupt(sessionId);
        }
        return;
      }

      if (data === '\x0c') {
        term.clear();
        void window.consolidator.shell.executeLine(sessionId, '');
        return;
      }

      if (data === '\x15') {
        replaceInputLine('');
        return;
      }

      if (data === '\x7f' || data === '\b') {
        if (inputBufferRef.current.length > 0) {
          inputBufferRef.current = inputBufferRef.current.slice(0, -1);
          term.write('\b \b');
        }
        return;
      }

      if (data === '\x1b[A') {
        const hist = historyRef.current;
        if (hist.length === 0) return;
        const nextIdx =
          historyIndexRef.current === -1
            ? hist.length - 1
            : Math.max(0, historyIndexRef.current - 1);
        historyIndexRef.current = nextIdx;
        replaceInputLine(hist[nextIdx]);
        return;
      }

      if (data === '\x1b[B') {
        const hist = historyRef.current;
        if (historyIndexRef.current === -1) return;
        if (historyIndexRef.current >= hist.length - 1) {
          historyIndexRef.current = -1;
          replaceInputLine('');
        } else {
          historyIndexRef.current += 1;
          replaceInputLine(hist[historyIndexRef.current]);
        }
        return;
      }

      if (data.startsWith('\x1b')) return;

      if (data.includes('\r') || data.includes('\n')) {
        const lines = data.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
        lines.forEach((line, idx) => {
          if (idx < lines.length - 1) {
            const full = inputBufferRef.current + line;
            term.write(line + '\r\n');
            submitPipeCommand(full);
          } else if (line.length > 0) {
            inputBufferRef.current += line;
            term.write(line);
          }
        });
        return;
      }

      inputBufferRef.current += data;
      term.write(data);
    });

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const menuW = 180;
      const menuH = 236;
      const x = Math.min(e.clientX, window.innerWidth - menuW - 8);
      const y = Math.min(e.clientY, window.innerHeight - menuH - 8);
      setMenu({
        x: Math.max(8, x),
        y: Math.max(8, y),
        hasSelection: Boolean(term.getSelection()),
      });
    };
    container.addEventListener('contextmenu', handleContextMenu);

    const removeDataListener = window.consolidator.shell.onData((payload) => {
      if (payload.sessionId !== sessionId) return;
      term.write(payload.data);
      onOutputActivity(sessionId);
    });

    const removeExitListener = window.consolidator.shell.onExit((payload) => {
      if (payload.sessionId !== sessionId) return;
      term.write(
        `\r\n\x1b[90m[process exited with code ${payload.code ?? 0}]\x1b[0m\r\n`
      );
    });

    const resizeObserver = new ResizeObserver(() => {
      safeFit();
    });
    resizeObserver.observe(container);

    onRegisterHandle(sessionId, {
      clear: () => term.clear(),
      focus: () => term.focus(),
      search: (q, dir) => {
        if (!q) return;
        if (dir === 'next') searchAddon.findNext(q);
        else searchAddon.findPrevious(q);
      },
      echoAndRun: (cmd) => {
        if (engineRef.current === 'pty') {
          void window.consolidator.shell.executeLine(sessionId, cmd);
        } else {
          replaceInputLine(cmd);
          term.write('\r\n');
          submitPipeCommand(cmd);
        }
        term.focus();
      },
    });

    requestAnimationFrame(safeFit);

    return () => {
      onRegisterHandle(sessionId, null);
      resizeObserver.disconnect();
      container.removeEventListener('contextmenu', handleContextMenu);
      dataDisposable.dispose();
      removeDataListener();
      removeExitListener();
      term.dispose();
    };
  }, [sessionId]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    if (term.options.fontSize !== fontSize) {
      term.options.fontSize = fontSize;
      if (slot !== 'hidden') {
        requestAnimationFrame(() => {
          try {
            fitRef.current?.fit();
            void window.consolidator.shell.resize(sessionId, term.cols, term.rows);
          } catch {
            // ignore
          }
        });
      }
    }
  }, [fontSize, slot, sessionId]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const handleCopy = async () => {
    const sel = termRef.current?.getSelection();
    if (sel) {
      await navigator.clipboard.writeText(sel);
      termRef.current?.clearSelection();
    }
    setMenu(null);
    termRef.current?.focus();
  };

  const handlePaste = async () => {
    const clip = await navigator.clipboard.readText();
    if (clip) {
      if (engineRef.current === 'pty') {
        void window.consolidator.shell.write(sessionId, clip);
      } else {
        inputBufferRef.current += clip;
        termRef.current?.write(clip);
      }
    }
    setMenu(null);
    termRef.current?.focus();
  };

  useEffect(() => {
    if (slot !== 'hidden' && fitRef.current && termRef.current) {
      requestAnimationFrame(() => {
        try {
          fitRef.current?.fit();
          if (termRef.current) {
            void window.consolidator.shell.resize(
              sessionId,
              termRef.current.cols,
              termRef.current.rows
            );
            if (focused) {
              termRef.current.focus();
            }
          }
        } catch {
          // ignore
        }
      });
    }
  }, [slot, focused, sessionId]);

  const isSplit = slot === 'left' || slot === 'right';
  const slotClass =
    slot === 'hidden'
      ? ''
      : isSplit
      ? `visible is-split slot-${slot} ${focused ? 'is-focused' : ''}`
      : 'visible';

  return (
    <div
      className={`terminal-pane-host ${slotClass}`}
      onMouseDown={() => {
        if (slot !== 'hidden') onFocus?.();
      }}
    >
      <div ref={containerRef} className="terminal-pane-inner" />

      {menu && (
        <div
          className="term-context-menu"
          style={{ left: menu.x, top: menu.y }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <button
            className="term-menu-item"
            disabled={!menu.hasSelection}
            onClick={() => void handleCopy()}
          >
            <span>Copy</span>
            <kbd className="kbd">Ctrl+C</kbd>
          </button>
          <button className="term-menu-item" onClick={() => void handlePaste()}>
            <span>Paste</span>
            <kbd className="kbd">Ctrl+V</kbd>
          </button>
          <button
            className="term-menu-item"
            onClick={() => {
              termRef.current?.selectAll();
              setMenu(null);
              termRef.current?.focus();
            }}
          >
            <span>Select All</span>
          </button>
          <div className="term-menu-sep" />
          <button
            className="term-menu-item"
            onClick={() => {
              setMenu(null);
              onRequestFind?.();
            }}
          >
            <span>Find in Output</span>
          </button>
          <button
            className="term-menu-item"
            onClick={() => {
              termRef.current?.clear();
              setMenu(null);
              termRef.current?.focus();
            }}
          >
            <span>Clear Output</span>
          </button>
          <div className="term-menu-sep" />
          <button
            className="term-menu-item"
            onClick={() => {
              setMenu(null);
              onZoomIn?.();
            }}
          >
            <span>Zoom In</span>
            <kbd className="kbd">Ctrl++</kbd>
          </button>
          <button
            className="term-menu-item"
            onClick={() => {
              setMenu(null);
              onZoomOut?.();
            }}
          >
            <span>Zoom Out</span>
            <kbd className="kbd">Ctrl+-</kbd>
          </button>
          <button
            className="term-menu-item"
            onClick={() => {
              setMenu(null);
              onZoomReset?.();
            }}
          >
            <span>Reset Zoom</span>
            <kbd className="kbd">Ctrl+0</kbd>
          </button>
        </div>
      )}
    </div>
  );
};
