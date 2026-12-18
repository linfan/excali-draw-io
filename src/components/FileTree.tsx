import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { DirEntry } from '../types';
import type { FolderTreeApi } from '../hooks/useFolderTree';
import { DocTypeIcon } from './TypeIcon';
import { Spinner } from './Spinner';
import { splitNameForEditing } from '../lib/path';

interface FileTreeProps {
  tree: FolderTreeApi;
  rootPath: string;
  activeFilePath: string | null;
  openFilePaths: Set<string>;
  onOpenFile: (entry: DirEntry) => void;
  onUnsupportedClick: (entry: DirEntry) => void;
  onRenameEntry: (entry: DirEntry, newName: string) => Promise<boolean>;
  onRequestDelete: (entry: DirEntry) => void;
}

interface TreeSharedProps {
  tree: FolderTreeApi;
  activeFilePath: string | null;
  openFilePaths: Set<string>;
  renamingPath: string | null;
  onStartRename: (entry: DirEntry) => void;
  onCancelRename: () => void;
  onCommitRename: (entry: DirEntry, newName: string) => Promise<boolean>;
  onOpenFile: (entry: DirEntry) => void;
  onUnsupportedClick: (entry: DirEntry) => void;
  onRequestDelete: (entry: DirEntry) => void;
  onContextMenu: (event: React.MouseEvent, entry: DirEntry) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  entry: DirEntry;
}

