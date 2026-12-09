/** Convert the relational query and authoring status into the Workbench's existing notice. */
import type { CanvasRelationalAnalysis } from './canvasRelationalAnalysis';
import type { CanvasRelationalTreeProjectionResult } from './canvasRelationalTreeProjection';
import type { CanvasRelationalTreeWorkbenchCopy } from './canvasRelationalTreeWorkbench.types';

export function relationUnavailableMessage(
  query: Readonly<{
    analysis: CanvasRelationalAnalysis;
    result: CanvasRelationalTreeProjectionResult;
  }>,
  restorationUnavailable: boolean,
  copy: CanvasRelationalTreeWorkbenchCopy
): string | null {
  if (query.analysis.semantic?.state === 'retained')
    return copy.relationalTreeProducerFieldsUnavailableMessage;
  if (restorationUnavailable) return copy.relationalTreeInputIdentityUnavailableMessage;
  if (query.result.ok) return null;
  switch (query.result.failure.code) {
    case 'invalid-semantic-authority':
      return copy.relationalTreeInvalidMessage;
    case 'input-identity-unavailable':
      return copy.relationalTreeInputIdentityUnavailableMessage;
    default:
      return copy.relationalTreeUnavailableMessage;
  }
}
