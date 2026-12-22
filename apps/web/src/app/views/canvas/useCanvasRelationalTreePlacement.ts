/** Owned concern: derive displayed relational geometry and bind card movement to its layout session. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useRelationalLayout } from './relational-layout/RelationalLayoutSession';
import { useRelationalCardMovement } from './relational-layout/useRelationalCardMovement';
import {
  CANVAS_RELATIONAL_DETAIL_ZOOM,
  type CanvasRelationalSemanticContext,
} from './canvasRelationalTreeDetails';
import { useCanvasRelationalTreeDetails } from './useCanvasRelationalTreeDetails';
import type { CanvasRelationalTreeNode } from './canvasRelationalTreeProjection';
import type { SourceOccurrenceActions } from './relational-source-occurrence/sourceOccurrenceActions';
import { projectPendingSourceOccurrence } from './canvasRelationalTreeAuthoringProjection';
import type { CanvasStagedOperation } from './canvasStagedOperation';
import { projectCanvasStagedOperation } from './canvasStagedOperationProjection';
import { projectCanvasRelationalMovableCards } from './projectCanvasRelationalMovableCards';
import { canvasRelationalInputPortHeight } from './canvasRelationalInputPorts';
import { projectCanvasCompactJoinLayout } from './canvasCompactJoinGroups';

export function useCanvasRelationalTreePlacement({
  root,
  semanticContext,
  sourceOutputFieldsByRelationId,
  stagedOperations,
  pendingSources,
  zoom,
  onManualLayout,
  onDrop,
}: Readonly<{
  root: CanvasRelationalTreeNode | null;
  semanticContext?: CanvasRelationalSemanticContext;
  sourceOutputFieldsByRelationId?: ReadonlyMap<string, readonly string[]>;
  stagedOperations: readonly CanvasStagedOperation[];
  pendingSources?: SourceOccurrenceActions['pending'];
  zoom: number;
  onManualLayout?: () => void;
  onDrop?: (producerId: string, targetId: string) => boolean;
}>) {
  const detail = useCanvasRelationalTreeDetails(
    root,
    semanticContext,
    sourceOutputFieldsByRelationId,
    stagedOperations
  );
  const session = useRelationalLayout();
  const {
    projectLayout,
    expanded,
    toggleDetail,
    displayedCards,
    displayedRootId,
    retainPositions,
    compactJoins,
  } = session;
  const zoomRevealsDetail = !(
    session.compact ?? Math.round(zoom * 100) < CANVAS_RELATIONAL_DETAIL_ZOOM * 100
  );
  const detachedSources = useMemo(
    () => pendingSources?.map(projectPendingSourceOccurrence) ?? [],
    [pendingSources]
  );
  const detached = useMemo(
    () => [...detachedSources, ...stagedOperations.map(projectCanvasStagedOperation)],
    [detachedSources, stagedOperations]
  );
  const sizes = useMemo(() => {
    const visible = new Map(detail.sizes);
    const visit = (node: CanvasRelationalTreeNode): void => {
      if (!zoomRevealsDetail && !expanded.has(node.relationId ?? node.locator))
        visible.delete(node.locator);
      node.children.forEach((child) => visit(child.node));
    };
    if (root != null) visit(root);
    detached.forEach(visit);
    for (const operation of stagedOperations) {
      const size = visible.get(operation.id) ?? { width: 224, height: 76 };
      const height = Math.max(size.height, canvasRelationalInputPortHeight(operation));
      if (height > size.height) visible.set(operation.id, { ...size, height });
    }
    return visible;
  }, [root, detached, detail, expanded, zoomRevealsDetail, stagedOperations]);
  const fullLayout = useMemo(
    () => projectLayout(root, sizes, detached),
    [root, sizes, detached, projectLayout]
  );
  const compactFrame = useRef<typeof fullLayout.expansionFrame>();
  const { layout, groups } = useMemo(
    () =>
      projectCanvasCompactJoinLayout(
        fullLayout,
        stagedOperations,
        compactJoins,
        session.positions.size ? compactFrame.current : undefined
      ),
    [fullLayout, stagedOperations, compactJoins, session.positions]
  );
  const movableCards = useMemo(() => projectCanvasRelationalMovableCards(layout), [layout]);
  const rootId = root?.relationId ?? null;
  useLayoutEffect(() => {
    // When the graph becomes editable as individual cards the original root
    // survives in the detached set. Anchor the previous committed frame before paint.
    const previous = displayedRootId.current;
    displayedRootId.current = rootId;
    if (
      rootId == null &&
      previous != null &&
      detached.some((node) => node.relationId === previous)
    ) {
      retainPositions();
    }
    compactFrame.current = layout.expansionFrame;
    displayedCards.current = movableCards;
  }, [
    displayedCards,
    displayedRootId,
    rootId,
    detached,
    retainPositions,
    movableCards,
    layout.expansionFrame,
  ]);
  const movement = useRelationalCardMovement(movableCards, zoom, session, {
    onManualLayout,
    onDrop,
  });
  return {
    layout,
    groups,
    movement,
    graphs: detail.graphs,
    expanded,
    zoomRevealsDetail,
    toggleDetail,
    retainPositions,
  };
}
