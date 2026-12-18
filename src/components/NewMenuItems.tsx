import type { DocKind } from '../types';
import { DocTypeIcon } from './TypeIcon';

interface NewMenuItemsProps {
  onPick: (kind: DocKind) => void;
  hints?: { excalidraw?: string; drawio?: string };
}

export function NewMenuItems({ onPick, hints }: NewMenuItemsProps) {
  return (
    <>
      <button
        type="button"
        role="menuitem"
        className="menu-item"
        data-testid="new-excalidraw"
        onClick={() => onPick('excalidraw')}
      >
        <DocTypeIcon kind="excalidraw" size={22} />
        <span className="menu-item-text">
          <span className="menu-item-title">新建 Excalidraw</span>
          <span className="menu-item-sub">手绘白板与思维草图</span>
        </span>
        {hints?.excalidraw && <kbd className="menu-kbd">{hints.excalidraw}</kbd>}
      </button>
      <button
        type="button"
        role="menuitem"
        className="menu-item"
        data-testid="new-drawio"
        onClick={() => onPick('drawio')}
      >
        <DocTypeIcon kind="drawio" size={22} />
        <span className="menu-item-text">
          <span className="menu-item-title">新建 draw.io</span>
          <span className="menu-item-sub">流程图、架构图与 UML</span>
        </span>
        {hints?.drawio && <kbd className="menu-kbd">{hints.drawio}</kbd>}
      </button>
    </>
  );
}
