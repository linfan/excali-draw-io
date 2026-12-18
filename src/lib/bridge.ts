import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open, save } from '@tauri-apps/plugin-dialog';
import type { DirEntry, DocKind } from '../types';

export interface OpenedFile {
  path: string;
  content: string;
}

export interface SavedFile {
  path: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(error);
}

export async function canonicalizePath(path: string): Promise<string> {
  return invoke<string>('canonicalize_path', { path });
}

export async function readTextFile(path: string): Promise<OpenedFile> {
  return invoke<OpenedFile>('read_text_file', { path });
}

export async function writeTextFile(path: string, content: string): Promise<SavedFile> {
  return invoke<SavedFile>('write_text_file', { path, content });
}

export async function listDirectory(path: string): Promise<DirEntry[]> {
  return invoke<DirEntry[]>('list_directory', { path });
}

export async function renamePath(path: string, newName: string): Promise<string> {
  return invoke<string>('rename_path', { path, newName });
}

export async function deletePath(path: string): Promise<void> {
  await invoke<void>('delete_path', { path });
}

export async function takePendingOpenFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  return invoke<string[]>('take_pending_open_files');
}

export async function quitApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>('quit_app');
}

export async function destroyMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().destroy();
}

export async function hideMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().hide();
}

export async function setWindowTitle(title: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await getCurrentWindow().setTitle(title);
  } catch {
    // Title updates are cosmetic; ignore failures.
  }
}

export async function onWindowCloseRequested(
  handler: (event: { preventDefault: () => void }) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return getCurrentWindow().onCloseRequested(handler);
}

export async function listenAppEvent<T>(
  event: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<T>(event, (e) => handler(e.payload));
}

const DIAGRAM_FILTERS = [
  { name: 'Excalidraw 与 draw.io', extensions: ['excalidraw', 'drawio'] },
  { name: 'Excalidraw 文件', extensions: ['excalidraw'] },
  { name: 'draw.io 文件', extensions: ['drawio'] },
];

export async function pickOpenFiles(): Promise<string[]> {
  const selection = await open({
    title: '打开文件',
    multiple: true,
    directory: false,
    filters: DIAGRAM_FILTERS,
  });
  if (!selection) return [];
  return Array.isArray(selection) ? selection : [selection];
}

export async function pickFolder(): Promise<string | null> {
  const selection = await open({
    title: '打开文件夹',
    directory: true,
    multiple: false,
  });
  return typeof selection === 'string' ? selection : null;
}

export async function pickSavePath(defaultPath: string, kind: DocKind): Promise<string | null> {
  const selection = await save({
    title: kind === 'excalidraw' ? '保存 Excalidraw 文件' : '保存 draw.io 文件',
    defaultPath,
    filters: [
      {
        name: kind === 'excalidraw' ? 'Excalidraw 文件' : 'draw.io 文件',
        extensions: [kind],
      },
    ],
  });
  return typeof selection === 'string' && selection.length > 0 ? selection : null;
}
