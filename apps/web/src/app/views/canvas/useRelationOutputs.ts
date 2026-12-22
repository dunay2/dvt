/**
 * Owned concern: query selected output slots and canonical calculated descriptions.
 * @baseline ADR-0064: expression identity is read from the same canonical relation revision.
 * @decision Enrich natural slots through the shared dependency model and output eligibility policy.
 * @consequence Retained JOIN slots stay editable without admitting unavailable fields elsewhere.
 * @version 1.1.0
 */
import type { ContextType } from 'react';
import { showWindowAliases } from './canvasWindowAlias';
import { useContext, useEffect, useState } from 'react';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { relationOutputSlots } from './canvasRelationOutputSchema';
import { readCanvasTransformDependencyModel } from './canvasTransformDependencyModel';

type Analysis = NonNullable<ContextType<typeof CanvasRelationAnalysisContext>>;

async function querySlots(analysis: Analysis, relationId: string, signal: AbortSignal) {
  const { session, revision, document } = analysis;
  const target = session.locate(relationId, revision);
  const inputs = await Promise.all(target.inputs.map((id) => session.query(id, signal)));
  signal.throwIfAborted();
  session.locate(relationId, revision);
  const dependencies =
    target.relation.relType.case === 'project'
      ? readCanvasTransformDependencyModel(target, (id) => session.locate(id, revision))
      : undefined;
  const available = relationOutputSlots(target, inputs, dependencies).filter((slot) =>
    session.allowsOutputSchema(relationId, slot.schema)
  );
  const slots = showWindowAliases(available, {
    fields: document!.sidecar.fields,
    root: session.rootId,
    target,
    inputCount: inputs[0]?.fields.length ?? 0,
  });
  return { analysis, relationId, slots, physical: target.relation.relType.case === 'read' };
}

type Result = Awaited<ReturnType<typeof querySlots>>;
function visibleSlots(settled: Result | null, analysis: Analysis | null, relationId: string) {
  if (!analysis || analysis.error != null) return null;
  if (settled?.relationId !== relationId) return null;
  if (settled.analysis.session !== analysis.session) return null;
  // Retain the focused form during acknowledgement. Only the current revision can publish lineage.
  return { ...settled, current: settled.analysis.revision === analysis.revision };
}
export function useRelationOutputs(relationId: string) {
  const analysis = useContext(CanvasRelationAnalysisContext);
  const [settled, setSettled] = useState<Result | null>(null);
  useEffect(() => {
    if (analysis?.document == null || analysis.error != null) return;
    const cancellation = new AbortController();
    const publish = (value: Result | null) => {
      if (!cancellation.signal.aborted) setSettled(value);
    };
    void querySlots(analysis, relationId, cancellation.signal).then(publish, () => publish(null));
    return () => cancellation.abort();
  }, [analysis, relationId]);
  return visibleSlots(settled, analysis, relationId);
}
