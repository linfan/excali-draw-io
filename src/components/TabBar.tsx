import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { DocKind, Tab } from '../types';
import { BrandMark, DocTypeIcon } from './TypeIcon';
import { NewMenuItems } from './NewMenuItems';

interface TabBarProps {
  tabs: Tab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: (kind: DocKind) => void;
}

export function TabBar({ tabs, activeTabId, onSelectTab, onCloseTab, onNewTab }: TabBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!activeTabId) return;
    tabRefs.current.get(activeTabId)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId, tabs.length]);

  const pickNew = (kind: DocKind) => {
    setMenuOpen(false);
    onNewTab(kind);
  };

  return (
    <header className="tabbar">
      <div className="tabbar-brand" title="ExcaliDrawio">
        <BrandMark size={26} />
      </div>
      <div
        className="tab-strip"
        role="tablist"
        aria-label="打开的文件"
        ref={stripRef}
        onWheel={(event) => {
          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
            stripRef.current?.scrollBy({ left: event.deltaY });
          }
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              ref={(element) => {
                if (element) tabRefs.current.set(tab.id, element);
                else tabRefs.current.delete(tab.id);
              }}
              role="tab"
              tabIndex={isActive ? 0 : -1}
              aria-selected={isActive}
              data-testid="tab"
              data-tab-name={tab.name}
              className={`tab${isActive ? ' active' : ''}${tab.dirty ? ' dirty' : ''}`}
              title={`${tab.filePath ?? kindLabel(tab.kind)}${tab.dirty ? ' · 有未保存的更改' : ''}`}
              onClick={() => onSelectTab(tab.id)}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  onCloseTab(tab.id);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
            >
              <DocTypeIcon kind={tab.kind} size={17} />
              <span className="tab-name">{tab.name}</span>
              <span className="tab-status">
                {tab.dirty && <span className="tab-dot" aria-hidden="true" />}
                <button
                  type="button"
                  className="tab-close"
                  aria-label={`关闭 ${tab.name}`}
                  title="关闭标签页"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                >
                  <X size={13} strokeWidth={2.4} />
                </button>
              </span>
            </div>
          );
        })}
      </div>
      <div className="tabbar-new" ref={menuRef}>
        <button
          type="button"
          className={`icon-btn tabbar-new-btn${menuOpen ? ' open' : ''}`}
          aria-label="新建文件"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="新建文件"
          data-testid="tabbar-new"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Plus size={18} strokeWidth={2.2} />
        </button>
        {menuOpen && (
          <div className="menu-popover menu-popover-left" role="menu" aria-label="新建文件">
            <NewMenuItems onPick={pickNew} />
          </div>
        )}
      </div>
      <div className="tabbar-drag-space" />
    </header>
  );
}

function kindLabel(kind: DocKind): string {
  return kind === 'excalidraw' ? '未保存的 Excalidraw 文件' : '未保存的 draw.io 文件';
}
