// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addRecentFile,
  loadLastFolder,
  loadRecentFiles,
  removeRecentFile,
  removeRecentUnder,
  remapRecentFiles,
  saveLastFolder,
} from './recent';

describe('recent files and last folder', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adds files at the front without duplicates and caps the list', () => {
    for (let index = 1; index <= 10; index += 1) {
      addRecentFile(`/tmp/diagram-${index}.drawio`);
    }
    expect(loadRecentFiles()).toHaveLength(8);
    expect(loadRecentFiles()[0]).toBe('/tmp/diagram-10.drawio');
    expect(loadRecentFiles()[7]).toBe('/tmp/diagram-3.drawio');

    addRecentFile('/tmp/diagram-3.drawio');
    expect(loadRecentFiles()[0]).toBe('/tmp/diagram-3.drawio');
    expect(loadRecentFiles()).toHaveLength(8);
    expect(loadRecentFiles().filter((path) => path === '/tmp/diagram-3.drawio')).toHaveLength(1);
  });

  it('deduplicates case-insensitively on Windows paths', () => {
    addRecentFile('C:\\Work\\Flow.drawio');
    addRecentFile('c:\\work\\flow.drawio');
    expect(loadRecentFiles()).toEqual(['c:\\work\\flow.drawio']);
  });

  it('removes files and remaps after rename', () => {
    addRecentFile('/a/b/one.drawio');
    addRecentFile('/a/b/two.excalidraw');
    addRecentFile('/a/bc/three.drawio');

    expect(remapRecentFiles('/a/b', '/a/c')).toEqual([
      '/a/bc/three.drawio',
      '/a/c/two.excalidraw',
      '/a/c/one.drawio',
    ]);
    expect(removeRecentFile('/a/bc/three.drawio')).toEqual([
      '/a/c/two.excalidraw',
      '/a/c/one.drawio',
    ]);
    expect(removeRecentUnder('/a/c')).toEqual([]);
  });

  it('remembers and clears the last folder', () => {
    expect(loadLastFolder()).toBeNull();
    saveLastFolder('/tmp/diagrams');
    expect(loadLastFolder()).toBe('/tmp/diagrams');
    saveLastFolder(null);
    expect(loadLastFolder()).toBeNull();
  });
});
