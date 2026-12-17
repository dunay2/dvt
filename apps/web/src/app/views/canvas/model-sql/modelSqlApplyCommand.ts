/** Adapt one admitted SQL proposal to the existing Model draft command. */
import { flushSync } from 'react-dom';
import type { ModelSqlCompilationResponse } from '@dvt/contracts';
import type { CanonicalNode } from '../../../types/canonical';
import { applyDvtSubstraitSemanticDocument } from '../canvasDvtTransformAuthoringAuthority';
import { createCanvasInspectorNodeDraft } from '../canvasInspectorAuthoringModel';
import type {
  CanvasRelationalTreeAuthoringContract,
  CanvasRelationalTreeApplyResult,
} from '../canvasRelationalTreeWorkbench.types';
import { useCanvasDraftCommandLifetime } from '../useCanvasDraftCommandLifetime';

export async function applyModelSqlProposal(
  node: CanonicalNode,
  authoring: CanvasRelationalTreeAuthoringContract | undefined,
  proposal: ModelSqlCompilationResponse,
  { signal, onAccepted }: Readonly<{ signal: AbortSignal; onAccepted?: () => void }>
): Promise<CanvasRelationalTreeApplyResult> {
  const unavailable = { outcome: 'rejected', reason: 'command_unavailable' } as const;
  if (signal.aborted) return unavailable;
  if (authoring?.canEditNode !== true) return unavailable;
  if (proposal.status !== 'valid') return unavailable;
  const canonical = applyDvtSubstraitSemanticDocument(node, proposal.semanticDocument);
  const draft = { ...createCanvasInspectorNodeDraft(canonical), relationalAuthoringDraft: null };
  const result = await authoring.onApplyNodeDraft(node.id, draft, {
    inputAdditions: proposal.inputAdditions.map((addition) => ({
      nodeId: addition.nodeId,
      columnId: addition.columnId,
    })),
    signal,
  });
  if (!signal.aborted && result.outcome !== 'rejected') onAccepted?.();
  return result;
}

/** Keep command acknowledgement independent of the query revision it changes itself. */
export function useModelSqlApplyCommand(onApplyingChange?: (applying: boolean) => void) {
  const lifetime = useCanvasDraftCommandLifetime((applying) => {
    // The graph store can publish synchronously. Reserve the previous layout before that write.
    if (applying) flushSync(() => onApplyingChange?.(true));
    else onApplyingChange?.(false);
  });
  const cancel = lifetime.abort;
  return {
    applying: lifetime.applying,
    isApplying: lifetime.isApplying,
    cancel,
    run: async (command: (signal: AbortSignal) => Promise<CanvasRelationalTreeApplyResult>) =>
      lifetime.run(command),
  };
}
