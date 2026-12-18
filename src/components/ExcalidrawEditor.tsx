import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Excalidraw, serializeAsJSON } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
} from '@excalidraw/excalidraw/types';
import type { EditorHandle } from '../types';
import { parseExcalidrawScene } from '../lib/excalidraw';

interface ExcalidrawEditorProps {
  tabId: string;
  initialContent: string;
  name: string;
  onRegister: (tabId: string, handle: EditorHandle) => () => void;
  onDirtyChange: (tabId: string, dirty: boolean) => void;
}

const EXCALIDRAW_UI_OPTIONS = {
  canvasActions: {
    changeViewBackgroundColor: true,
    clearCanvas: true,
    export: { saveFileToDisk: false },
    loadScene: false,
    saveToActiveFile: false,
    saveAsImage: false,
    toggleTheme: null as null,
  },
  tools: {
    image: true,
  },
};

type SceneElement = {
  id?: unknown;
  version?: unknown;
  versionNonce?: unknown;
  isDeleted?: unknown;
};

function computeSignature(
  elements: readonly unknown[],
  appState: Partial<AppState>,
  files: BinaryFiles | Record<string, unknown>,
): string {
  const elementPart = elements
    .map((raw) => {
      const element = raw as SceneElement;
      return `${String(element.id)}:${String(element.version)}:${String(element.versionNonce)}:${element.isDeleted ? 1 : 0}`;
    })
    .join('|');
  const filePart = Object.keys(files).sort().join(',');
  const frame = appState.frameRendering;
  const framePart = frame
    ? `${frame.enabled ? 1 : 0}${frame.clip ? 1 : 0}${frame.name ? 1 : 0}${frame.outline ? 1 : 0}`
    : '';
  const background = typeof appState.viewBackgroundColor === 'string' ? appState.viewBackgroundColor : '';
  return `${elements.length}#${background}#${appState.gridSize ?? ''}#${appState.exportBackground ?? ''}#${framePart}#${filePart}#${elementPart}`;
}

export default function ExcalidrawEditor({
  tabId,
  initialContent,
  name,
  onRegister,
  onDirtyChange,
}: ExcalidrawEditorProps) {
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const baselineRef = useRef<string | null>(null);
  const currentSignatureRef = useRef<string>('');
  const readyRef = useRef(false);
  const dirtyRef = useRef(false);
  const onDirtyChangeRef = useRef(onDirtyChange);
  const initialContentRef = useRef(initialContent);
  const tabIdRef = useRef(tabId);
  onDirtyChangeRef.current = onDirtyChange;
  tabIdRef.current = tabId;

  const initialData = useMemo(() => {
    const scene = parseExcalidrawScene(initialContentRef.current);
    return {
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
      scrollToContent: false,
    } as unknown as ExcalidrawInitialDataState;
  }, []);

  const emitDirty = useCallback((dirty: boolean) => {
    if (dirtyRef.current === dirty) return;
    dirtyRef.current = dirty;
    onDirtyChangeRef.current(tabIdRef.current, dirty);
  }, []);

  const handleApi = useCallback((api: ExcalidrawImperativeAPI) => {
    // Excalidraw invokes this from its constructor, before initialData is
    // restored, so the baseline is captured on the first post-load onChange.
    apiRef.current = api;
    readyRef.current = true;
  }, []);

  const handleChange = useCallback(
    (
      elements: readonly unknown[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      if (!readyRef.current) return;
      const signature = computeSignature(elements, appState, files);
      currentSignatureRef.current = signature;
      if (baselineRef.current === null) {
        baselineRef.current = signature;
        emitDirty(false);
        return;
      }
      emitDirty(signature !== baselineRef.current);
    },
    [emitDirty],
  );

  const handle = useMemo<EditorHandle>(
    () => ({
      getSnapshot: async () => {
        const api = apiRef.current;
        if (!api) {
          return {
            content: initialContentRef.current,
            signature: currentSignatureRef.current,
          };
        }
        const elements = api.getSceneElementsIncludingDeleted();
        const appState = api.getAppState();
        const files = api.getFiles();
        const signature = computeSignature(elements, appState, files);
        currentSignatureRef.current = signature;
        const content = `${serializeAsJSON(elements, appState, files, 'local')}\n`;
        return { content, signature };
      },
      markSaved: (signature: string) => {
        baselineRef.current = signature;
        emitDirty(currentSignatureRef.current !== signature);
      },
    }),
    [emitDirty],
  );

  useEffect(() => onRegister(tabId, handle), [tabId, handle, onRegister]);

  return (
    <div className="excalidraw-host" data-testid="excalidraw-host">
      <Excalidraw
        excalidrawAPI={handleApi}
        initialData={initialData}
        onChange={handleChange}
        name={name}
        langCode="zh-CN"
        theme="light"
        UIOptions={EXCALIDRAW_UI_OPTIONS}
      />
    </div>
  );
}
