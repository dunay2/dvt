/** Expose the mounted viewport's existing authoring commands to the workspace title bar. */
import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { CanvasViewportProps } from './CanvasViewport';
import type { CanvasContextMenuPresenter } from './canvasContextMenuPresenter.types';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasCreationOptions,
} from './canvasWorkspaceMenuContributionStore';

type Point = { x: number; y: number };
type Viewport = RefObject<HTMLDivElement | null>;

function center(viewport: Viewport, toFlow: (point: Point) => Point) {
  const bounds = viewport.current?.getBoundingClientRect();
  if (!bounds) return;
  if (!bounds.width || !bounds.height) return;
  return toFlow({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 });
}

function modelCatalogue(
  open: CanvasContextMenuPresenter['openAddNodeCatalog'],
  position: () => Point | undefined
) {
  return (opener: HTMLButtonElement) => {
    const flowPosition = position();
    if (!flowPosition) return;
    const anchor = opener.getBoundingClientRect();
    open({ x: anchor.left, y: anchor.bottom }, opener, { roles: ['transform'], flowPosition });
  };
}

export function useCanvasCreation(
  {
    canEditEdges,
    authoringNodeKinds,
    onCreateAuthoringNode,
    sourceCatalogueCanvasId,
    catalogueScopeKey,
  }: CanvasViewportProps,
  { openAddNodeCatalog }: CanvasContextMenuPresenter,
  viewport: Viewport,
  toFlow: (point: Point) => Point
) {
  const enabled =
    canEditEdges &&
    !!onCreateAuthoringNode &&
    authoringNodeKinds.some((item) => item.role === 'transform');
  const current = useRef<CanvasCreationOptions['addModel']>(undefined);
  // Geometry and handlers change while editing. Only publish a command when
  // its document or availability changes, never during an interaction frame.
  useLayoutEffect(() => {
    current.current = enabled
      ? modelCatalogue(openAddNodeCatalog, () => center(viewport, toFlow))
      : undefined;
  }, [enabled, openAddNodeCatalog, viewport, toFlow]);

  useLayoutEffect(() => {
    const { registerCreation, clearCreation } = useCanvasWorkspaceMenuContributionStore.getState();
    let mounted = true;
    const actions: CanvasCreationOptions = {
      addModel: enabled
        ? (opener) => {
            if (mounted) current.current?.(opener);
          }
        : undefined,
    };
    registerCreation(actions);
    return () => {
      mounted = false;
      clearCreation(actions);
    };
  }, [enabled, sourceCatalogueCanvasId, catalogueScopeKey]);
}
