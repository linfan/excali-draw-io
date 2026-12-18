import { lazy, Suspense } from 'react';
import type { EditorHandle, ShortcutAction, Tab } from '../types';
import { Spinner } from './Spinner';

const ExcalidrawEditor = lazy(() => import('./ExcalidrawEditor'));
const DrawioEditor = lazy(() => import('./DrawioEditor'));

interface EditorPaneProps {
  tabs: Tab[];
  activeTabId: string | null;
  onRegister: (tabId: string, handle: EditorHandle) => () => void;
  onDirtyChange: (tabId: string, dirty: boolean) => void;
  onShortcut: (action: ShortcutAction) => void;
}

function EditorFallback({ label }: { label: string }) {
  return (
    <div className="editor-fallback">
      <Spinner size={22} />
      <span>{label}</span>
    </div>
  );
}

export function EditorPane({
  tabs,
  activeTabId,
  onRegister,
  onDirtyChange,
  onShortcut,
}: EditorPaneProps) {
  return (
    <div className="editor-pane" data-testid="editor-pane">
      {tabs
        .filter((tab) => tab.mounted)
        .map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <div
              key={tab.id}
              className={`editor-tab-pane${isActive ? ' active' : ''}`}
              aria-hidden={!isActive}
              inert={!isActive ? true : undefined}
              data-testid="editor-tab-pane"
              data-tab-id={tab.id}
              data-tab-kind={tab.kind}
              data-active={isActive ? 'true' : 'false'}
            >
              <Suspense
                fallback={
                  <EditorFallback
                    label={
                      tab.kind === 'excalidraw' ? '正在加载 Excalidraw…' : '正在加载 draw.io…'
                    }
                  />
                }
              >
                {tab.kind === 'excalidraw' ? (
                  <ExcalidrawEditor
                    tabId={tab.id}
                    initialContent={tab.initialContent}
                    name={tab.name}
                    onRegister={onRegister}
                    onDirtyChange={onDirtyChange}
                  />
                ) : (
                  <DrawioEditor
                    tabId={tab.id}
                    initialContent={tab.initialContent}
                    name={tab.name}
                    onRegister={onRegister}
                    onDirtyChange={onDirtyChange}
                    onShortcut={onShortcut}
                  />
                )}
              </Suspense>
            </div>
          );
        })}
    </div>
  );
}
