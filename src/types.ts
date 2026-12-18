export type DocKind = 'excalidraw' | 'drawio';

export interface Tab {
  id: string;
  kind: DocKind;
  filePath: string | null;
  name: string;
  initialContent: string;
  dirty: boolean;
  mounted: boolean;
}

export interface DirEntry {
  name: string;
  path: string;
  isDir: boolean;
  kind: DocKind | null;
}

export interface EditorSnapshot {
  content: string;
  signature: string;
}

export interface EditorHandle {
  getSnapshot: () => Promise<EditorSnapshot>;
  markSaved: (signature: string) => void;
}

export type ShortcutAction =
  | 'save'
  | 'save-as'
  | 'close-tab'
  | 'open-file'
  | 'new-excalidraw'
  | 'new-drawio'
  | 'next-tab'
  | 'prev-tab';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  message: string;
}

export type PromptTone = 'question' | 'warning';

export interface PromptButton {
  id: string;
  label: string;
  variant?: 'primary' | 'danger' | 'ghost';
}

export interface PromptConfig {
  title: string;
  message?: string;
  buttons: PromptButton[];
  focusId?: string;
  tone?: PromptTone;
}

export interface ActivePrompt extends PromptConfig {
  resolve: (buttonId: string) => void;
}
