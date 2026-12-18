import type { DocKind } from '../types';

export function isWindowsStylePath(path: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(path) || path.startsWith('\\\\');
}

export function getBaseName(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '');
  if (!trimmed) return path;
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  const base = idx >= 0 ? trimmed.slice(idx + 1) : trimmed;
  return base || path;
}

export function getDirName(path: string): string {
  const idx = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (idx < 0) return '';
  if (idx === 0) return path[0];
  if (idx === 2 && path[1] === ':') return path.slice(0, 3);
  return path.slice(0, idx);
}

export function joinPath(dir: string, name: string): string {
  if (!dir) return name;
  const sep = isWindowsStylePath(dir) ? '\\' : '/';
  const trimmed = dir.replace(/[\\/]+$/, '');
  if (!trimmed) return `${dir}${name}`;
  if (trimmed.endsWith(':')) return `${trimmed}${sep}${name}`;
  return `${trimmed}${sep}${name}`;
}

export function extractExtension(pathOrName: string): string {
  const base = getBaseName(pathOrName);
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1).toLowerCase();
}

export function splitNameForEditing(name: string): { stem: string; ext: string } {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return { stem: name, ext: '' };
  return { stem: name.slice(0, idx), ext: name.slice(idx) };
}

export function kindFromPath(path: string): DocKind | null {
  const ext = extractExtension(path);
  if (ext === 'excalidraw') return 'excalidraw';
  if (ext === 'drawio') return 'drawio';
  return null;
}

function normalizeForCompare(path: string): string {
  return isWindowsStylePath(path) ? path.toLowerCase() : path;
}

export function samePath(a: string, b: string): boolean {
  return normalizeForCompare(a) === normalizeForCompare(b);
}

export function isPathWithinOrEqual(path: string, base: string): boolean {
  const p = normalizeForCompare(path.replace(/[\\/]+$/, ''));
  const b = normalizeForCompare(base.replace(/[\\/]+$/, ''));
  if (p === b) return true;
  if (!p.startsWith(b)) return false;
  const next = p.charAt(b.length);
  return next === '/' || next === '\\';
}

/** Maps `path` (or anything inside it) from oldBase to newBase after a rename. */
export function remapPath(path: string, oldBase: string, newBase: string): string {
  if (samePath(path, oldBase)) return newBase;
  if (isPathWithinOrEqual(path, oldBase)) {
    return newBase + path.slice(oldBase.length);
  }
  return path;
}

export function ensureFileExtension(path: string, kind: DocKind): string {
  return extractExtension(path) === kind ? path : `${path}.${kind}`;
}

export function validateNewName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return '名称不能为空';
  if (trimmed === '.' || trimmed === '..') return '名称无效';
  if (/[/\\\u0000-\u001f\u007f]/.test(trimmed)) return '名称不能包含 /、\\ 或控制字符';
  if (/[<>:"|?*]/.test(trimmed)) return '名称不能包含 < > : " | ? * 等字符';
  if (trimmed.endsWith('.')) return '名称不能以句点结尾';
  return null;
}
