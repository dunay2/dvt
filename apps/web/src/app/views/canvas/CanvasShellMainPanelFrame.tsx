/** Owned concern: render Canvas main panel frame and layout-only presentation slots. */
import type { ReactNode } from 'react';

import { WorkbenchDocumentVisibility } from '../../components/workbench/WorkbenchDocumentVisibility';
import { ResizablePanel } from '../../components/ui/resizable';
import { CanvasContextualWorkbenchPanel } from './CanvasContextualWorkbenchPanel';
import { useCanvasNodeWorkbenchPosition } from './useCanvasNodeWorkbenchPosition';
import { canvasModelWorkspaceTabIds, canvasWorkspaceTabs } from './canvasWorkspaceTabs';
import type { CanvasShellLayout } from './canvasShell.types';
import type { CanvasNativeNodeEntryCapture } from './useCanvasNativeNodeEntry';

const canvasShellMainPanelFrameClassNames = {
  root: 'relative h-full flex flex-col bg-(--surface-panel)',
  readOnlyBanner: 'shrink-0',
  workspaceSurfaces: 'relative flex min-h-0 min-w-0 flex-1',
  workspaceSurface: 'absolute inset-0 flex min-h-0 min-w-0 flex-col',
  // React Flow sets visibility on each measured node. Hide the composited layer
  // as a whole while preserving the dimensions and focus guards of retained editors.
  workspaceSurfaceInactive: 'invisible opacity-0 pointer-events-none',
  workbenchSplit: 'relative flex min-h-0 flex-1',
  workbenchBaseSurface: 'flex min-h-0 min-w-0 flex-1',
  workbenchOverlay:
    'absolute z-20 flex h-[min(42rem,calc(100%-2rem))] w-[min(48rem,calc(100%-2rem))] overflow-hidden rounded-md border border-(--border-default) bg-(--surface-panel) shadow-xl',
} as const;

function CanvasRetainedSurface({
  content,
  kind,
  visible,
  modelId,
  hasWorkspaceTabs,
}: Readonly<{
  content: ReactNode;
  kind: keyof typeof canvasWorkspaceTabs;
  visible: boolean;
  modelId: string | null | undefined;
  hasWorkspaceTabs: boolean;
}>): JSX.Element | null {
  if (content == null) return null;
  const { tabId, panelId } =
    kind === 'model' && modelId != null
      ? canvasModelWorkspaceTabIds(modelId)
      : canvasWorkspaceTabs[kind];
  const hasTab = hasWorkspaceTabs && (kind !== 'model' || modelId != null);
  return (
    <div
      {...(hasTab ? { id: panelId, role: 'tabpanel', 'aria-labelledby': tabId, tabIndex: 0 } : {})}
      aria-hidden={!visible}
      {...(visible ? {} : { inert: '' })}
      data-slot={canvasWorkspaceTabs[kind].panelId}
      className={`${canvasShellMainPanelFrameClassNames.workspaceSurface} ${
        visible ? '' : canvasShellMainPanelFrameClassNames.workspaceSurfaceInactive
      }`}
    >
      <WorkbenchDocumentVisibility.Provider value={visible}>
        {content}
      </WorkbenchDocumentVisibility.Provider>
    </div>
  );
}

export function CanvasShellWorkspaceSurfaces({
  viewport,
  editor,
  modelWorkspace,
  editorVisible,
  canvasSuspended = false,
  hasWorkspaceTabs,
  code,
  codeVisible = false,
}: Readonly<{
  viewport: ReactNode;
  editor: ReactNode;
  modelWorkspace?: CanvasShellLayout['modelWorkspace'];
  editorVisible: boolean;
  canvasSuspended?: boolean;
  hasWorkspaceTabs: boolean;
  code?: ReactNode;
  codeVisible?: boolean;
}>): JSX.Element {
  const modelVisible = editorVisible && !codeVisible;
  return (
    <div
      data-slot="canvas-workspace-surfaces"
      className={canvasShellMainPanelFrameClassNames.workspaceSurfaces}
    >
      <div className={canvasShellMainPanelFrameClassNames.workspaceSurfaces}>
        {(
          [
            {
              kind: 'canvas',
              content: viewport,
              visible: !canvasSuspended && !editorVisible && !codeVisible,
            },
            { kind: 'model', content: editor, visible: modelVisible },
            { kind: 'code', content: code, visible: codeVisible },
          ] as const
        ).map((surface) => (
          <CanvasRetainedSurface
            key={surface.kind}
            {...surface}
            modelId={modelWorkspace?.currentId}
            hasWorkspaceTabs={hasWorkspaceTabs}
          />
        ))}
        {hasWorkspaceTabs &&
          modelWorkspace?.openIds
            .filter((id) => id !== modelWorkspace.currentId)
            .map((id) => {
              const { tabId, panelId } = canvasModelWorkspaceTabIds(id);
              return <div key={id} id={panelId} role="tabpanel" aria-labelledby={tabId} hidden />;
            })}
      </div>
    </div>
  );
}

export function CanvasShellMainPanelFrame({
  children,
  defaultSize,
  nodeEntryCapture,
}: Readonly<{
  children: ReactNode;
  defaultSize: number;
  nodeEntryCapture?: CanvasNativeNodeEntryCapture;
}>): JSX.Element {
  return (
    <ResizablePanel id="canvas-shell-main-panel" order={1} defaultSize={defaultSize}>
      <div className={canvasShellMainPanelFrameClassNames.root} {...nodeEntryCapture}>
        {children}
      </div>
    </ResizablePanel>
  );
}

export function CanvasShellReadOnlyBannerSlot({
  children,
}: Readonly<{ children: ReactNode }>): JSX.Element {
  return <div className={canvasShellMainPanelFrameClassNames.readOnlyBanner}>{children}</div>;
}

export function CanvasShellContextualWorkbenchSplit({
  baseSurface,
  workbench,
  wrapInspector,
}: Readonly<{
  baseSurface: ReactNode;
  workbench?: import('./canvasShell.types').CanvasShellContextualWorkbench;
  wrapInspector?: (surface: ReactNode) => ReactNode;
}>): JSX.Element {
  const docked = workbench?.presentation === 'docked';
  const positionController = useCanvasNodeWorkbenchPosition(workbench != null && !docked);
  const panel =
    workbench == null ? null : (
      <CanvasContextualWorkbenchPanel
        title={workbench.title}
        closeLabel={workbench.closeLabel}
        description={workbench.description}
        moveLabel={workbench.moveLabel ?? workbench.title}
        onClose={() => void workbench.requestClose()}
        autoFocus={docked}
        dragHandleProps={docked ? undefined : positionController.dragHandleProps}
      >
        {workbench.panel}
      </CanvasContextualWorkbenchPanel>
    );
  const surface = (
    <div
      data-slot="canvas-contextual-workbench-base-surface"
      className={canvasShellMainPanelFrameClassNames.workbenchBaseSurface}
    >
      {baseSurface}
    </div>
  );
  return (
    <div className={canvasShellMainPanelFrameClassNames.workbenchSplit}>
      {wrapInspector?.(surface) ?? surface}
      {workbench == null || docked ? (
        panel
      ) : (
        <div
          ref={positionController.surfaceRef}
          data-slot="canvas-contextual-workbench-overlay"
          className={canvasShellMainPanelFrameClassNames.workbenchOverlay}
          style={{
            left: `${positionController.position.left}px`,
            top: `${positionController.position.top}px`,
          }}
          {...positionController.surfacePointerProps}
        >
          {panel}
        </div>
      )}
    </div>
  );
}
