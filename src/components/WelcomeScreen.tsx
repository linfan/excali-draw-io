import { ArrowUpRight, FileUp, FolderOpen, History } from 'lucide-react';
import type { DocKind } from '../types';
import { BrandMark, DocTypeIcon } from './TypeIcon';
import { getBaseName, getDirName, kindFromPath } from '../lib/path';
import { shortcutLabel } from '../lib/platform';

interface WelcomeScreenProps {
  recentFiles: string[];
  onNew: (kind: DocKind) => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onOpenRecent: (path: string) => void;
}

export function WelcomeScreen({
  recentFiles,
  onNew,
  onOpenFile,
  onOpenFolder,
  onOpenRecent,
}: WelcomeScreenProps) {
  return (
    <div className="welcome" data-testid="welcome">
      <div className="welcome-inner">
        <div className="welcome-hero">
          <div className="welcome-mark">
            <BrandMark size={58} />
          </div>
          <div>
            <h1>今天想画点什么？</h1>
            <p>在本地创建、编辑和保存 Excalidraw 手绘白板与 draw.io 图表。</p>
          </div>
        </div>

        <div className="welcome-new-grid">
          <button
            type="button"
            className="new-card new-card-excalidraw"
            data-testid="welcome-new-excalidraw"
            onClick={() => onNew('excalidraw')}
          >
            <span className="new-card-glow" aria-hidden="true" />
            <span className="new-card-top">
              <DocTypeIcon kind="excalidraw" size={38} />
              <kbd>{shortcutLabel('n')}</kbd>
            </span>
            <span className="new-card-title">新建 Excalidraw</span>
            <span className="new-card-desc">自由手绘、思维草图与头脑风暴白板</span>
          </button>
          <button
            type="button"
            className="new-card new-card-drawio"
            data-testid="welcome-new-drawio"
            onClick={() => onNew('drawio')}
          >
            <span className="new-card-glow" aria-hidden="true" />
            <span className="new-card-top">
              <DocTypeIcon kind="drawio" size={38} />
              <kbd>{shortcutLabel('n', true)}</kbd>
            </span>
            <span className="new-card-title">新建 draw.io</span>
            <span className="new-card-desc">流程图、系统架构图、UML 与网络拓扑</span>
          </button>
        </div>

        <div className="welcome-open-row">
          <button type="button" className="open-tile" data-testid="welcome-open-file" onClick={onOpenFile}>
            <span className="open-tile-icon">
              <FileUp size={19} />
            </span>
            <span className="open-tile-text">
              <span className="open-tile-title">打开文件</span>
              <span className="open-tile-desc">选择 .excalidraw 或 .drawio 文件</span>
            </span>
            <kbd>{shortcutLabel('o')}</kbd>
          </button>
          <button type="button" className="open-tile" data-testid="welcome-open-folder" onClick={onOpenFolder}>
            <span className="open-tile-icon">
              <FolderOpen size={19} />
            </span>
            <span className="open-tile-text">
              <span className="open-tile-title">打开文件夹</span>
              <span className="open-tile-desc">在左侧目录树中浏览并管理文件</span>
            </span>
          </button>
        </div>

        {recentFiles.length > 0 && (
          <section className="recent-section" aria-label="最近打开">
            <div className="recent-heading">
              <History size={15} />
              <span>最近打开</span>
            </div>
            <div className="recent-list">
              {recentFiles.map((path) => {
                const kind = kindFromPath(path) ?? 'excalidraw';
                const dir = getDirName(path);
                return (
                  <button
                    key={path}
                    type="button"
                    className="recent-item"
                    title={path}
                    onClick={() => onOpenRecent(path)}
                  >
                    <DocTypeIcon kind={kind} size={22} />
                    <span className="recent-text">
                      <span className="recent-name">{getBaseName(path)}</span>
                      <span className="recent-dir">{dir || path}</span>
                    </span>
                    <ArrowUpRight size={16} className="recent-arrow" />
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <p className="welcome-footnote">所有文件都直接保存在你的电脑上，无需联网或登录。</p>
      </div>
    </div>
  );
}
