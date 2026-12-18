import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { EditorHandle, ShortcutAction } from '../types';
import { buildDrawioEmbedUrl, withTrailingNewline } from '../lib/drawio';
import { Spinner } from './Spinner';

interface DrawioEditorProps {
  tabId: string;
  initialContent: string;
  name: string;
  onRegister: (tabId: string, handle: EditorHandle) => () => void;
  onDirtyChange: (tabId: string, dirty: boolean) => void;
  onShortcut: (action: ShortcutAction) => void;
}

interface DrawioMessage {
  event?: string;
  xml?: string;
  format?: string;
  error?: string;
}

interface PendingExport {
  finish: (xml: string) => void;
  timer: number;
}

const DRAWIO_EMBED_URL = buildDrawioEmbedUrl();

export default function DrawioEditor({
  tabId,
  initialContent,
  name,
  onRegister,
  onDirtyChange,
  onShortcut,
}: DrawioEditorProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorDetail, setErrorDetail] = useState('');
  const [frameKey, setFrameKey] = useState(0);
  const attachedDocsRef = useRef(new WeakSet<Document>());

  const initialRef = useRef(initialContent);
  const currentXmlRef = useRef(initialContent);
  const baselineRef = useRef<string | null>(null);
  const readyRef = useRef(false);
  const dirtyRef = useRef(false);
  const pendingExportRef = useRef<PendingExport | null>(null);
  const onDirtyChangeRef = useRef(onDirtyChange);
  const onShortcutRef = useRef(onShortcut);
  const tabIdRef = useRef(tabId);
  onDirtyChangeRef.current = onDirtyChange;
  onShortcutRef.current = onShortcut;
  tabIdRef.current = tabId;

  const emitDirty = useCallback((dirty: boolean) => {
    if (dirtyRef.current === dirty) return;
    dirtyRef.current = dirty;
    onDirtyChangeRef.current(tabIdRef.current, dirty);
  }, []);

  const postToFrame = useCallback((message: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(JSON.stringify(message), '*');
  }, []);

  useEffect(() => {
    readyRef.current = false;
    baselineRef.current = null;
    currentXmlRef.current = initialRef.current;
    setStatus('loading');
    setErrorDetail('');
    emitDirty(false);

    const timeoutId = window.setTimeout(() => {
      if (!readyRef.current) {
        setStatus('error');
        setErrorDetail('加载超时，请检查应用资源是否完整。');
      }
    }, 25000);

    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      let data: DrawioMessage;
      try {
        data = (typeof event.data === 'string' ? JSON.parse(event.data) : event.data) as DrawioMessage;
      } catch {
        return;
      }
      if (!data || typeof data !== 'object') return;

      switch (data.event) {
        case 'init': {
          if (!readyRef.current) {
            postToFrame({
              action: 'load',
              xml: initialRef.current,
              autosave: 1,
              fit: 1,
              maxFitScale: 1,
            });
          }
          break;
        }
        case 'load': {
          if (data.error) {
            window.clearTimeout(timeoutId);
            setStatus('error');
            setErrorDetail(`draw.io 无法载入文件内容：${data.error}`);
            break;
          }
          const xml = typeof data.xml === 'string' && data.xml.length > 0 ? data.xml : initialRef.current;
          readyRef.current = true;
          currentXmlRef.current = xml;
          baselineRef.current = xml;
          window.clearTimeout(timeoutId);
          setStatus('ready');
          emitDirty(false);
          break;
        }
        case 'autosave': {
          if (typeof data.xml === 'string') {
            currentXmlRef.current = data.xml;
            emitDirty(data.xml !== baselineRef.current);
          }
          break;
        }
        case 'export': {
          if (data.format === 'xml' && typeof data.xml === 'string' && pendingExportRef.current) {
            pendingExportRef.current.finish(data.xml);
          }
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timeoutId);
      if (pendingExportRef.current) {
        pendingExportRef.current.finish(currentXmlRef.current);
        pendingExportRef.current = null;
      }
    };
  }, [frameKey, postToFrame, emitDirty]);

  const requestXml = useCallback((): Promise<string> => {
    return new Promise((resolve) => {
      if (!readyRef.current || !iframeRef.current?.contentWindow) {
        resolve(currentXmlRef.current);
        return;
      }
      if (pendingExportRef.current) {
        pendingExportRef.current.finish(currentXmlRef.current);
        pendingExportRef.current = null;
      }
      let timer = 0;
      const finish = (xml: string) => {
        window.clearTimeout(timer);
        if (pendingExportRef.current?.finish === finish) {
          pendingExportRef.current = null;
        }
        resolve(xml);
      };
      timer = window.setTimeout(() => {
        finish(currentXmlRef.current);
      }, 2000);
      pendingExportRef.current = { finish, timer };
      postToFrame({ action: 'export', format: 'xml' });
    });
  }, [postToFrame]);

  const handle = useMemo<EditorHandle>(
    () => ({
      getSnapshot: async () => {
        const xml = await requestXml();
        currentXmlRef.current = xml;
        return { content: withTrailingNewline(xml), signature: xml };
      },
      markSaved: (signature: string) => {
        baselineRef.current = signature;
        emitDirty(currentXmlRef.current !== signature);
      },
    }),
    [requestXml, emitDirty],
  );

  useEffect(() => onRegister(tabId, handle), [tabId, handle, onRegister]);

  const handleFrameLoad = () => {
    try {
      const doc = iframeRef.current?.contentWindow?.document;
      if (!doc || attachedDocsRef.current.has(doc)) return;
      attachedDocsRef.current.add(doc);
      doc.addEventListener(
        'keydown',
        (event: KeyboardEvent) => {
          // WebKit reports Ctrl+Shift+Tab with key "Unidentified", so match on code too.
          if (event.ctrlKey && !event.metaKey && (event.key === 'Tab' || event.code === 'Tab')) {
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
            onShortcutRef.current(event.shiftKey ? 'prev-tab' : 'next-tab');
            return;
          }
          const mod = event.metaKey || event.ctrlKey;
          if (!mod || event.altKey) return;
          const key = event.key.toLowerCase();
          let action: ShortcutAction | null = null;
          if (key === 's') action = event.shiftKey ? 'save-as' : 'save';
          else if (key === 'o' && !event.shiftKey) action = 'open-file';
          else if (key === 'w' && !event.shiftKey) action = 'close-tab';
          else if (key === 'n') action = event.shiftKey ? 'new-drawio' : 'new-excalidraw';
          if (!action) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          onShortcutRef.current(action);
        },
        true,
      );
    } catch {
      // If the frame is somehow cross-origin, shortcuts simply stay inside it.
    }
  };

  const retry = () => {
    attachedDocsRef.current = new WeakSet<Document>();
    setFrameKey((key) => key + 1);
  };

  return (
    <div className="drawio-host" data-testid="drawio-host" data-status={status}>
      <iframe
        key={frameKey}
        ref={iframeRef}
        className="drawio-frame"
        title={`${name} - draw.io 编辑器`}
        src={DRAWIO_EMBED_URL}
        allow="clipboard-read; clipboard-write"
        onLoad={handleFrameLoad}
      />
      {status === 'loading' && (
        <div className="editor-overlay" data-testid="drawio-loading">
          <div className="editor-overlay-card">
            <Spinner size={22} />
            <span>正在加载 draw.io 编辑器…</span>
          </div>
        </div>
      )}
      {status === 'error' && (
        <div className="editor-overlay" data-testid="drawio-error">
          <div className="editor-overlay-card error">
            <strong>draw.io 编辑器加载失败</strong>
            <span>{errorDetail || '发生未知错误。'}</span>
            <button type="button" className="btn btn-primary btn-sm" onClick={retry}>
              <RotateCw size={14} />
              重新加载
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
