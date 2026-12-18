import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type {
  ActivePrompt,
  DirEntry,
  DocKind,
  EditorHandle,
  EditorSnapshot,
  PromptConfig,
  ShortcutAction,
  Tab,
  ToastMessage,
} from './types';
import * as bridge from './lib/bridge';
import { useFolderTree } from './hooks/useFolderTree';
import {
  ensureFileExtension,
  getBaseName,
  getDirName,
  isPathWithinOrEqual,
  joinPath,
  kindFromPath,
  remapPath,
  samePath,
  validateNewName,
} from './lib/path';
import { blankExcalidrawContent, validateExcalidrawContent, type ValidationResult } from './lib/excalidraw';
import { blankDrawioContent, validateDrawioContent } from './lib/drawio';
import { isMacPlatform } from './lib/platform';
import {
  addRecentFile,
  loadLastFolder,
  loadRecentFiles,
  removeRecentFile,
  removeRecentUnder,
  remapRecentFiles,
  saveLastFolder,
} from './lib/recent';
import { TabBar } from './components/TabBar';
import { Toolbar } from './components/Toolbar';
import { WelcomeScreen } from './components/WelcomeScreen';
import { Sidebar } from './components/Sidebar';
import { EditorPane } from './components/EditorPane';
import { PromptModal } from './components/PromptModal';
import { Toasts } from './components/Toasts';

const SIDEBAR_WIDTH_KEY = 'excalidrawio.sidebar-width.v1';
const DEFAULT_SIDEBAR_WIDTH = 280;
const MIN_SIDEBAR_WIDTH = 208;
const MAX_SIDEBAR_WIDTH = 480;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredSidebarWidth(): number {
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    const value = raw ? Number(raw) : NaN;
    if (Number.isFinite(value)) {
      return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(value)));
    }
  } catch {
    // Ignore storage failures.
  }
  return DEFAULT_SIDEBAR_WIDTH;
}

function validateTabContent(kind: DocKind, content: string): ValidationResult {
  return kind === 'excalidraw' ? validateExcalidrawContent(content) : validateDrawioContent(content);
}

