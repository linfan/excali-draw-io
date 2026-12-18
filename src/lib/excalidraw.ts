export type ValidationResult = { ok: true } | { ok: false; error: string };

export interface ParsedExcalidrawScene {
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
}

export function blankExcalidrawContent(): string {
  const scene = {
    type: 'excalidraw',
    version: 2,
    source: 'ExcaliDrawio',
    elements: [],
    appState: {
      viewBackgroundColor: '#ffffff',
    },
    files: {},
  };
  return `${JSON.stringify(scene, null, 2)}\n`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateExcalidrawContent(content: string): ValidationResult {
  if (!content.trim()) {
    return { ok: false, error: '文件内容为空' };
  }
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    return { ok: false, error: '不是有效的 JSON 文件' };
  }
  if (!isPlainObject(data)) {
    return { ok: false, error: '不是有效的 Excalidraw 文件' };
  }
  if (data.type !== undefined && data.type !== 'excalidraw') {
    return { ok: false, error: '不是有效的 Excalidraw 文件（type 应为 "excalidraw"）' };
  }
  if (!Array.isArray(data.elements)) {
    return { ok: false, error: '不是有效的 Excalidraw 文件（缺少 elements 数组）' };
  }
  if (data.appState !== undefined && !isPlainObject(data.appState)) {
    return { ok: false, error: '不是有效的 Excalidraw 文件（appState 格式错误）' };
  }
  if (data.files !== undefined && !isPlainObject(data.files)) {
    return { ok: false, error: '不是有效的 Excalidraw 文件（files 格式错误）' };
  }
  return { ok: true };
}

export function parseExcalidrawScene(content: string): ParsedExcalidrawScene {
  const data = JSON.parse(content) as Record<string, unknown>;
  return {
    elements: Array.isArray(data.elements) ? data.elements : [],
    appState: isPlainObject(data.appState) ? data.appState : {},
    files: isPlainObject(data.files) ? data.files : {},
  };
}
