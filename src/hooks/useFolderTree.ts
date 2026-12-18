import { useCallback, useRef, useState } from 'react';
import type { DirEntry } from '../types';
import {
  canonicalizePath,
  errorMessage,
  listDirectory,
} from '../lib/bridge';
import { getBaseName, getDirName, isPathWithinOrEqual, remapPath } from '../lib/path';

interface FolderTreeOptions {
  onError: (message: string) => void;
}

export interface FolderTreeApi {
  rootPath: string | null;
  children: Record<string, DirEntry[]>;
  expanded: Record<string, boolean>;
  loading: Record<string, boolean>;
  rootError: string | null;
  refreshing: boolean;
  openRoot: (path: string, options?: { silent?: boolean }) => Promise<boolean>;
  closeRoot: () => void;
  toggleDir: (path: string) => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshDir: (dir: string) => Promise<void>;
  applyRename: (oldPath: string, newPath: string) => Promise<void>;
  applyDelete: (path: string) => Promise<void>;
}

export function useFolderTree({ onError }: FolderTreeOptions): FolderTreeApi {
  const [rootPath, setRootPath] = useState<string | null>(null);
  const [children, setChildren] = useState<Record<string, DirEntry[]>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<Record<string, boolean>>({});
  const [rootError, setRootError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const rootRef = useRef<string | null>(null);
  const childrenRef = useRef<Record<string, DirEntry[]>>({});
  const expandedRef = useRef<Record<string, boolean>>({});
  const requestSeqRef = useRef(0);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const commitRoot = useCallback((next: string | null) => {
    rootRef.current = next;
    setRootPath(next);
  }, []);

  const commitChildren = useCallback((next: Record<string, DirEntry[]>) => {
    childrenRef.current = next;
    setChildren(next);
  }, []);

  const commitExpanded = useCallback((next: Record<string, boolean>) => {
    expandedRef.current = next;
    setExpanded(next);
  }, []);

  const openRoot = useCallback(
    async (path: string, options?: { silent?: boolean }): Promise<boolean> => {
      const seq = ++requestSeqRef.current;
      rootRef.current = path;
      setRootPath(path);
      commitChildren({});
      commitExpanded({});
      setRootError(null);
      setRefreshing(false);
      setLoading({ [path]: true });
      try {
        const canonical = await canonicalizePath(path);
        if (seq !== requestSeqRef.current) return false;
        if (canonical !== path) {
          rootRef.current = canonical;
          setRootPath(canonical);
        }
        const entries = await listDirectory(canonical);
        if (seq !== requestSeqRef.current) return false;
        commitChildren({ [canonical]: entries });
        setLoading({});
        return true;
      } catch (error) {
        if (seq !== requestSeqRef.current) return false;
        setLoading({});
        if (options?.silent) {
          commitRoot(null);
          return false;
        }
        setRootError(errorMessage(error));
        return false;
      }
    },
    [commitChildren, commitExpanded, commitRoot],
  );

  const closeRoot = useCallback(() => {
    requestSeqRef.current += 1;
    commitRoot(null);
    commitChildren({});
    commitExpanded({});
    setLoading({});
    setRootError(null);
    setRefreshing(false);
  }, [commitChildren, commitExpanded, commitRoot]);

  const loadDir = useCallback(
    async (path: string): Promise<boolean> => {
      const rootAtStart = rootRef.current;
      if (!rootAtStart) return false;
      setLoading((prev) => ({ ...prev, [path]: true }));
      try {
        const entries = await listDirectory(path);
        if (rootRef.current !== rootAtStart) return false;
        commitChildren({ ...childrenRef.current, [path]: entries });
        return true;
      } catch (error) {
        if (rootRef.current !== rootAtStart) return false;
        const nextExpanded = { ...expandedRef.current };
        delete nextExpanded[path];
        commitExpanded(nextExpanded);
        onErrorRef.current(`无法读取文件夹「${getBaseName(path)}」：${errorMessage(error)}`);
        return false;
      } finally {
        setLoading((prev) => {
          const next = { ...prev };
          delete next[path];
          return next;
        });
      }
    },
    [commitChildren, commitExpanded],
  );

  const toggleDir = useCallback(
    async (path: string) => {
      if (expandedRef.current[path]) {
        const next = { ...expandedRef.current };
        delete next[path];
        commitExpanded(next);
        return;
      }
      commitExpanded({ ...expandedRef.current, [path]: true });
      if (!(path in childrenRef.current)) {
        await loadDir(path);
      }
    },
    [commitExpanded, loadDir],
  );

  const refreshAll = useCallback(async () => {
    const root = rootRef.current;
    if (!root) return;
    setRefreshing(true);
    const nextChildren: Record<string, DirEntry[]> = {};
    const nextExpanded: Record<string, boolean> = {};
    const expandedSnapshot = { ...expandedRef.current };

    const visit = async (dir: string, isRoot: boolean): Promise<void> => {
      try {
        const entries = await listDirectory(dir);
        nextChildren[dir] = entries;
        for (const entry of entries) {
          if (entry.isDir && expandedSnapshot[entry.path]) {
            nextExpanded[entry.path] = true;
            await visit(entry.path, false);
          }
        }
      } catch (error) {
        if (isRoot) throw error;
        // A nested folder vanished while refreshing; its parent listing is authoritative.
      }
    };

    try {
      await visit(root, true);
      if (rootRef.current !== root) return;
      commitChildren(nextChildren);
      commitExpanded(nextExpanded);
    } catch (error) {
      if (rootRef.current !== root) return;
      onErrorRef.current(`刷新文件夹失败：${errorMessage(error)}`);
    } finally {
      setRefreshing(false);
    }
  }, [commitChildren, commitExpanded]);

  const refreshDir = useCallback(
    async (dir: string) => {
      const root = rootRef.current;
      if (!root) return;
      if (dir !== root && !(dir in childrenRef.current)) return;
      try {
        const entries = await listDirectory(dir);
        if (rootRef.current !== root) return;
        commitChildren({ ...childrenRef.current, [dir]: entries });
      } catch (error) {
        if (dir === root) {
          onErrorRef.current(`刷新文件夹失败：${errorMessage(error)}`);
        }
      }
    },
    [commitChildren],
  );

  const applyRename = useCallback(
    async (oldPath: string, newPath: string) => {
      const remappedChildren: Record<string, DirEntry[]> = {};
      for (const [dir, entries] of Object.entries(childrenRef.current)) {
        const mappedDir = remapPath(dir, oldPath, newPath);
        remappedChildren[mappedDir] = entries.map((entry) => {
          if (entry.path === oldPath) {
            return { ...entry, path: newPath, name: getBaseName(newPath) };
          }
          const mappedPath = remapPath(entry.path, oldPath, newPath);
          return mappedPath === entry.path ? entry : { ...entry, path: mappedPath };
        });
      }
      const remappedExpanded: Record<string, boolean> = {};
      for (const [dir, isExpanded] of Object.entries(expandedRef.current)) {
        if (isExpanded) remappedExpanded[remapPath(dir, oldPath, newPath)] = true;
      }
      commitChildren(remappedChildren);
      commitExpanded(remappedExpanded);

      const parent = getDirName(oldPath);
      if (parent) await refreshDir(parent);
    },
    [commitChildren, commitExpanded, refreshDir],
  );

  const applyDelete = useCallback(
    async (path: string) => {
      const root = rootRef.current;
      const nextChildren: Record<string, DirEntry[]> = {};
      for (const [dir, entries] of Object.entries(childrenRef.current)) {
        if (dir !== root && isPathWithinOrEqual(dir, path)) continue;
        nextChildren[dir] = entries.filter((entry) => !isPathWithinOrEqual(entry.path, path));
      }
      const nextExpanded: Record<string, boolean> = {};
      for (const [dir, isExpanded] of Object.entries(expandedRef.current)) {
        if (isExpanded && !isPathWithinOrEqual(dir, path)) nextExpanded[dir] = true;
      }
      commitChildren(nextChildren);
      commitExpanded(nextExpanded);

      const parent = getDirName(path);
      if (parent) await refreshDir(parent);
    },
    [commitChildren, commitExpanded, refreshDir],
  );

  return {
    rootPath,
    children,
    expanded,
    loading,
    rootError,
    refreshing,
    openRoot,
    closeRoot,
    toggleDir,
    refreshAll,
    refreshDir,
    applyRename,
    applyDelete,
  };
}
