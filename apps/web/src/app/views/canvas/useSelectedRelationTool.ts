/** Compose the shared operand query with one presentation policy. */
import { useSelectedRelationInput } from './useSelectedRelationInput';
import {
  projectSelectedRelationTool,
  selectedUnaryToolIds,
  type selectedUnaryTools,
} from './canvasSelectedRelationTools';
import type { CanvasPresentationOperation } from './canvasRelationalOperationPresentation';
import type { SubstraitDocument } from '@dvt/substrait-analysis';

export function useSelectedRelationTools(
  document: SubstraitDocument | null,
  relationId: string | null
) {
  const input = useSelectedRelationInput(relationId, 'insert');
  const unary = selectedUnaryToolIds.flatMap((operation) => {
    const tool = projectSelectedRelationTool(input, operation);
    return tool == null ? [] : [tool];
  });
  return {
    targetId: input?.targetId,
    tools: document == null ? [] : unary,
  };
}

/** Only ask for operand facts when the selected properties use a typed unary form. */
export function useInspectedOperator(
  inspection: Readonly<{ operation: CanvasPresentationOperation; relationId: string | null }> | null
) {
  const operation = inspection?.operation;
  const bound = operation === 'filter' || operation === 'aggregate';
  const input = useSelectedRelationInput(bound ? (inspection?.relationId ?? null) : null, 'edit');
  return bound ? projectSelectedRelationTool(input, operation) : null;
}

export function useSelectedRelationTool(
  relationId: string | null,
  operation: keyof typeof selectedUnaryTools,
  intent: 'insert' | 'edit'
) {
  const input = useSelectedRelationInput(relationId, intent);
  const tool = projectSelectedRelationTool(input, operation);
  return input == null || tool == null ? null : { ...input, tool };
}
