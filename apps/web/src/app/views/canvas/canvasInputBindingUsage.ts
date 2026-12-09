/** Allow Input changes only when they preserve authored semantic bindings. */
import { jcsCanonicalize } from '@dvt/crypto';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasInputBinding } from './canvasInputBindings';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';

import type {
  CanvasColumnMappingRejection,
  CanvasColumnMappingSource,
} from './canvasColumnMappingModel';
import type { InputSnapshot } from './canvasDraftInputSnapshot';

export function canvasInputBindingIsConsumed(
  input: CanvasInputBinding,
  consumer: CanonicalNode,
  producer: CanonicalNode | undefined
): boolean {
  const authority = readDvtTransformAuthoringAuthority(consumer);
  if (authority == null) return false;
  const { relations, fields } = authority.semanticDocument.sidecar;
  return relations.some((relation) => {
    if (relation.producerRef?.nodeId === input.source.nodeId)
      return relation.producerRef.fields.some(
        (field) => field.producerFieldId === input.source.columnId
      );
    const sourceRef = producer?.metadata?.connectedSourceRef;
    return (
      samePhysicalSource(sourceRef, relation.sourceRef) &&
      fields.some(
        (field) =>
          field.relationId === relation.relationId && field.displayName === input.source.columnId
      )
    );
  });
}

function samePhysicalSource(left: unknown, right: unknown): boolean {
  if (left == null || right == null) return false;
  return jcsCanonicalize(left) === jcsCanonicalize(right);
}

export function isSameCanvasInputSource(
  left: CanvasColumnMappingSource | undefined,
  right: CanvasColumnMappingSource
): boolean {
  return left?.nodeId === right.nodeId && left.columnId === right.columnId;
}

export function isCanvasInputConsumed(context: InputSnapshot, input: CanvasInputBinding): boolean {
  return canvasInputBindingIsConsumed(
    input,
    context.consumer,
    context.nodes.get(input.source.nodeId)
  );
}

export function planCanvasInputReplacement(
  context: InputSnapshot,
  next: CanvasInputBinding,
  previous?: CanvasInputBinding
):
  | CanvasColumnMappingRejection
  | Readonly<{
      next: CanvasInputBinding;
      previous?: CanvasInputBinding;
      duplicates: readonly CanvasInputBinding[];
      consumed?: CanvasInputBinding;
    }> {
  const duplicates = context.inputs.filter(
    (input) => input !== previous && isSameCanvasInputSource(input.source, next.source)
  );
  const consumed =
    previous != null && isCanvasInputConsumed(context, previous) ? previous : undefined;
  const blocked = replacementError(context, next, duplicates, consumed);
  return blocked ?? { next, previous, duplicates, consumed };
}

function replacementError(
  context: InputSnapshot,
  next: CanvasInputBinding,
  duplicates: readonly CanvasInputBinding[],
  consumed?: CanvasInputBinding
): CanvasColumnMappingRejection | undefined {
  if (consumed == null) return duplicates.length > 0 ? 'mapping_not_found' : undefined;
  if (consumed.state !== 'unresolved') return 'input_in_use';
  if (consumed.source.nodeId !== next.source.nodeId) return 'input_in_use';
  if (duplicates.some((input) => isCanvasInputConsumed(context, input))) return 'mapping_not_found';
  return undefined;
}
