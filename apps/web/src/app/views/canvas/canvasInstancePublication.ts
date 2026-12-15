/** Keep publication intent local while protecting the shared transformation. */
import type { CanonicalNode } from '../../types/canonical';
import { isDvtTransformMaterialization } from './canvasDvtMaterializationPolicy';
import type { CanvasInspectorNodeDraft } from './canvasInspectorAuthoring.types';
import {
  createCanvasInspectorNodeDraft,
  hasCanvasInspectorNodeDraftChanges,
} from './canvasInspectorAuthoringModel';

function changesSharedPlan(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft,
  original: CanvasInspectorNodeDraft
): boolean {
  const current = original.dvt;
  if (current?.kind !== 'transform' || draft.dvt?.kind !== 'transform') return true;
  const { resultTarget: _target, ...proposed } = draft.dvt;
  const restored = {
    ...proposed,
    materialized: current.materialized,
    ...(current.resultTarget === undefined ? {} : { resultTarget: current.resultTarget }),
  };
  const comparable = { ...original, dvt: restored };
  if (draft.relationalAuthoringDraft !== undefined)
    comparable.relationalAuthoringDraft = draft.relationalAuthoringDraft;
  return hasCanvasInspectorNodeDraftChanges(node, comparable);
}

export function localPublication(
  node: CanonicalNode,
  draft: CanvasInspectorNodeDraft,
  updated: CanonicalNode
): CanonicalNode | null {
  if (!(node.instanceSource ?? node.instancePublication)) return updated;
  const original = createCanvasInspectorNodeDraft(node);
  const next = draft.dvt;
  // Never write a projected physical Read back to the model.
  if (next?.kind !== 'transform' || changesSharedPlan(node, draft, original)) return null;
  if (!hasCanvasInspectorNodeDraftChanges(node, { ...original, dvt: next })) return updated;
  return withPublication(updated, next);
}

function withPublication(
  updated: CanonicalNode,
  { materialized, resultTarget }: Extract<CanvasInspectorNodeDraft['dvt'], { kind: 'transform' }>
): CanonicalNode | null {
  if (!isDvtTransformMaterialization(materialized)) return null;
  return {
    ...updated,
    instancePublication: { materialized, ...(resultTarget ? { resultTarget } : {}) },
  };
}
