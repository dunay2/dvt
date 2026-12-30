/** Prepare workspace tab identity, localized copy and navigation callbacks. */
import { useDocumentTabStrip } from '../../components/shell/useDocumentTabStrip';
import { DocumentForeground, WorkbenchActivation } from '../../components/shell/workbenchContext';
import { useContext, useRef, type DragEvent, type FocusEvent, type MouseEvent } from 'react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceModelTabsTemplate } from './CanvasWorkspaceModelTabs.templates';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type {
  CanvasModelWorkspaceTabContribution,
  CanvasModelTabListContribution,
  CanvasWorkspaceMenuContribution,
} from './canvasWorkspaceMenuContributionStore';
import { canvasModelWorkspaceTabIds } from './canvasWorkspaceTabs';
import { useCanvasFileTabs } from './useCanvasFileTabs';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE } from './canvasNodeDropPayload';
import { useCanvasDocumentTabs, type CanvasDocumentNavigation } from './useCanvasDocumentTabs';

export function CanvasWorkspaceModelTabs({
  canvasTitle,
  documentNavigation,
  tab,
  modelTabs,
  codeTab,
  onShowCanvas,
}: Readonly<{
  canvasTitle: string;
  documentNavigation?: CanvasDocumentNavigation;
  tab?: CanvasModelWorkspaceTabContribution;
  modelTabs?: CanvasModelTabListContribution['tabs'];
  codeTab?: CanvasWorkspaceMenuContribution['codeTab'];
  onShowCanvas?: () => void;
}>): JSX.Element {
  const language = useApplicationLanguageStore((state) => state.language);
  const copy = resolveCanvasSemanticEditorCopy(language);

  const models = modelTabs ?? (tab == null ? [] : [tab]);
  const closeLabel = resolveCanvasViewCopy(language).nodeWorkbenchCloseLabel;
  const documents = useCanvasDocumentTabs(
    documentNavigation ?? {},
    canvasTitle,
    onShowCanvas ??
      (() => {
        codeTab?.onCanvas();
        tab?.onCanvas();
      }),
    closeLabel
  );
  const files = useCanvasFileTabs(codeTab, closeLabel, language);
  const tabs = [
    ...documents.tabs,
    ...files.tabs,
    ...models.map((item) => ({
      key: `model:${item.nodeId}`,
      kind: 'model' as const,
      ...canvasModelWorkspaceTabIds(item.nodeId),
      label: item.label,
      close: { label: `${copy.closeEditor}: ${item.label}`, action: () => item.onClose() },
      select: () => {
        codeTab?.onCanvas();
        item.onSelect();
      },
    })),
  ];
  const activeKey =
    codeTab?.active === true
      ? files.active
      : tab?.active === true
        ? `model:${tab.nodeId}`
        : documents.activeKey;
  const pointerFocus = useRef(false);
  const activate = useContext(WorkbenchActivation);
  const foreground = useContext(DocumentForeground);
  const selectTab = (key: string): void => {
    const target = tabs.find((item) => item.key === key);
    if (!target) return;
    const prepare = target.kind === 'canvas' ? target.prepare : undefined;
    if (!foreground && prepare) activate('canvas', undefined, prepare);
    else activate('canvas', target.select);
  };
  const revealModelDropTarget = (event: DragEvent<HTMLButtonElement>, key: string): void => {
    if (activeKey !== documents.activeKey) return;
    if (!event.dataTransfer.types.includes(CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE)) return;
    selectTab(key);
  };
  const focusTab = (event: FocusEvent<HTMLButtonElement>, key: string) => {
    if (pointerFocus.current) {
      event.preventDefault();
      return;
    }
    if (key !== files.active && key === activeKey) selectTab(key);
  };
  const isSelectedFile = (key: string) => foreground && key === files.active && codeTab?.active;
  const activatePointerTab = (event: MouseEvent<HTMLButtonElement>, key: string) => {
    if (event.button !== 0 || event.ctrlKey) return;
    event.preventDefault();
    pointerFocus.current = true;
    try {
      event.currentTarget.focus();
    } finally {
      pointerFocus.current = false;
    }
    if (isSelectedFile(key)) return;
    selectTab(key);
  };
  const stripRef = useDocumentTabStrip(activeKey, tabs.length, foreground);
  return (
    <CanvasWorkspaceModelTabsTemplate
      tabs={tabs}
      activeKey={activeKey}
      foreground={foreground}
      copy={copy}
      stripRef={stripRef}
      onSelect={selectTab}
      onTabFocus={focusTab}
      onTabPointerDown={activatePointerTab}
      onModelDragOver={revealModelDropTarget}
    />
  );
}
