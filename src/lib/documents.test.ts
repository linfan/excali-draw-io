// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  blankExcalidrawContent,
  parseExcalidrawScene,
  validateExcalidrawContent,
} from './excalidraw';
import {
  blankDrawioContent,
  buildDrawioEmbedUrl,
  validateDrawioContent,
  withTrailingNewline,
} from './drawio';

describe('Excalidraw file format', () => {
  it('blank file validates and parses', () => {
    const content = blankExcalidrawContent();
    expect(validateExcalidrawContent(content)).toEqual({ ok: true });
    const scene = parseExcalidrawScene(content);
    expect(scene.elements).toEqual([]);
    expect(scene.appState.viewBackgroundColor).toBe('#ffffff');
    expect(scene.files).toEqual({});
  });

  it('accepts scenes with elements and a missing type', () => {
    expect(validateExcalidrawContent('{"elements":[],"appState":{},"files":{}}')).toEqual({ ok: true });
    expect(
      validateExcalidrawContent('{"type":"excalidraw","version":2,"elements":[{"id":"a"}]}'),
    ).toEqual({ ok: true });
  });

  it('rejects malformed scenes with clear errors', () => {
    expect(validateExcalidrawContent('')).toMatchObject({ ok: false, error: '文件内容为空' });
    expect(validateExcalidrawContent('{oops')).toMatchObject({ ok: false, error: '不是有效的 JSON 文件' });
    expect(validateExcalidrawContent('[]')).toMatchObject({ ok: false });
    expect(validateExcalidrawContent('{"type":"library","elements":[]}')).toMatchObject({ ok: false });
    expect(validateExcalidrawContent('{"type":"excalidraw"}')).toMatchObject({
      ok: false,
      error: '不是有效的 Excalidraw 文件（缺少 elements 数组）',
    });
    expect(validateExcalidrawContent('{"type":"excalidraw","elements":[],"files":[]}')).toMatchObject({
      ok: false,
    });
  });
});

describe('draw.io file format', () => {
  it('blank file is valid XML', () => {
    const content = blankDrawioContent();
    expect(content).toContain('<mxfile');
    expect(content).toContain('<mxGraphModel');
    expect(validateDrawioContent(content)).toEqual({ ok: true });
  });

  it('accepts mxfile, mxGraphModel and diagram roots', () => {
    expect(validateDrawioContent('<mxfile><diagram id="a">x</diagram></mxfile>')).toEqual({ ok: true });
    expect(validateDrawioContent('<mxGraphModel><root/></mxGraphModel>')).toEqual({ ok: true });
    expect(validateDrawioContent('<diagram id="a"><mxGraphModel/></diagram>')).toEqual({ ok: true });
  });

  it('rejects non-drawio and malformed content', () => {
    expect(validateDrawioContent('  ')).toMatchObject({ ok: false, error: '文件内容为空' });
    expect(validateDrawioContent('hello')).toMatchObject({ ok: false });
    expect(validateDrawioContent('<svg xmlns="http://www.w3.org/2000/svg"/>')).toMatchObject({ ok: false });
    expect(validateDrawioContent('<mxfile><diagram>')).toMatchObject({
      ok: false,
      error: 'XML 格式有误，无法解析',
    });
  });

  it('builds the embedded editor URL with the JSON protocol', () => {
    const url = buildDrawioEmbedUrl();
    expect(url.startsWith('/drawio/index.html?')).toBe(true);
    const params = new URLSearchParams(url.split('?')[1]);
    expect(params.get('embed')).toBe('1');
    expect(params.get('proto')).toBe('json');
    expect(params.get('noSaveBtn')).toBe('1');
    expect(params.get('noExitBtn')).toBe('1');
    expect(params.get('saveAndExit')).toBe('0');
    expect(params.get('lang')).toBe('zh');
  });

  it('normalizes trailing newlines', () => {
    expect(withTrailingNewline('<mxfile/>')).toBe('<mxfile/>\n');
    expect(withTrailingNewline('<mxfile/>\n')).toBe('<mxfile/>\n');
  });
});
