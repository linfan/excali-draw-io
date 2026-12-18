import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  FileUp,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Save,
  X,
} from 'lucide-react';
import type { DocKind, Tab } from '../types';
import { DocTypeIcon } from './TypeIcon';
import { NewMenuItems } from './NewMenuItems';
import { shortcutLabel } from '../lib/platform';

interface ToolbarProps {
  activeTab: Tab | null;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewTab: (kind: DocKind) => void;
  onSave: () => void;
  onSaveAs: () => void;
  onCloseActive: () => void;
}

type MenuName = 'new' | 'save' | null;

export function Toolbar({
  activeTab,
  sidebarOpen,
  onToggleSidebar,
  onOpenFile,
  onOpenFolder,
  onNewTab,
  onSave,
  onSaveAs,
  onCloseActive,
}: ToolbarProps) {
  const [openMenu, setOpenMenu] = useState<MenuName>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openMenu]);

  const toggleMenu = (name: Exclude<MenuName, null>) => {
    setOpenMenu((current) => (current === name ? null : name));
  };

  const pickNew = (kind: DocKind) => {
    setOpenMenu(null);
    onNewTab(kind);
  };

  const saveAs = () => {
    setOpenMenu(null);
    onSaveAs();
  };

  const closeActive = () => {
    setOpenMenu(null);
    onCloseActive();
  };

  const saveEmphasis = activeTab && (activeTab.dirty || !activeTab.filePath);

  return (
    <div className="toolbar" ref={rootRef}>
      <button
        type="button"
        className={`icon-btn toolbar-sidebar-btn${sidebarOpen ? ' active' : ''}`}
        title={sidebarOpen ? '隐藏侧栏' : '显示侧栏'}
        aria-label={sidebarOpen ? '隐藏侧栏' : '显示侧栏'}
        aria-pressed={sidebarOpen}
        onClick={onToggleSidebar}
      >
        {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
      </button>

      <div className="toolbar-doc">
        {activeTab ? (
          <>
            <DocTypeIcon kind={activeTab.kind} size={20} />
            <span className="toolbar-doc-name" data-testid="active-doc-name">
              {activeTab.name}
            </span>
            {activeTab.dirty ? (
              <span className="status-pill dirty" data-testid="doc-status">
                <span className="status-dot" />
                未保存
              </span>
            ) : activeTab.filePath ? (
              <span className="status-pill saved" data-testid="doc-status">
                <Check size={12} strokeWidth={2.6} />
                已保存
              </span>
            ) : (
              <span className="status-pill neutral" data-testid="doc-status">
                新文件
              </span>
            )}
            <span
              className="toolbar-doc-path"
              title={activeTab.filePath ?? '尚未保存到磁盘'}
              data-testid="active-doc-path"
            >
              {activeTab.filePath ?? '尚未保存到磁盘'}
            </span>
          </>
        ) : (
          <span className="toolbar-placeholder">Excalidraw 与 draw.io 本地编辑器</span>
        )}
      </div>

      <div className="toolbar-actions">
        <button
          type="button"
          className="tb-btn"
          title={`打开文件 (${shortcutLabel('o')})`}
          data-testid="toolbar-open-file"
          onClick={onOpenFile}
        >
          <FileUp size={16} />
          <span className="tb-label">打开文件</span>
        </button>
        <button
          type="button"
          className="tb-btn"
          title="打开文件夹"
          data-testid="toolbar-open-folder"
          onClick={onOpenFolder}
        >
          <FolderOpen size={16} />
          <span className="tb-label">打开文件夹</span>
        </button>

        <span className="tb-divider" aria-hidden="true" />

        <div className="menu-anchor">
          <button
            type="button"
            className={`tb-btn tb-menu-trigger${openMenu === 'new' ? ' open' : ''}`}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'new'}
            title="新建文件"
            data-testid="toolbar-new"
            onClick={() => toggleMenu('new')}
          >
            <Plus size={16} strokeWidth={2.2} />
            <span className="tb-label">新建</span>
            <ChevronDown size={14} className="tb-caret" />
          </button>
          {openMenu === 'new' && (
            <div className="menu-popover menu-popover-right" role="menu" aria-label="新建文件">
              <NewMenuItems
                onPick={pickNew}
                hints={{ excalidraw: shortcutLabel('n'), drawio: shortcutLabel('n', true) }}
              />
            </div>
          )}
        </div>

        <div
          className={`save-group${saveEmphasis ? ' emphasized' : ''}${!activeTab ? ' is-disabled' : ''}`}
        >
          <button
            type="button"
            className="tb-btn tb-save-main"
            title={`保存 (${shortcutLabel('s')})`}
            data-testid="toolbar-save"
            disabled={!activeTab}
            onClick={() => {
              setOpenMenu(null);
              onSave();
            }}
          >
            <Save size={16} />
            <span className="tb-label">保存</span>
          </button>
          <button
            type="button"
            className={`tb-btn tb-save-caret${openMenu === 'save' ? ' open' : ''}`}
            aria-label="更多保存选项"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'save'}
            title="更多保存选项"
            data-testid="toolbar-save-menu"
            disabled={!activeTab}
            onClick={() => toggleMenu('save')}
          >
            <ChevronDown size={14} />
          </button>
          {openMenu === 'save' && activeTab && (
            <div className="menu-popover menu-popover-right" role="menu" aria-label="保存选项">
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-compact"
                onClick={() => {
                  setOpenMenu(null);
                  onSave();
                }}
              >
                <Save size={17} />
                <span className="menu-item-text">
                  <span className="menu-item-title">保存</span>
                </span>
                <kbd className="menu-kbd">{shortcutLabel('s')}</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-compact"
                data-testid="save-as"
                onClick={saveAs}
              >
                <Save size={17} />
                <span className="menu-item-text">
                  <span className="menu-item-title">另存为…</span>
                </span>
                <kbd className="menu-kbd">{shortcutLabel('s', true)}</kbd>
              </button>
              <div className="menu-separator" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-compact"
                data-testid="close-tab"
                onClick={closeActive}
              >
                <X size={17} />
                <span className="menu-item-text">
                  <span className="menu-item-title">关闭标签页</span>
                </span>
                <kbd className="menu-kbd">{shortcutLabel('w')}</kbd>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
