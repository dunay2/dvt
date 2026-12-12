/** Expose the mounted viewport's existing authoring commands to the workspace title bar. */
import { useLayoutEffect, type RefObject } from 'react';
import type { NodeKindRegistration } from '../../plugins/nodeTypeContracts';
import type { CanvasViewportProps } from './CanvasViewport';
import type { CanvasContextMenuPresenter } from './canvasContextMenuPresenter.types';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasCreationOptions,
} from './canvasWorkspaceMenuContributionStore';

type Point = { x: number; y: number };
type Role = NodeKindRegistration['role'];
type Viewport = RefObject<HTMLDivElement | null>;

function center(viewport: Viewport, toFlow: (point: Point) => Point) {
  const bounds = viewport.current?.getBoundingClientRect();
  if (!bounds) return;
  if (!bounds.width || !bounds.height) return;
  return toFlow({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
}

function catalogue(
  roles: Role[],
  open: CanvasContextMenuPresenter['openAddNodeCatalog'],
  position: () => Point | undefined
) {
  if (!roles.length) return;
  return (opener: HTMLButtonElement) => {
    const flowPosition = position();
    if (!flowPosition) return;
    const anchor = opener.getBoundingClientRect();
    open({ x: anchor.left, y: anchor.bottom }, opener, { roles, flowPosition });
  };
}

function importAction(
  open: CanvasViewportProps['onOpenSourceImport'],
  position: () => Point | undefined
) {
  if (!open) return;
  return () => {
    const point = position();
    if (point) open(point);
  };
}

export function useCanvasCreation(
  {
    canEditEdges,
    authoringNodeKinds,
    onCreateAuthoringNode,
    canOpenSourceImport,
    onOpenSourceImport,
  }: CanvasViewportProps,
  { openAddNodeCatalog }: CanvasContextMenuPresenter,
  viewport: Viewport,
  toFlow: (point: Point) => Point
) {
  useLayoutEffect(() => {
    const { registerCreation, clearCreation } = useCanvasWorkspaceMenuContributionStore.getState();
    const roles =
      canEditEdges && onCreateAuthoringNode ? authoringNodeKinds.map((item) => item.role) : [];
    const position = () => center(viewport, toFlow);
    const actions: CanvasCreationOptions = {
      addModel: catalogue(
        roles.filter((role) => role === 'transform'),
        openAddNodeCatalog,
        position
      ),
      otherComponents: catalogue(
        roles.filter((role) => role !== 'transform' && role !== 'input'),
        openAddNodeCatalog,
        position
      ),
      importSource: importAction(canOpenSourceImport ? onOpenSourceImport : undefined, position),
    };
    registerCreation(actions);
    return () => clearCreation(actions);
  }, [
    canEditEdges,
    authoringNodeKinds,
    onCreateAuthoringNode,
    canOpenSourceImport,
    onOpenSourceImport,
    openAddNodeCatalog,
    viewport,
    toFlow,
  ]);
}