export default function App() {
  const [tabs, setTabs] = useState<Tab[]>([]);
  const tabsRef = useRef<Tab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const activeTabIdRef = useRef<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(readStoredSidebarWidth);
  const sidebarWidthRef = useRef(sidebarWidth);
  sidebarWidthRef.current = sidebarWidth;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeqRef = useRef(0);

  const [prompt, setPrompt] = useState<ActivePrompt | null>(null);
  const promptRef = useRef<ActivePrompt | null>(null);

  const [recentFiles, setRecentFiles] = useState<string[]>(() => loadRecentFiles());

  const editorsRef = useRef(new Map<string, EditorHandle>());
  const inFlightOpensRef = useRef(new Map<string, Promise<string | null>>());
  const savingRef = useRef(new Set<string>());
  const allowCloseRef = useRef(false);
  const exitingRef = useRef(false);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback((kind: ToastMessage['kind'], message: string) => {
    const id = ++toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
    window.setTimeout(
      () => setToasts((prev) => prev.filter((toast) => toast.id !== id)),
      kind === 'error' ? 6500 : 2800,
    );
  }, []);

  const tree = useFolderTree({
    onError: useCallback((message: string) => addToast('error', message), [addToast]),
  });
  const treeRef = useRef(tree);
  treeRef.current = tree;

  const commitTabs = useCallback((next: Tab[]) => {
    tabsRef.current = next;
    setTabs(next);
  }, []);

  const updateTab = useCallback(
    (tabId: string, updater: (tab: Tab) => Tab) => {
      let changed = false;
      const next = tabsRef.current.map((tab) => {
        if (tab.id !== tabId) return tab;
        const updated = updater(tab);
        if (updated !== tab) changed = true;
        return updated;
      });
      if (changed) commitTabs(next);
    },
    [commitTabs],
  );

  const forgetRecent = useCallback((path: string) => {
    setRecentFiles(removeRecentFile(path));
  }, []);

  const askPrompt = useCallback((config: PromptConfig): Promise<string> => {
    return new Promise((resolve) => {
      if (promptRef.current) {
        promptRef.current.resolve('cancel');
      }
      const active: ActivePrompt = {
        ...config,
        resolve: (buttonId: string) => {
          if (promptRef.current === active) promptRef.current = null;
          setPrompt((current) => (current === active ? null : current));
          resolve(buttonId);
        },
      };
      promptRef.current = active;
      setPrompt(active);
    });
  }, []);

  const choosePrompt = useCallback((buttonId: string) => {
    promptRef.current?.resolve(buttonId);
  }, []);

  const activateTab = useCallback(
    (tabId: string | null) => {
      if (tabId) {
        const current = tabsRef.current;
        const tab = current.find((item) => item.id === tabId);
        if (tab && !tab.mounted) {
          commitTabs(current.map((item) => (item.id === tabId ? { ...item, mounted: true } : item)));
        }
      }
      activeTabIdRef.current = tabId;
      setActiveTabId(tabId);
    },
    [commitTabs],
  );

  const makeUntitledName = useCallback((kind: DocKind): string => {
    const existing = new Set(tabsRef.current.map((tab) => tab.name.toLowerCase()));
    let counter = 1;
    let name = `未命名.${kind}`;
    while (existing.has(name.toLowerCase())) {
      counter += 1;
      name = `未命名 ${counter}.${kind}`;
    }
    return name;
  }, []);

  const createNewTab = useCallback(
    (kind: DocKind): string => {
      const name = makeUntitledName(kind);
      const tab: Tab = {
        id: makeId(),
        kind,
        filePath: null,
        name,
        initialContent: kind === 'excalidraw' ? blankExcalidrawContent() : blankDrawioContent(),
        dirty: false,
        mounted: true,
      };
      commitTabs([...tabsRef.current, tab]);
      activeTabIdRef.current = tab.id;
      setActiveTabId(tab.id);
      return tab.id;
    },
    [commitTabs, makeUntitledName],
  );

  const handleDirtyChange = useCallback(
    (tabId: string, dirty: boolean) => {
      updateTab(tabId, (tab) => (tab.dirty === dirty ? tab : { ...tab, dirty }));
    },
    [updateTab],
  );

  const registerEditor = useCallback((tabId: string, handle: EditorHandle) => {
    editorsRef.current.set(tabId, handle);
    return () => {
      if (editorsRef.current.get(tabId) === handle) {
        editorsRef.current.delete(tabId);
      }
    };
  }, []);

  const openFile = useCallback(
    async (path: string, activate = true): Promise<string | null> => {
      const existingNow = tabsRef.current.find((tab) => tab.filePath && samePath(tab.filePath, path));
      if (existingNow) {
        if (activate) activateTab(existingNow.id);
        return existingNow.id;
      }
      const flightKey = /^[A-Za-z]:[\\/]/.test(path) ? path.toLowerCase() : path;
      const inFlight = inFlightOpensRef.current.get(flightKey);
      if (inFlight) {
        const id = await inFlight;
        if (id && activate) activateTab(id);
        return id;
      }

      const task = (async (): Promise<string | null> => {
        const kind = kindFromPath(path);
        if (!kind) {
          addToast('error', `不支持的文件类型：${getBaseName(path)}`);
          return null;
        }
        let opened: bridge.OpenedFile;
        try {
          opened = await bridge.readTextFile(path);
        } catch (error) {
          addToast('error', `无法打开「${getBaseName(path)}」：${bridge.errorMessage(error)}`);
          forgetRecent(path);
          return null;
        }
        const existingAfter = tabsRef.current.find(
          (tab) => tab.filePath && samePath(tab.filePath, opened.path),
        );
        if (existingAfter) {
          if (activate) activateTab(existingAfter.id);
          return existingAfter.id;
        }
        const validation = validateTabContent(kind, opened.content);
        if (!validation.ok) {
          addToast('error', `无法打开「${getBaseName(opened.path)}」：${validation.error}`);
          forgetRecent(opened.path);
          return null;
        }
        const tab: Tab = {
          id: makeId(),
          kind,
          filePath: opened.path,
          name: getBaseName(opened.path),
          initialContent: opened.content,
          dirty: false,
          mounted: activate,
        };
        commitTabs([...tabsRef.current, tab]);
        if (activate) {
          activeTabIdRef.current = tab.id;
          setActiveTabId(tab.id);
        }
        setRecentFiles(addRecentFile(opened.path));
        return tab.id;
      })();

      inFlightOpensRef.current.set(flightKey, task);
      try {
        return await task;
      } finally {
        inFlightOpensRef.current.delete(flightKey);
      }
    },
    [activateTab, addToast, commitTabs, forgetRecent],
  );

  const openFiles = useCallback(
    async (paths: string[]) => {
      let lastId: string | null = null;
      for (const path of paths) {
        const id = await openFile(path, false);
        if (id) lastId = id;
      }
      if (lastId) activateTab(lastId);
    },
    [activateTab, openFile],
  );

  const saveTab = useCallback(
    async (tabId: string, saveAs = false): Promise<boolean> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab) return false;
      if (savingRef.current.has(tabId)) return false;
      savingRef.current.add(tabId);
      try {
        let targetPath = saveAs ? null : tab.filePath;
        if (!targetPath) {
          const root = treeRef.current.rootPath;
          const defaultPath = tab.filePath ?? (root ? joinPath(root, tab.name) : tab.name);
          let chosen: string | null;
          try {
            chosen = await bridge.pickSavePath(defaultPath, tab.kind);
          } catch (error) {
            addToast('error', `无法打开保存对话框：${bridge.errorMessage(error)}`);
            return false;
          }
          if (!chosen) return false;
          targetPath = ensureFileExtension(chosen, tab.kind);
        }

        const latestBeforeWrite = tabsRef.current.find((item) => item.id === tabId);
        if (!latestBeforeWrite) return false;

        const clash = tabsRef.current.find(
          (item) => item.id !== tabId && item.filePath && samePath(item.filePath, targetPath),
        );
        if (clash) {
          addToast('error', `无法保存到该路径：「${clash.name}」正在另一个标签页中打开`);
          return false;
        }

        const handle = editorsRef.current.get(tabId);
        let snapshot: EditorSnapshot;
        if (handle) {
          try {
            snapshot = await handle.getSnapshot();
          } catch (error) {
            addToast('error', `无法读取「${tab.name}」的当前内容：${bridge.errorMessage(error)}`);
            return false;
          }
        } else {
          snapshot = { content: tab.initialContent, signature: tab.initialContent };
        }

        let saved: bridge.SavedFile;
        try {
          saved = await bridge.writeTextFile(targetPath, snapshot.content);
        } catch (error) {
          addToast('error', `保存「${getBaseName(targetPath)}」失败：${bridge.errorMessage(error)}`);
          return false;
        }

        const newName = getBaseName(saved.path);
        let tabUpdated = false;
        const nextTabs = tabsRef.current.map((item) => {
          if (item.id !== tabId) return item;
          tabUpdated = true;
          return { ...item, filePath: saved.path, name: newName };
        });
        if (tabUpdated) commitTabs(nextTabs);

        if (handle) {
          handle.markSaved(snapshot.signature);
        } else {
          updateTab(tabId, (item) => (item.dirty ? { ...item, dirty: false } : item));
        }

        setRecentFiles(addRecentFile(saved.path));
        void treeRef.current.refreshDir(getDirName(saved.path));
        addToast('success', `已保存「${newName}」`);
        return true;
      } finally {
        savingRef.current.delete(tabId);
      }
    },
    [addToast, commitTabs, updateTab],
  );

  const removeTabNow = useCallback(
    (tabId: string) => {
      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.id === tabId);
      if (index < 0) return;
      editorsRef.current.delete(tabId);
      const next = current.filter((tab) => tab.id !== tabId);
      commitTabs(next);
      if (activeTabIdRef.current === tabId) {
        const fallback = next[index] ?? next[index - 1] ?? null;
        activeTabIdRef.current = fallback?.id ?? null;
        setActiveTabId(fallback?.id ?? null);
      }
    },
    [commitTabs],
  );

  const closeTab = useCallback(
    async (tabId: string): Promise<boolean> => {
      const tab = tabsRef.current.find((item) => item.id === tabId);
      if (!tab) return false;
      if (tab.dirty) {
        const choice = await askPrompt({
          title: `保存对「${tab.name}」的更改吗？`,
          message: '如果不保存，你的更改将会丢失。',
          tone: 'question',
          buttons: [
            { id: 'cancel', label: '取消' },
            { id: 'discard', label: '不保存', variant: 'danger' },
            { id: 'save', label: '保存', variant: 'primary' },
          ],
        });
        if (choice !== 'discard' && choice !== 'save') return false;
        if (choice === 'save') {
          const ok = await saveTab(tabId);
          if (!ok) return false;
          const latest = tabsRef.current.find((item) => item.id === tabId);
          if (latest?.dirty) return false;
        }
      }
      removeTabNow(tabId);
      return true;
    },
    [askPrompt, removeTabNow, saveTab],
  );

  const finishExit = useCallback(
    async (via: 'window' | 'app') => {
      try {
        if (via === 'window') {
          if (isMacPlatform) {
            // Closing the window on macOS keeps the app (and open tabs) alive;
            // the Dock icon brings it back.
            await bridge.hideMainWindow();
          } else {
            allowCloseRef.current = true;
            await bridge.destroyMainWindow();
          }
        } else {
          await bridge.quitApp();
        }
      } catch (error) {
        allowCloseRef.current = false;
        addToast('error', `退出失败：${bridge.errorMessage(error)}`);
      }
    },
    [addToast],
  );

  const requestExit = useCallback(
    async (via: 'window' | 'app') => {
      if (exitingRef.current) return;
      exitingRef.current = true;
      try {
        const dirtyTabs = tabsRef.current.filter((tab) => tab.dirty);
        if (dirtyTabs.length === 0) {
          await finishExit(via);
          return;
        }
        const choice = await askPrompt({
          title: `有 ${dirtyTabs.length} 个文件尚未保存`,
          message: `退出前是否保存这些更改？\n${dirtyTabs.map((tab) => `· ${tab.name}`).join('\n')}`,
          tone: 'question',
          buttons: [
            { id: 'cancel', label: '取消' },
            { id: 'discard', label: '不保存并退出', variant: 'danger' },
            { id: 'save', label: '全部保存并退出', variant: 'primary' },
          ],
        });
        if (choice !== 'discard' && choice !== 'save') return;
        if (choice === 'save') {
          for (const tab of tabsRef.current.filter((item) => item.dirty)) {
            const ok = await saveTab(tab.id);
            if (!ok) return;
            const latest = tabsRef.current.find((item) => item.id === tab.id);
            if (latest?.dirty) return;
          }
        }
        await finishExit(via);
      } finally {
        exitingRef.current = false;
      }
    },
    [askPrompt, finishExit, saveTab],
  );

  const openFileDialog = useCallback(async () => {
    let paths: string[] = [];
    try {
      paths = await bridge.pickOpenFiles();
    } catch (error) {
      addToast('error', `无法打开文件选择器：${bridge.errorMessage(error)}`);
      return;
    }
    if (paths.length > 0) await openFiles(paths);
  }, [addToast, openFiles]);

  const openFolderDialog = useCallback(async () => {
    setSidebarOpen(true);
    let path: string | null;
    try {
      path = await bridge.pickFolder();
    } catch (error) {
      addToast('error', `无法打开文件夹选择器：${bridge.errorMessage(error)}`);
      return;
    }
    if (!path) return;
    const ok = await treeRef.current.openRoot(path);
    if (ok) saveLastFolder(path);
  }, [addToast]);

  const openTreeEntry = useCallback(
    (entry: DirEntry) => {
      void openFile(entry.path, true);
    },
    [openFile],
  );

  const openRecent = useCallback(
    (path: string) => {
      void openFile(path, true);
    },
    [openFile],
  );

  const handleUnsupportedEntry = useCallback(
    (entry: DirEntry) => {
      addToast('info', `「${entry.name}」不是 .excalidraw 或 .drawio 文件，无法在编辑器中打开。`);
    },
    [addToast],
  );

  const renameEntry = useCallback(
    async (entry: DirEntry, rawName: string): Promise<boolean> => {
      const newName = rawName.trim();
      if (newName === entry.name) return true;
      const invalid = validateNewName(newName);
      if (invalid) {
        addToast('error', invalid);
        return false;
      }
      try {
        const newPath = await bridge.renamePath(entry.path, newName);
        await treeRef.current.applyRename(entry.path, newPath);
        let changed = false;
        const nextTabs = tabsRef.current.map((tab) => {
          if (!tab.filePath) return tab;
          const mapped = remapPath(tab.filePath, entry.path, newPath);
          if (mapped === tab.filePath) return tab;
          changed = true;
          const isExact = samePath(tab.filePath, entry.path);
          return { ...tab, filePath: mapped, name: isExact ? getBaseName(mapped) : tab.name };
        });
        if (changed) commitTabs(nextTabs);
        setRecentFiles(remapRecentFiles(entry.path, newPath));
        addToast('success', `已重命名为「${getBaseName(newPath)}」`);
        return true;
      } catch (error) {
        addToast('error', `重命名失败：${bridge.errorMessage(error)}`);
        return false;
      }
    },
    [addToast, commitTabs],
  );

  const requestDeleteEntry = useCallback(
    async (entry: DirEntry) => {
      const affected = tabsRef.current.filter(
        (tab) => tab.filePath && isPathWithinOrEqual(tab.filePath, entry.path),
      );
      const dirtyCount = affected.filter((tab) => tab.dirty).length;
      const lines = [
        entry.isDir
          ? '该文件夹及其中的所有内容将被永久删除，此操作无法撤销。'
          : '该文件将被永久删除，此操作无法撤销。',
      ];
      if (affected.length > 0) {
        lines.push(
          `已打开的 ${affected.length} 个标签页会被一并关闭${dirtyCount > 0 ? '，其中未保存的更改将丢失' : ''}。`,
        );
      }
      const choice = await askPrompt({
        title: `删除「${entry.name}」？`,
        message: lines.join('\n'),
        tone: 'warning',
        focusId: 'cancel',
        buttons: [
          { id: 'cancel', label: '取消' },
          { id: 'delete', label: '删除', variant: 'danger' },
        ],
      });
      if (choice !== 'delete') return;

      try {
        await bridge.deletePath(entry.path);
        await treeRef.current.applyDelete(entry.path);
        const current = tabsRef.current;
        const activeIndex = current.findIndex((tab) => tab.id === activeTabIdRef.current);
        const survives = (tab: Tab) =>
          !(tab.filePath && isPathWithinOrEqual(tab.filePath, entry.path));
        const next = current.filter(survives);
        if (next.length !== current.length) {
          for (const tab of current) {
            if (!survives(tab)) editorsRef.current.delete(tab.id);
          }
          commitTabs(next);
          if (activeIndex >= 0 && !survives(current[activeIndex])) {
            let nextActive: Tab | null = null;
            for (let i = activeIndex + 1; i < current.length; i += 1) {
              if (survives(current[i])) {
                nextActive = current[i];
                break;
              }
            }
            if (!nextActive) {
              for (let i = activeIndex - 1; i >= 0; i -= 1) {
                if (survives(current[i])) {
                  nextActive = current[i];
                  break;
                }
              }
            }
            activeTabIdRef.current = nextActive?.id ?? null;
            setActiveTabId(nextActive?.id ?? null);
          }
        }
        setRecentFiles(removeRecentUnder(entry.path));
        addToast('success', `已删除「${entry.name}」`);
      } catch (error) {
        addToast('error', `删除失败：${bridge.errorMessage(error)}`);
      }
    },
    [addToast, askPrompt, commitTabs],
  );

  const cycleTab = useCallback(
    (delta: number) => {
      const current = tabsRef.current;
      if (current.length < 2) return;
      const activeIndex = current.findIndex((tab) => tab.id === activeTabIdRef.current);
      const next = current[(activeIndex + delta + current.length) % current.length];
      if (next) activateTab(next.id);
    },
    [activateTab],
  );

  const handleShortcutAction = useCallback(
    (action: ShortcutAction) => {
      if (promptRef.current) return;
      const activeId = activeTabIdRef.current;
      switch (action) {
        case 'save':
          if (activeId) void saveTab(activeId);
          break;
        case 'save-as':
          if (activeId) void saveTab(activeId, true);
          break;
        case 'close-tab':
          if (activeId) void closeTab(activeId);
          break;
        case 'open-file':
          void openFileDialog();
          break;
        case 'new-excalidraw':
          createNewTab('excalidraw');
          break;
        case 'new-drawio':
          createNewTab('drawio');
          break;
        case 'next-tab':
          cycleTab(1);
          break;
        case 'prev-tab':
          cycleTab(-1);
          break;
        default:
          break;
      }
    },
    [closeTab, createNewTab, cycleTab, openFileDialog, saveTab],
  );

  const actionsRef = useRef({
    shortcut: (_action: ShortcutAction) => {},
    openFolder: () => {},
    cycleTab: (_delta: number) => {},
    openFiles: (_paths: string[]) => {},
    requestExit: (_via: 'window' | 'app') => {},
  });
  actionsRef.current = {
    shortcut: handleShortcutAction,
    openFolder: () => {
      void openFolderDialog();
    },
    cycleTab,
    openFiles: (paths: string[]) => {
      void openFiles(paths);
    },
    requestExit: (via: 'window' | 'app') => {
      void requestExit(via);
    },
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (promptRef.current) return;
      if (event.ctrlKey && !event.metaKey && (event.key === 'Tab' || event.code === 'Tab')) {
        event.preventDefault();
        event.stopPropagation();
        actionsRef.current.cycleTab(event.shiftKey ? -1 : 1);
        return;
      }
      const mod = event.metaKey || event.ctrlKey;
      if (!mod || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'q' && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        actionsRef.current.requestExit('app');
        return;
      }
      if (key === 'o' && event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        actionsRef.current.openFolder();
        return;
      }
      let action: ShortcutAction | null = null;
      if (key === 's') action = event.shiftKey ? 'save-as' : 'save';
      else if (key === 'o') action = 'open-file';
      else if (key === 'n') action = event.shiftKey ? 'new-drawio' : 'new-excalidraw';
      else if (key === 'w' && !event.shiftKey) action = 'close-tab';
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      actionsRef.current.shortcut(action);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];
    const adopt = (unlisten: () => void) => {
      if (disposed) unlisten();
      else cleanups.push(unlisten);
    };

    const setup = async () => {
      try {
        adopt(
          await bridge.listenAppEvent('open-files-requested', () => {
            void bridge
              .takePendingOpenFiles()
              .then((paths) => {
                if (!disposed && paths.length > 0) actionsRef.current.openFiles(paths);
              })
              .catch(() => {});
          }),
        );
      } catch {
        // Ignore listener registration failures outside Tauri.
      }
      try {
        adopt(
          await bridge.listenAppEvent('quit-requested', () => {
            actionsRef.current.requestExit('app');
          }),
        );
      } catch {
        // Ignore.
      }
      try {
        adopt(
          await bridge.onWindowCloseRequested((event) => {
            if (allowCloseRef.current) return;
            if (isMacPlatform) {
              event.preventDefault();
              actionsRef.current.requestExit('window');
            } else if (tabsRef.current.some((tab) => tab.dirty)) {
              event.preventDefault();
              actionsRef.current.requestExit('window');
            }
          }),
        );
      } catch {
        // Ignore.
      }

      try {
        const pending = await bridge.takePendingOpenFiles();
        if (!disposed && pending.length > 0) actionsRef.current.openFiles(pending);
      } catch {
        // Ignore.
      }

      const lastFolder = loadLastFolder();
      if (lastFolder) {
        const ok = await treeRef.current.openRoot(lastFolder, { silent: true });
        if (!ok) saveLastFolder(null);
      }
    };

    void setup();
    return () => {
      disposed = true;
      for (const cleanup of cleanups) cleanup();
    };
  }, []);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );

  useEffect(() => {
    const title = activeTab
      ? `${activeTab.dirty ? '● ' : ''}${activeTab.name} — ExcaliDrawio`
      : 'ExcaliDrawio';
    void bridge.setWindowTitle(title);
  }, [activeTab]);

  const openFilePaths = useMemo(
    () =>
      new Set(
        tabs
          .map((tab) => tab.filePath)
          .filter((path): path is string => typeof path === 'string'),
      ),
    [tabs],
  );

  const handleResizeStart = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidthRef.current;
    document.body.classList.add('is-resizing');
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.round(
        Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, startWidth + moveEvent.clientX - startX)),
      );
      sidebarWidthRef.current = next;
      setSidebarWidth(next);
    };
    const onUp = () => {
      document.body.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidthRef.current));
      } catch {
        // Ignore.
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, []);

  return (
    <div className="app" data-sidebar-open={sidebarOpen ? 'true' : 'false'}>
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={activateTab}
        onCloseTab={(tabId) => void closeTab(tabId)}
        onNewTab={createNewTab}
      />
      <Toolbar
        activeTab={activeTab}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((open) => !open)}
        onOpenFile={() => void openFileDialog()}
        onOpenFolder={() => void openFolderDialog()}
        onNewTab={createNewTab}
        onSave={() => {
          if (activeTabId) void saveTab(activeTabId);
        }}
        onSaveAs={() => {
          if (activeTabId) void saveTab(activeTabId, true);
        }}
        onCloseActive={() => {
          if (activeTabId) void closeTab(activeTabId);
        }}
      />

      <div className="workspace">
        {sidebarOpen && (
          <Sidebar
            tree={tree}
            width={sidebarWidth}
            activeFilePath={activeTab?.filePath ?? null}
            openFilePaths={openFilePaths}
            onResizeStart={handleResizeStart}
            onOpenFolder={() => void openFolderDialog()}
            onCloseSidebar={() => setSidebarOpen(false)}
            onOpenFile={openTreeEntry}
            onUnsupportedClick={handleUnsupportedEntry}
            onRenameEntry={renameEntry}
            onRequestDelete={(entry) => void requestDeleteEntry(entry)}
          />
        )}
        <main className="stage" data-testid="stage">
          {activeTab ? (
            <EditorPane
              tabs={tabs}
              activeTabId={activeTabId}
              onRegister={registerEditor}
              onDirtyChange={handleDirtyChange}
              onShortcut={handleShortcutAction}
            />
          ) : (
            <WelcomeScreen
              recentFiles={recentFiles}
              onNew={createNewTab}
              onOpenFile={() => void openFileDialog()}
              onOpenFolder={() => void openFolderDialog()}
              onOpenRecent={openRecent}
            />
          )}
        </main>
      </div>

      <PromptModal prompt={prompt} onChoose={choosePrompt} />
      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
