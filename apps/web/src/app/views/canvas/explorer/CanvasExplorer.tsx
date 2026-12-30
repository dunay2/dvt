/**
 * Owned concern: explorer disclosure and shell visibility, not graph selection or authoring.
 * Reason: the layout projection is the one owner of retained dock disclosure and width.
 * Corner invariant: moving template contracts cannot remount the graph or the catalogue.
 * @baseline GH-3610: one retained panel, no graph mutation or automatic fit on toggle.
 * @decision Delegate layout to the existing resizable primitive and content to adapters.
 * @consequence Main and semantic views share interaction without sharing domain commands.
 * @version 1.0.0
 */
import {
  ComparisonExplorer,
  ComparisonExplorerFallback,
  DocumentForeground,
} from '../../../components/shell/workbenchContext';
import { WorkbenchDocumentVisibility } from '../../../components/workbench/WorkbenchDocumentVisibility';
import {
  useContext,
  useId,
  type KeyboardEvent,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import { useShellActivityRail } from '../../../components/shell/ShellActivityRail';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useUiLayoutStore } from '../../../stores/uiLayoutStore';
import { WorkbenchExplorer } from './WorkbenchExplorer';
import { CanvasExplorerTemplate } from './CanvasExplorer.templates';
import type {
  CanvasExplorerActivityRail,
  CanvasExplorerHeading,
  CanvasExplorerNavigationAction,
  CanvasExplorerProjectWorkspace,
} from './CanvasExplorer.types';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import { useCanvasExplorerResize } from './useCanvasExplorerResize';

export function CanvasExplorer({
  elements,
  heading,
  projectFiles,
  children,
  rootRef,
  workspaceTask,
  activityRail,
  openerId,
  explorerScope,
}: Readonly<{
  elements: ReactNode | ((enabled: boolean) => ReactNode);
  heading?: CanvasExplorerHeading;
  projectFiles?: CanvasExplorerProjectWorkspace;
  children: ReactNode;
  rootRef?: RefObject<HTMLDivElement>;
  workspaceTask?: ReactNode;
  activityRail?: CanvasExplorerActivityRail;
  openerId?: string;
  explorerScope?: string | null;
}>): JSX.Element {
  const shellOwned = useShellActivityRail();
  const { mode, widthPercent } = useUiLayoutStore((state) => state.canvasExplorer);
  const dispatch = useUiLayoutStore((state) => state.dispatchCanvasExplorer);
  const admitted = useContext(DocumentForeground);
  const sharedDock = useContext(ComparisonExplorer);
  const comparisonFallback = useContext(ComparisonExplorerFallback);
  const ownsDock = admitted || (sharedDock != null && comparisonFallback);
  // Keep the private dock's width while the inactive Canvas measures its next graph.
  const expanded = mode === 'expanded' && (ownsDock || sharedDock == null);
  const visible = mode !== 'closed';
  const hasProjectFiles = projectFiles != null;
  const id = useId();
  const focusOpener = (): void => {
    document
      .getElementById(
        openerId ?? (shellOwned ? 'shell-canvas-navigation' : `${id}-elements-button`)
      )
      ?.focus();
  };
  const collapse = (): void => {
    projectFiles?.onCanvas();
    dispatch({ type: 'collapse' });
    focusOpener();
  };
  const dock = useCanvasExplorerResize({
    groupId: `${id}-panels`,
    expanded,
    widthPercent,
    onWidthChange: (size) => dispatch({ type: 'resize', widthPercent: size }),
    onCollapse: collapse,
  });
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const toggle = (key: CanvasExplorerNavigationAction): void => {
    if (key === 'git') {
      if (projectFiles != null) void projectFiles.onActivate().catch(() => undefined);
      return;
    }
    projectFiles?.onCanvas();
    dispatch({ type: activityRail?.codeVisible === true ? 'expand' : 'toggle' });
  };
  const onKeyToggle = (
    key: CanvasExplorerNavigationAction,
    event: KeyboardEvent<HTMLButtonElement>
  ): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) toggle(key);
  };
  const foreground = useContext(WorkbenchDocumentVisibility);
  const browsing =
    ownsDock &&
    expanded &&
    foreground &&
    activityRail?.codeVisible !== true &&
    workspaceTask == null;
  const catalogue = typeof elements === 'function' ? elements(browsing) : elements;
  return (
    <CanvasExplorerTemplate
      id={id}
      heading={heading}
      active={visible && expanded ? 'elements' : null}
      visible={visible}
      dock={dock}
      copy={copy}
      rootRef={rootRef}
      workspaceTask={workspaceTask}
      activityRail={activityRail}
      shellOwned={shellOwned}
      elements={
        explorerScope == null ? (
          catalogue
        ) : (
          <WorkbenchExplorer key={explorerScope} copy={copy} visible={browsing}>
            {catalogue}
          </WorkbenchExplorer>
        )
      }
      hasProjectFiles={hasProjectFiles}
      onToggle={toggle}
      onKeyToggle={onKeyToggle}
      onCollapse={collapse}
      onClose={() => {
        projectFiles?.onCanvas();
        dispatch({ type: 'close' });
        focusOpener();
      }}
    >
      {children}
    </CanvasExplorerTemplate>
  );
}
