/** External field gestures bind a producer to consumer Input, never to Output. */
import type { Connection } from '@xyflow/react';
import { useCallback } from 'react';
import { toast } from 'sonner';
import type { GraphNodeInputMapping } from '../../plugins/graph/graphNodeColumnContracts';
import type {
  CanvasColumnMappingRejection,
  CanvasColumnMappingResult,
} from './canvasColumnMappingModel';
import {
  parseCanvasColumnHandleId,
  type CanvasColumnHandleIdentity,
  type CanvasColumnPortDirection,
} from './canvasColumnHandleIdentity';
import { canvasViewCopy } from './copy';
import { formatCanvasModelOutputDependencyRejection } from './canvasCopyFormatting';

const mappingMessageKeys: Partial<
  Record<CanvasColumnMappingRejection, keyof typeof canvasViewCopy>
> = {
  dbt_output_unavailable: 'dependencyDbtOutputUnavailableMessage',
  source_not_connected: 'columnMappingRequiresDependencyMessage',
  complex_expression_not_editable: 'columnMappingComplexExpressionMessage',
  no_compatible_mappings: 'columnMappingNoCompatibleColumnsMessage',
  source_output_required: 'sourceOutputRequiredMessage',
  source_output_last_field: 'sourceOutputLastFieldMessage',
};

export function formatColumnMappingRejection(
  rejection:
    CanvasColumnMappingRejection | Extract<CanvasColumnMappingResult, { outcome: 'rejected' }>
): string {
  if (typeof rejection === 'string') return formatMappingReason(rejection);
  if (rejection.reason === 'model_output_required')
    return formatCanvasModelOutputDependencyRejection(rejection);
  if (rejection.reason === 'model_output_dependency_unavailable')
    return formatCanvasModelOutputDependencyRejection(rejection);
  return formatMappingReason(rejection.reason);
}

function formatMappingReason(reason: CanvasColumnMappingRejection): string {
  return canvasViewCopy[mappingMessageKeys[reason] ?? 'columnMappingUnavailableMessage'];
}

function isMatchingColumnPort(
  handle: CanvasColumnHandleIdentity | null,
  direction: CanvasColumnPortDirection,
  nodeId: string | null
): handle is CanvasColumnHandleIdentity {
  return handle?.direction === direction && handle.nodeId === nodeId;
}

export function useCanvasColumnMappingGesture(
  canEdit: boolean,
  mapInput: (identity: GraphNodeInputMapping) => void
) {
  return useCallback(
    (connection: Connection): boolean => {
      const source = parseCanvasColumnHandleId(connection.sourceHandle);
      const target = parseCanvasColumnHandleId(connection.targetHandle);
      if (source == null && target == null) return false;
      if (!canEdit) {
        toast.error(canvasViewCopy.mutationUnavailableMessage);
        return true;
      }
      const sourceMatches = isMatchingColumnPort(source, 'source', connection.source);
      const targetMatches = isMatchingColumnPort(target, 'target', connection.target);
      if (!sourceMatches || !targetMatches) {
        toast.error(canvasViewCopy.columnMappingUnavailableMessage);
        return true;
      }
      mapInput({
        source: { nodeId: source.nodeId, columnId: source.columnId },
        target: { nodeId: target.nodeId, inputId: target.columnId },
      });
      return true;
    },
    [canEdit, mapInput]
  );
}
