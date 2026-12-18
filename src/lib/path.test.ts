import { describe, expect, it } from 'vitest';
import {
  ensureFileExtension,
  extractExtension,
  getBaseName,
  getDirName,
  isPathWithinOrEqual,
  joinPath,
  kindFromPath,
  remapPath,
  samePath,
  splitNameForEditing,
  validateNewName,
} from './path';

describe('path helpers', () => {
  it('extracts basenames and dirnames for POSIX and Windows paths', () => {
    expect(getBaseName('/home/me/diagrams/flow.drawio')).toBe('flow.drawio');
    expect(getDirName('/home/me/diagrams/flow.drawio')).toBe('/home/me/diagrams');
    expect(getBaseName('/')).toBe('/');
    expect(getDirName('/file.excalidraw')).toBe('/');

    expect(getBaseName('C:\\Users\\me\\flow.drawio')).toBe('flow.drawio');
    expect(getDirName('C:\\Users\\me\\flow.drawio')).toBe('C:\\Users\\me');
    expect(getDirName('C:\\flow.drawio')).toBe('C:\\');
    expect(getBaseName('C:\\')).toBe('C:');
  });

  it('joins paths using the separator style of the directory', () => {
    expect(joinPath('/tmp/diagrams', '未命名.excalidraw')).toBe('/tmp/diagrams/未命名.excalidraw');
    expect(joinPath('/tmp/diagrams/', 'a.drawio')).toBe('/tmp/diagrams/a.drawio');
    expect(joinPath('C:\\Users\\me', 'a.drawio')).toBe('C:\\Users\\me\\a.drawio');
    expect(joinPath('C:\\', 'a.drawio')).toBe('C:\\a.drawio');
  });

  it('detects supported extensions case-insensitively and ignores dotfiles', () => {
    expect(extractExtension('/a/Flow.DRAWIO')).toBe('drawio');
    expect(kindFromPath('/a/flow.drawio')).toBe('drawio');
    expect(kindFromPath('/a/scene.EXCALIDRAW')).toBe('excalidraw');
    expect(kindFromPath('/a/notes.txt')).toBeNull();
    expect(kindFromPath('/a/.excalidraw')).toBeNull();
    expect(kindFromPath('/a/archive.excalidraw.bak')).toBeNull();
  });

  it('appends the expected extension when saving', () => {
    expect(ensureFileExtension('/tmp/diagram', 'drawio')).toBe('/tmp/diagram.drawio');
    expect(ensureFileExtension('/tmp/diagram.excalidraw', 'excalidraw')).toBe('/tmp/diagram.excalidraw');
    expect(ensureFileExtension('/tmp/diagram.DRAWIO', 'drawio')).toBe('/tmp/diagram.DRAWIO');
    expect(ensureFileExtension('C:\\tmp\\diagram', 'drawio')).toBe('C:\\tmp\\diagram.drawio');
  });

  it('compares and remaps paths with boundary checks', () => {
    expect(isPathWithinOrEqual('/a/b/c.drawio', '/a/b')).toBe(true);
    expect(isPathWithinOrEqual('/a/b', '/a/b')).toBe(true);
    expect(isPathWithinOrEqual('/a/bc', '/a/b')).toBe(false);
    expect(remapPath('/a/b', '/a/b', '/a/c')).toBe('/a/c');
    expect(remapPath('/a/b/d/e.drawio', '/a/b', '/a/c')).toBe('/a/c/d/e.drawio');
    expect(remapPath('/a/bc/e.drawio', '/a/b', '/a/c')).toBe('/a/bc/e.drawio');
    expect(remapPath('/x/y.drawio', '/a/b', '/a/c')).toBe('/x/y.drawio');

    expect(samePath('C:\\Work\\A.drawio', 'c:\\work\\a.drawio')).toBe(true);
    expect(isPathWithinOrEqual('C:\\Work\\Sub\\x.drawio', 'c:\\work\\sub')).toBe(true);
    expect(remapPath('C:\\Work\\Sub\\x.drawio', 'C:\\Work\\Sub', 'C:\\Work\\Next')).toBe(
      'C:\\Work\\Next\\x.drawio',
    );
  });

  it('validates rename candidates', () => {
    expect(validateNewName('  diagram.drawio ')).toBeNull();
    expect(validateNewName('中文 名称.excalidraw')).toBeNull();
    for (const bad of ['', '   ', '.', '..', 'a/b', 'a\\b', 'a:b', 'what?', 'star*', 'trail.']) {
      expect(validateNewName(bad), bad).not.toBeNull();
    }
  });

  it('splits names so renames keep the extension', () => {
    expect(splitNameForEditing('readme.md')).toEqual({ stem: 'readme', ext: '.md' });
    expect(splitNameForEditing('diagram.drawio')).toEqual({ stem: 'diagram', ext: '.drawio' });
    expect(splitNameForEditing('notes')).toEqual({ stem: 'notes', ext: '' });
    expect(splitNameForEditing('.env')).toEqual({ stem: '.env', ext: '' });
  });
});
