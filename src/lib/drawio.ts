import type { ValidationResult } from './excalidraw';

export function blankDrawioContent(): string {
  return [
    '<mxfile host="ExcaliDrawio" agent="ExcaliDrawio" version="33.0.2" type="device">',
    '  <diagram id="page-1" name="第 1 页">',
    '    <mxGraphModel dx="1100" dy="680" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827" math="0" shadow="0">',
    '      <root>',
    '        <mxCell id="0" />',
    '        <mxCell id="1" parent="0" />',
    '      </root>',
    '    </mxGraphModel>',
    '  </diagram>',
    '</mxfile>',
    '',
  ].join('\n');
}

export function validateDrawioContent(content: string): ValidationResult {
  if (!content.trim()) {
    return { ok: false, error: '文件内容为空' };
  }
  if (!content.trimStart().startsWith('<')) {
    return { ok: false, error: '不是有效的 draw.io 文件（应为 XML 内容）' };
  }
  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(content, 'application/xml');
  } catch {
    return { ok: false, error: '不是有效的 XML 文件' };
  }
  if (doc.getElementsByTagName('parsererror').length > 0) {
    return { ok: false, error: 'XML 格式有误，无法解析' };
  }
  const root = doc.documentElement;
  if (!root || !['mxfile', 'mxGraphModel', 'diagram'].includes(root.localName)) {
    return { ok: false, error: '不是有效的 draw.io 文件（缺少 mxfile 或 mxGraphModel 根节点）' };
  }
  return { ok: true };
}

const DRAWIO_EMBED_PARAMS = new URLSearchParams({
  embed: '1',
  proto: 'json',
  spin: '0',
  libraries: '0',
  noSaveBtn: '1',
  noExitBtn: '1',
  saveAndExit: '0',
  ui: 'min',
  lang: 'zh',
});

export function buildDrawioEmbedUrl(): string {
  return `/drawio/index.html?${DRAWIO_EMBED_PARAMS.toString()}`;
}

export function withTrailingNewline(text: string): string {
  return text.endsWith('\n') ? text : `${text}\n`;
}