export function FileTree({
  tree,
  rootPath,
  activeFilePath,
  openFilePaths,
  onOpenFile,
  onUnsupportedClick,
  onRenameEntry,
  onRequestDelete,
}: FileTreeProps) {
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = (event: Event) => {
      if (event.type === 'pointerdown' && menuRef.current?.contains(event.target as Node)) return;
      setContextMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('contextmenu', close, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', close, true);
      window.removeEventListener('contextmenu', close, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [contextMenu]);

  const openContextMenu = (event: React.MouseEvent, entry: DirEntry) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      x: Math.min(event.clientX, window.innerWidth - 190),
      y: Math.min(event.clientY, window.innerHeight - 150),
      entry,
    });
  };

  const startRename = (entry: DirEntry) => {
    setContextMenu(null);
    setRenamingPath(entry.path);
  };

  const cancelRename = () => setRenamingPath(null);

  const commitRename = async (entry: DirEntry, newName: string): Promise<boolean> => {
    const ok = await onRenameEntry(entry, newName);
    if (ok) setRenamingPath(null);
    return ok;
  };

  const rootEntries = tree.children[rootPath];
  const shared: TreeSharedProps = {
    tree,
    activeFilePath,
    openFilePaths,
    renamingPath,
    onStartRename: startRename,
    onCancelRename: cancelRename,
    onCommitRename: commitRename,
    onOpenFile,
    onUnsupportedClick,
    onRequestDelete: (entry) => {
      setContextMenu(null);
      onRequestDelete(entry);
    },
    onContextMenu: openContextMenu,
  };

  const menuEntry = contextMenu?.entry;
  const menuEntryKind = menuEntry?.kind ?? null;

  return (
    <div className="file-tree" data-testid="file-tree">
      {rootEntries !== undefined && rootEntries.length === 0 ? (
        <div className="tree-empty-root">
          <Folder size={26} strokeWidth={1.5} />
          <span>这个文件夹是空的</span>
        </div>
      ) : (
        <div className="tree-nodes" role="tree" aria-label="文件夹内容">
          <TreeNodes dir={rootPath} depth={0} {...shared} />
        </div>
      )}

      {contextMenu &&
        menuEntry &&
        createPortal(
          <div
            ref={menuRef}
            className="context-menu"
            role="menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onContextMenu={(event) => event.preventDefault()}
            data-testid="tree-context-menu"
          >
            {!menuEntry.isDir && menuEntryKind && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="context-item"
                  onClick={() => {
                    setContextMenu(null);
                    onOpenFile(menuEntry);
                  }}
                >
                  <span className="context-icon">
                    <DocTypeIcon kind={menuEntryKind} size={16} />
                  </span>
                  打开
                </button>
                <div className="menu-separator" role="separator" />
              </>
            )}
            <button
              type="button"
              role="menuitem"
              className="context-item"
              data-testid="context-rename"
              onClick={() => startRename(menuEntry)}
            >
              <span className="context-icon">
                <Pencil size={15} />
              </span>
              重命名
            </button>
            <button
              type="button"
              role="menuitem"
              className="context-item danger"
              data-testid="context-delete"
              onClick={() => {
                setContextMenu(null);
                onRequestDelete(menuEntry);
              }}
            >
              <span className="context-icon">
                <Trash2 size={15} />
              </span>
              删除
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

function TreeNodes({
  dir,
  depth,
  ...shared
}: TreeSharedProps & { dir: string; depth: number }) {
  const entries = shared.tree.children[dir];
  if (!entries) return null;
  return (
    <>
      {entries.map((entry) => (
        <TreeNodeItem key={entry.path} entry={entry} depth={depth} {...shared} />
      ))}
    </>
  );
}

function TreeNodeItem({
  entry,
  depth,
  ...shared
}: TreeSharedProps & { entry: DirEntry; depth: number }) {
  const {
    tree,
    activeFilePath,
    openFilePaths,
    renamingPath,
    onStartRename,
    onCancelRename,
    onCommitRename,
    onOpenFile,
    onUnsupportedClick,
    onRequestDelete,
    onContextMenu,
  } = shared;

  const isRenaming = renamingPath === entry.path;
  const isExpanded = Boolean(tree.expanded[entry.path]);
  const isLoading = Boolean(tree.loading[entry.path]);
  const isActive = !entry.isDir && entry.path === activeFilePath;
  const isOpen = !entry.isDir && openFilePaths.has(entry.path);
  const supported = entry.isDir || entry.kind !== null;
  const rowPadding = 8 + depth * 16;

  if (isRenaming) {
    return (
      <RenameInput
        entry={entry}
        paddingLeft={rowPadding + 20}
        onCancel={onCancelRename}
        onCommit={(value) => onCommitRename(entry, value)}
      />
    );
  }

  const activate = () => {
    if (entry.isDir) {
      void tree.toggleDir(entry.path);
    } else if (entry.kind) {
      onOpenFile(entry);
    } else {
      onUnsupportedClick(entry);
    }
  };

  const children = tree.children[entry.path];
  const showChildren = entry.isDir && isExpanded;

  return (
    <>
      <div
        role="treeitem"
        aria-expanded={entry.isDir ? isExpanded : undefined}
        aria-selected={isActive}
        tabIndex={0}
        className={[
          'tree-row',
          entry.isDir ? 'is-dir' : 'is-file',
          isActive ? 'active' : '',
          isOpen && !isActive ? 'open' : '',
          !supported ? 'unsupported' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={{ paddingLeft: rowPadding }}
        data-testid="tree-row"
        data-entry-name={entry.name}
        data-entry-path={entry.path}
        data-entry-kind={entry.kind ?? (entry.isDir ? 'dir' : 'other')}
        title={entry.isDir ? entry.name : `${entry.path}${!entry.kind ? '（不支持的文件类型）' : ''}`}
        onClick={activate}
        onContextMenu={(event) => onContextMenu(event, entry)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate();
          } else if (event.key === 'F2') {
            event.preventDefault();
            event.stopPropagation();
            onStartRename(entry);
          } else if (event.key === 'Delete') {
            event.preventDefault();
            event.stopPropagation();
            onRequestDelete(entry);
          }
        }}
      >
        {entry.isDir ? (
          <ChevronRight
            size={14}
            className={`tree-chevron${isExpanded ? ' expanded' : ''}`}
            aria-hidden="true"
          />
        ) : (
          <span className="tree-chevron-spacer" aria-hidden="true" />
        )}
        <span className="tree-icon" aria-hidden="true">
          {entry.isDir ? (
            isExpanded ? (
              <FolderOpen size={17} />
            ) : (
              <Folder size={17} />
            )
          ) : entry.kind ? (
            <DocTypeIcon kind={entry.kind} size={18} />
          ) : (
            <FileText size={15} />
          )}
        </span>
        <span className="tree-label">{entry.name}</span>
        {isOpen && !isActive && <span className="tree-open-dot" title="已在标签页中打开" />}
        <span className="tree-actions">
          <button
            type="button"
            className="tree-action"
            title="重命名"
            aria-label={`重命名 ${entry.name}`}
            data-testid="tree-rename"
            onClick={(event) => {
              event.stopPropagation();
              onStartRename(entry);
            }}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="tree-action danger"
            title="删除"
            aria-label={`删除 ${entry.name}`}
            data-testid="tree-delete"
            onClick={(event) => {
              event.stopPropagation();
              onRequestDelete(entry);
            }}
          >
            <Trash2 size={13} />
          </button>
        </span>
      </div>
      {showChildren && (
        <div role="group">
          {children === undefined ? (
            <div className="tree-hint-row" style={{ paddingLeft: rowPadding + 36 }}>
              {isLoading ? (
                <>
                  <Spinner size={12} />
                  <span>加载中…</span>
                </>
              ) : (
                <span>展开以加载</span>
              )}
            </div>
          ) : children.length === 0 ? (
            <div className="tree-hint-row empty" style={{ paddingLeft: rowPadding + 36 }}>
              空文件夹
            </div>
          ) : (
            <TreeNodes dir={entry.path} depth={depth + 1} {...shared} />
          )}
        </div>
      )}
    </>
  );
}

function RenameInput({
  entry,
  paddingLeft,
  onCancel,
  onCommit,
}: {
  entry: DirEntry;
  paddingLeft: number;
  onCancel: () => void;
  onCommit: (newName: string) => Promise<boolean>;
}) {
  const [value, setValue] = useState(entry.name);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef<'idle' | 'submitting' | 'cancelled'>('idle');

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.focus();
    const { stem } = splitNameForEditing(entry.name);
    input.setSelectionRange(0, stem.length);
  }, [entry.name]);

  const submit = async () => {
    if (stateRef.current !== 'idle') return;
    if (value.trim() === entry.name) {
      stateRef.current = 'cancelled';
      onCancel();
      return;
    }
    stateRef.current = 'submitting';
    const ok = await onCommit(value);
    if (!ok) {
      stateRef.current = 'idle';
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  };

  let icon: ReactNode;
  if (entry.isDir) {
    icon = <Folder size={17} />;
  } else if (entry.kind) {
    icon = <DocTypeIcon kind={entry.kind} size={18} />;
  } else {
    icon = <FileText size={15} />;
  }

  return (
      <div
        className="tree-renaming-row"
        style={{ paddingLeft: paddingLeft }}
      >
        <span className="tree-renaming-icon" aria-hidden="true">
          {icon}
        </span>
        <input
          ref={inputRef}
          className="rename-input"
          value={value}
        spellCheck={false}
        autoComplete="off"
        aria-label={`重命名 ${entry.name}`}
        data-testid="rename-input"
        onChange={(event) => setValue(event.target.value)}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            event.preventDefault();
            void submit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            stateRef.current = 'cancelled';
            onCancel();
          }
        }}
        onBlur={() => {
          void submit();
        }}
      />
    </div>
  );
}
