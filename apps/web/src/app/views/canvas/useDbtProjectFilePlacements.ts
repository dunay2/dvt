/** Owned concern: admit and resolve visual resource references through the existing Canvas layout rail. */
import { useCallback, useMemo, type DragEventHandler } from 'react';
import type { NodeChange } from '@xyflow/react';
import { useCanvasDropPosition } from './CanvasViewportProjection';
import { randomUuidV4 } from '@dvt/crypto';
import {
  useCanvasInteractionStore,
  type CanvasResourceInstance,
} from '../../stores/canvasInteractionStore';
import type { CanonicalNode } from '../../types/canonical';
import {
  CANVAS_CATALOG_NODE_DRAG_MIME_TYPE,
  readCanvasCatalogNodeDragReference,
} from './canvasNodeDropPayload';
import {
  isPlaceableCanvasResource,
  projectCanvasResourcePlacements,
} from './canvasResourcePlacements';

const EMPTY_INSTANCES: readonly CanvasResourceInstance[] = [];

export function useDbtProjectFilePlacements({
  layoutKey,
  resources,
  canPlaceReferences,
}: Readonly<{
  layoutKey: string;
  resources: readonly CanonicalNode[];
  canPlaceReferences: boolean;
}>) {
  const instances = useCanvasInteractionStore(
    (state) => state.canvasLayouts[layoutKey]?.resourceInstances ?? EMPTY_INSTANCES
  );
  const place = useCanvasInteractionStore((state) => state.placeCanvasResourceInstance);
  const remove = useCanvasInteractionStore((state) => state.removeCanvasResourceInstance);
  const resourcesById = useMemo(
    () => new Map(resources.map((node) => [node.id, node])),
    [resources]
  );
  const projection = useMemo(
    () => projectCanvasResourcePlacements(resources, instances),
    [resources, instances]
  );
  const removeInstance = useCallback(
    (id: string) => {
      if (projection.definitionIdByInstanceId.has(id))
        remove({ workspaceKey: layoutKey, instanceId: id });
    },
    [layoutKey, projection.definitionIdByInstanceId, remove]
  );
  const applyNodeChanges = useCallback(
    (changes: NodeChange[]): NodeChange[] => {
      return changes.filter((change) => {
        if (change.type !== 'remove') return true;
        removeInstance(change.id);
        return false;
      });
    },
    [removeInstance]
  );
  const placeResource = useCallback(
    (resourceId: string, position: { x: number; y: number }): boolean => {
      if (!canPlaceReferences) return false;
      const resource = resourcesById.get(resourceId);
      if (resource == null || !isPlaceableCanvasResource(resource)) return false;
      place(layoutKey, { id: randomUuidV4(), resourceId }, position);
      return true;
    },
    [canPlaceReferences, layoutKey, place, resourcesById]
  );

  const gestures = useFileReferenceDrag(layoutKey, canPlaceReferences, placeResource);
  return { ...projection, placeResource, removeInstance, applyNodeChanges, ...gestures };
}

function useFileReferenceDrag(
  layoutKey: string,
  enabled: boolean,
  placeResource: (id: string, point: { x: number; y: number }) => boolean
) {
  const position = useCanvasDropPosition();
  const accepts = useCallback(
    (transfer: DataTransfer) =>
      enabled && transfer.types.includes(CANVAS_CATALOG_NODE_DRAG_MIME_TYPE),
    [enabled]
  );
  const onDragOver = useCallback<DragEventHandler<HTMLDivElement>>(
    (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = accepts(event.dataTransfer) ? 'copy' : 'none';
    },
    [accepts]
  );
  const onDrop = useCallback<DragEventHandler<HTMLDivElement>>(
    (event) => {
      event.preventDefault();
      const { dataTransfer } = event;
      dataTransfer.dropEffect = 'none';
      if (!accepts(dataTransfer)) return;
      const reference = readCanvasCatalogNodeDragReference(dataTransfer);
      if (reference?.scopeKey !== layoutKey) return;
      if (placeResource(reference.id, position(event))) dataTransfer.dropEffect = 'copy';
    },
    [accepts, layoutKey, placeResource, position]
  );
  return { onDragOver, onDrop };
}
