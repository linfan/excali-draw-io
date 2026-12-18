import type React from 'react';
import {
  FolderOpen,
  PanelLeftClose,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import type { DirEntry } from '../types';
import type { FolderTreeApi } from '../hooks/useFolderTree';
import { getBaseName } from '../lib/path';
import { FileTree } from './FileTree';
import { Spinner } from './Spinner';

interface SidebarProps {
  tree: FolderTreeApi;
  width: number;
  activeFilePath: string | null;
  openFilePaths: Set<string>;
  onResizeStart: (event: React.PointerEvent<HTMLDivElement>) => void;
  onOpenFolder: () => void;
  onCloseSidebar: () => void;
  onOpenFile: (entry: DirEntry) => void;
  onUnsupportedClick: (entry: DirEntry) => void;
  onRenameEntry: (entry: DirEntry, newName: string) => Promise<boolean>;
  onRequestDelete: (entry: DirEntry) => void;
}

export function Sidebar({
  tree,
  width,
  activeFilePath,
  openFilePaths,
  onResizeStart,
  onOpenFolder,
  onCloseSidebar,
  onOpenFile,
  onUnsupportedClick,
  onRenameEntry,
  onRequestDelete,
}: SidebarProps) {
  const { rootPath, rootError, refreshing, loading, children } = tree;
  const rootName = rootPath ? getBaseName(rootPath) || rootPath : '文件夹';
  const rootEntries = rootPath ? children[rootPath] : undefined;
  const rootLoading = Boolean(rootPath && loading[rootPath] && rootEntries === undefined);
  const canRefresh = Boolean(rootPath && !rootError && rootEntries !== undefined);

  return (
    <aside className="sidebar" style={{ width }} data-testid="sidebar" aria-label="文件夹">
      <div className="sidebar-header">
        <div className="sidebar-heading">
          {rootPath && !rootError ? (
            <FolderOpen size={16} className="sidebar-heading-icon" />
          ) : (
            <FolderOpen size={16} className="sidebar-heading-icon muted" />
          )}
          <span className="sidebar-title" title={rootPath ?? '文件夹'} data-testid="sidebar-root-name">
            {rootPath && !rootError ? rootName : '文件夹'}
          </span>
        </div>
        <div className="sidebar-header-actions">
          {canRefresh && (
            <button
              type="button"
              className="icon-btn sm"
              title="刷新文件夹"
              aria-label="刷新文件夹"
              data-testid="sidebar-refresh"
              disabled={refreshing}
              onClick={() => void tree.refreshAll()}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn sm"
            title={rootPath ? '打开其他文件夹' : '打开文件夹'}
            aria-label={rootPath ? '打开其他文件夹' : '打开文件夹'}
            data-testid="sidebar-open-folder"
            onClick={onOpenFolder}
          >
            <FolderOpen size={15} />
          </button>
          <button
            type="button"
            className="icon-btn sm"
            title="隐藏侧栏"
            aria-label="隐藏侧栏"
            onClick={onCloseSidebar}
          >
            <PanelLeftClose size={16} />
          </button>
        </div>
      </div>

      <div className="sidebar-body">
        {!rootPath ? (
          <div className="sidebar-empty" data-testid="sidebar-empty">
            <div className="sidebar-empty-icon">
              <FolderOpen size={26} />
            </div>
            <p className="sidebar-empty-title">浏览本地文件夹</p>
            <p className="sidebar-empty-desc">
              打开一个目录，在树状列表中浏览并管理 .excalidraw 与 .drawio 文件。
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-testid="sidebar-empty-open-folder"
              onClick={onOpenFolder}
            >
              <FolderOpen size={15} />
              打开文件夹
            </button>
          </div>
        ) : rootError ? (
          <div className="sidebar-error" data-testid="sidebar-error">
            <div className="sidebar-error-icon">
              <TriangleAlert size={20} />
            </div>
            <p className="sidebar-error-title">无法打开文件夹</p>
            <p className="sidebar-error-detail">{rootError}</p>
            <div className="sidebar-error-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void tree.openRoot(rootPath)}
              >
                重试
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenFolder}>
                选择其他文件夹
              </button>
            </div>
          </div>
        ) : rootLoading ? (
          <div className="sidebar-loading">
            <Spinner size={16} />
            <span>正在读取文件夹…</span>
          </div>
        ) : (
          <FileTree
            key={rootPath}
            tree={tree}
            rootPath={rootPath}
            activeFilePath={activeFilePath}
            openFilePaths={openFilePaths}
            onOpenFile={onOpenFile}
            onUnsupportedClick={onUnsupportedClick}
            onRenameEntry={onRenameEntry}
            onRequestDelete={onRequestDelete}
          />
        )}
      </div>

      {rootPath && !rootError && rootEntries !== undefined && (
        <div className="sidebar-footer">
          <span>点击打开文件 · 右键可重命名或删除</span>
        </div>
      )}

      <div
        className="sidebar-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label="调整侧栏宽度"
        title="拖动调整侧栏宽度"
        onPointerDown={onResizeStart}
      />
    </aside>
  );
}
