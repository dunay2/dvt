/** Resolve the scoped catalogue payload before the browser closes its drag session. */
import { useState } from 'react';
import {
  CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE,
  readCanvasCatalogNodeDragReference,
} from './canvasNodeDropPayload';

export type CopyModel = (id: string) => boolean | Promise<boolean>;
export type DropStatus = 'idle' | 'observing' | 'failed';

function admitCatalogDrop(
  transfer: DataTransfer,
  enabled: boolean,
  scopeKey: string | null | undefined,
  onCopy: CopyModel
): ReturnType<CopyModel> {
  if (!enabled || scopeKey == null) return false;
  const reference = readCanvasCatalogNodeDragReference(
    transfer,
    CANVAS_MODEL_COMPOSITION_DRAG_MIME_TYPE
  );
  return reference?.scopeKey === scopeKey && onCopy(reference.id);
}

export function useCanvasCatalogueDrop(
  enabled: boolean,
  scopeKey: string | null | undefined,
  onCopy: CopyModel
) {
  const [status, setStatus] = useState<DropStatus>('idle');
  const drop = async (transfer: DataTransfer): Promise<void> => {
    if (status === 'observing') return;
    const result = admitCatalogDrop(transfer, enabled, scopeKey, onCopy);
    if (typeof result !== 'boolean') setStatus('observing');
    setStatus((await result) ? 'idle' : 'failed');
  };
  return {
    status,
    drop,
    clearFailure() {
      if (status === 'failed') setStatus('idle');
    },
  };
}
