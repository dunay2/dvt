/** Selection lifetime for replacement menus; initial/append discovery remains with its session. */
import { useContext, useEffect, useState, type ContextType } from 'react';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { queryCompositionChoices } from './canvasCompositionChoices';
import { relationOperation } from './canvasRelationOperation';

type Selection = Readonly<{
  analysis: ContextType<typeof CanvasRelationAnalysisContext>;
  relationId: string | null;
  readOnly: boolean;
}>;

function matchesSelection(candidate: Selection | null, current: Selection): boolean {
  if (candidate == null || candidate.analysis !== current.analysis) return false;
  return candidate.relationId === current.relationId && candidate.readOnly === current.readOnly;
}

function canQuery(analysis: Selection['analysis']): analysis is NonNullable<Selection['analysis']> {
  return analysis?.document != null && analysis.error == null;
}

export function useCompositionChoices(
  relationId: string | null,
  readOnly: boolean,
  enabled: boolean
) {
  const analysis = useContext(CanvasRelationAnalysisContext);
  const [settled, setSettled] = useState<
    | (Selection & {
        choices: Awaited<ReturnType<typeof queryCompositionChoices>>;
        operation: ReturnType<typeof relationOperation>;
      })
    | null
  >(null);
  useEffect(() => {
    if (!enabled || !canQuery(analysis)) return;
    const controller = new AbortController();
    const id = relationId ?? analysis.session.rootId;
    void queryCompositionChoices(analysis.session, {
      relationId: id,
      revision: analysis.revision,
      readOnly,
      signal: controller.signal,
    })
      .then((choices) => {
        controller.signal.throwIfAborted();
        setSettled({
          analysis,
          relationId,
          readOnly,
          choices,
          operation: relationOperation(analysis.session, id),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSettled(null);
      });
    return () => controller.abort();
  }, [analysis, relationId, readOnly, enabled]);
  return enabled && matchesSelection(settled, { analysis, relationId, readOnly }) ? settled : null;
}
