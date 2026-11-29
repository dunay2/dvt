/** Resolve one execution connection from every exact composition Read and admitted input. */
import type { ConnectionRef, DvtSubstraitRelationBindingV1 } from '@dvt/contracts';
import { hasSameConnectionRef } from '@dvt/postgres-projection';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import type { CanvasDvtCompositionInput } from './canvasDvtCompositionInputCatalog';
import { canvasInputConnection } from './canvasSourceRelation';

export type CanvasCompositionConnection =
  | Readonly<{ state: 'available'; connection: ConnectionRef }>
  | Readonly<{
      state: 'unavailable';
      reason: 'missing-input' | 'mixed-connections' | 'missing-connection';
    }>;

export function resolveCanvasCompositionInput(
  binding: DvtSubstraitRelationBindingV1,
  inputs: readonly CanvasDvtCompositionInput[]
): CanvasDvtCompositionInput | undefined {
  if (binding.sourceRef == null)
    return inputs.find(
      (input) => input.producer != null && input.producer.nodeId === binding.producerRef?.nodeId
    );
  const ref = binding.sourceRef;
  return inputs.find(
    (input) =>
      input.sourceRef?.sourceObjectId === ref.sourceObjectId &&
      hasSameConnectionRef(input.sourceRef.connectionRef, ref.connectionRef)
  );
}

export function resolveCanvasCompositionConnection(
  documents: readonly SubstraitDocument[],
  inputs: readonly CanvasDvtCompositionInput[]
): CanvasCompositionConnection {
  let connection: ConnectionRef | undefined;
  const producers = documents.flatMap((document) =>
    document.sidecar.relations.filter(
      (binding) => binding.sourceRef != null || binding.producerRef != null
    )
  );
  for (const producer of producers) {
    const input = resolveCanvasCompositionInput(producer, inputs);
    if (input == null) return { state: 'unavailable', reason: 'missing-input' };
    const current = canvasInputConnection(input);
    if (connection != null && !hasSameConnectionRef(connection, current))
      return { state: 'unavailable', reason: 'mixed-connections' };
    connection = current;
  }
  return connection == null
    ? { state: 'unavailable', reason: 'missing-connection' }
    : { state: 'available', connection };
}
