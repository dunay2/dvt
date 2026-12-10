/** Plan a binary JOIN at the end of an existing flow using normal operand admission. */
import {
  admitCanvasStagedConnection,
  type CanvasStagedConnectionScope,
} from './canvasStagedConnectionAdmission';
import {
  connectCanvasStagedOperation,
  createCanvasStagedOperation,
  readCanvasStagedCompositionSignature,
  type CanvasStagedOperation,
} from './canvasStagedOperation';
import type { useCanvasRelationAnalysisSession } from './useCanvasRelationAnalysisSession';

type ExtensionScope = CanvasStagedConnectionScope &
  Readonly<{
    operations: readonly CanvasStagedOperation[];
    outputId: string | null;
    canonicalJoinRoot?: string;
  }>;

export function isJoinStage(operator: string): boolean {
  return operator === 'join' || operator === 'cross';
}

function isCompleteJoin(operation: CanvasStagedOperation): boolean {
  if (!isJoinStage(readCanvasStagedCompositionSignature(operation.operation).operator))
    return false;
  return operation.inputs.length === 2 && operation.inputs.every((input) => input != null);
}

export function planCanvasJoinExtension(
  scope: ExtensionScope,
  terminalId: string,
  producerId: string
): CanvasStagedOperation | null {
  if (!scope.editable || terminalId === producerId) return null;
  const stage = scope.operations.find((candidate) => candidate.id === terminalId);
  if (stage == null ? terminalId !== scope.canonicalJoinRoot : !isCompleteJoin(stage)) return null;
  const newJoin = createCanvasStagedOperation('inner_join');
  const candidateOperations = [...scope.operations, newJoin];
  const leftScope =
    terminalId === scope.outputId
      ? {
          ...scope,
          consumedProducerIds: scope.consumedProducerIds.filter((id) => id !== terminalId),
        }
      : scope;
  if (
    admitCanvasStagedConnection(leftScope, candidateOperations, newJoin.id, 0, terminalId) == null
  )
    return null;
  if (admitCanvasStagedConnection(scope, candidateOperations, newJoin.id, 1, producerId) == null)
    return null;
  return connectCanvasStagedOperation(
    connectCanvasStagedOperation(newJoin, 0, terminalId),
    1,
    producerId
  );
}

export function currentCanonicalJoinRoot(
  analysis: ReturnType<typeof useCanvasRelationAnalysisSession>
): string | undefined {
  if (analysis?.document == null || analysis.error != null) return undefined;
  const { session, document, revision } = analysis;
  if (revision !== session.revision || !session.hasDocument(document)) return undefined;
  const root = session.locate(session.rootId, revision);
  return isJoinStage(root.relation.relType.case ?? '') ? session.rootId : undefined;
}
