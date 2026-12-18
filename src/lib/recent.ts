import { isPathWithinOrEqual, remapPath, samePath } from './path';

const RECENT_KEY = 'excalidrawio.recent-files.v1';
const LAST_FOLDER_KEY = 'excalidrawio.last-folder.v1';
const MAX_RECENT = 8;

function readStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

function writeStringArray(key: string, values: string[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Storage can be unavailable or full; recents are a convenience only.
  }
}

export function loadRecentFiles(): string[] {
  return readStringArray(RECENT_KEY).slice(0, MAX_RECENT);
}

export function saveRecentFiles(paths: string[]): void {
  writeStringArray(RECENT_KEY, paths.slice(0, MAX_RECENT));
}

export function addRecentFile(path: string): string[] {
  const next = [path, ...loadRecentFiles().filter((item) => !samePath(item, path))].slice(0, MAX_RECENT);
  saveRecentFiles(next);
  return next;
}

export function removeRecentFile(path: string): string[] {
  const next = loadRecentFiles().filter((item) => !samePath(item, path));
  saveRecentFiles(next);
  return next;
}

export function remapRecentFiles(oldBase: string, newBase: string): string[] {
  const next = loadRecentFiles().map((item) => remapPath(item, oldBase, newBase));
  saveRecentFiles(next);
  return next;
}

export function removeRecentUnder(base: string): string[] {
  const next = loadRecentFiles().filter((item) => !isPathWithinOrEqual(item, base));
  saveRecentFiles(next);
  return next;
}

export function loadLastFolder(): string | null {
  try {
    const value = window.localStorage.getItem(LAST_FOLDER_KEY);
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export function saveLastFolder(path: string | null): void {
  try {
    if (path) window.localStorage.setItem(LAST_FOLDER_KEY, path);
    else window.localStorage.removeItem(LAST_FOLDER_KEY);
  } catch {
    // Ignore storage failures.
  }
}
