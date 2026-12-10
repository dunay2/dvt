/** Owned concern: render and accept drops on one scalable canonical relational draft graph. */
import { useLayoutEffect, type ComponentProps } from 'react';
import { useRelationalLayout } from './relational-layout/RelationalLayoutSession';
import { placeCanvasCardInViewport } from './canvasRelationalUnplacedCards';
import type {
  CanvasRelationalTreeAuthoringDto,
  CanvasRelationalTreeAuthoringActions,
} from './canvasRelationalTreeAuthoringView';
import { RelationalViewportSurface } from './relational-layout/RelationalViewportSurface';
import type { useCanvasRelationalDraftProjection } from './useCanvasRelationalDraftProjection';

import {
  readCanvasRelationalOperationDrag,
  readCanvasRelationalSourceDrag,
} from './canvasRelationalTreeDrag';
import { CanvasRelationalTreeLayout } from './CanvasRelationalTreeLayout';
import { CanvasRelationalTreeZoomControls } from './CanvasRelationalTreeZoomControls';
import { useCanvasRelationalTreeViewport } from './useCanvasRelationalTreeViewport';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';

function DraftViewport({
  copy,
  data,
  actions,
  projection,
  onOpenOutput,
  onExpandRelation,
  sourceOutputFieldsByRelationId,
}: Readonly<{
  copy: CanvasRelationalTreeWorkbenchCopy;
  data: CanvasRelationalTreeAuthoringDto;
  actions: CanvasRelationalTreeAuthoringActions;
  projection: ReturnType<typeof useCanvasRelationalDraftProjection>;
  onOpenOutput: () => void;
  onExpandRelation: (relationId: string | null) => void;
  sourceOutputFieldsByRelationId?: ReadonlyMap<string, readonly string[]>;
}>): JSX.Element {
  const { draft: joinDraft, pendingSources, transformNode } = data;
  const { projection: draftProjection, selectedLocator, relationIdFor } = projection;
  const viewport = useCanvasRelationalTreeViewport();
  usePlaceNewOperationInViewport(viewport, data.selectedStagedOperationId);

  const { setPosition } = useRelationalLayout();

  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      <RelationalViewportSurface
        viewport={viewport}
        draft
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(event) => {
          event.preventDefault();
          const droppedOperation = readCanvasRelationalOperationDrag(event.dataTransfer);
          if (droppedOperation != null) {
            const position = viewport.projectPointer(event);
            const id = actions.stageOperation(droppedOperation);
            if (id != null && position != null) {
              viewport.stopAutoFit();
              setPosition(id, position);
            }
            return;
          }
          const nodeId = readCanvasRelationalSourceDrag(event.dataTransfer);
          if (nodeId != null) {
            const position = viewport.projectPointer(event);
            const id = actions.dropSource(nodeId);
            if (id != null && position != null) {
              viewport.stopAutoFit();
              setPosition(id, position);
            }
          }
        }}
      >
        <div
          ref={viewport.contentRef}
          data-slot="canvas-relational-tree-draft"
          className="w-max"
          style={{ zoom: viewport.zoom }}
        >
          <CanvasRelationalTreeLayout
            sourceOutputFieldsByRelationId={sourceOutputFieldsByRelationId}
            occurrences={{
              pending: pendingSources,
              selectedId: data.selectedPendingId,
              select: actions.selectPending,
            }}
            stagedOperations={data.stagedOperations}
            selectedStagedOperationId={data.selectedStagedOperationId}
            onSelectStagedOperation={actions.selectStagedOperation}
            onConnectStagedOperation={actions.connectStagedOperation}
            onDisconnectStagedOperation={actions.disconnectStagedOperation}
            onDisconnectRelation={actions.disconnectRelation}
            outputRelationId={data.outputRelationId}
            onConnectOutput={actions.connectOutput}
            onDisconnectOutput={actions.disconnectOutput}
            onOpenOutput={onOpenOutput}
            outputName={transformNode.name}
            root={draftProjection?.root ?? null}
            selectedLocator={selectedLocator}
            copy={copy}
            zoom={viewport.zoom}
            onManualLayout={viewport.stopAutoFit}
            semanticContext={{ transformNode, draft: joinDraft ?? undefined }}
            onExpand={(locator) => onExpandRelation(relationIdFor(locator))}
            onRemove={actions.remove}
            onSelect={(locator) => actions.selectRelation(relationIdFor(locator))}
          />
        </div>
      </RelationalViewportSurface>
      <div className="absolute bottom-3 left-3 z-10 rounded-md border border-(--border-subtle) bg-(--surface-panel) p-1 shadow-md">
        <CanvasRelationalTreeZoomControls
          copy={copy}
          zoom={viewport.zoom}
          minimumZoom={viewport.minimumZoom}
          onChange={viewport.changeZoom}
          onFit={viewport.fit}
        />
      </div>
    </div>
  );
}

export function CanvasRelationalTreeDraftViewport(
  props: ComponentProps<typeof DraftViewport>
): JSX.Element {
  return <DraftViewport {...props} />;
}

type PlacementViewport = Pick<
  ReturnType<typeof useCanvasRelationalTreeViewport>,
  'viewportRef' | 'projectPointer'
>;

/** Use the committed viewport after the Inspector has taken its space. */
function usePlaceNewOperationInViewport(
  { viewportRef, projectPointer }: PlacementViewport,
  selectedId: string | null
): void {
  const { pendingViewportPlacement, setPosition } = useRelationalLayout();
  useLayoutEffect(() => {
    if (selectedId == null) return;
    if (pendingViewportPlacement.current !== selectedId) return;
    const viewport = viewportRef.current;
    if (viewport == null) return;
    const point = measureNewOperationPosition(viewport, selectedId);
    if (point == null) return;
    const position = projectPointer({ clientX: point.x, clientY: point.y });
    if (position == null) return;
    pendingViewportPlacement.current = null;
    setPosition(selectedId, position);
  }, [viewportRef, projectPointer, pendingViewportPlacement, selectedId, setPosition]);
}

function measureNewOperationPosition(viewport: HTMLElement, id: string) {
  const node = Array.from(viewport.querySelectorAll<HTMLElement>('[data-relational-card-id]')).find(
    (element) => element.dataset.relationalCardId === id
  );
  const card = node?.closest('[data-slot="canvas-relational-card"]');
  if (card == null) return undefined;
  const frame = viewport.getBoundingClientRect();
  const size = card.getBoundingClientRect();
  if (frame.width <= 0 || frame.height <= 0) return undefined;
  const occupied = Array.from(
    viewport.querySelectorAll(
      '[data-slot="canvas-relational-card"], [data-slot="canvas-relational-tree-output"]'
    )
  )
    .filter((element) => element !== card)
    .map((element) => element.getBoundingClientRect());
  return placeCanvasCardInViewport(frame, size, occupied);
}
