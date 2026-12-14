/**
 * Owned concern: index canonical messages and validate structural identity boundaries.
 * @baseline ADR-0064: One Plan and identity sidecar, without a second semantic model.
 * @decision Reuse the contract group invariant before exposing indexed relations.
 * @consequence Readers cannot observe orphaned or externally shared internal members.
 * @version 1.0.0
 */
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  DvtSubstraitAuthoringSidecarV1Schema,
  validateDvtSubstraitAuthoringGroupsV1,
  type DvtSubstraitFieldBindingV1,
  type DvtSubstraitRelationBindingV1,
} from '@dvt/contracts';

import { requirePlanRoot, SubstraitAnalysisError, type SubstraitDocument } from './document.js';
import { indexPlan, type PlanIndex, type MutableRelation } from './relationPlan.js';

export type IndexedRelation = Readonly<{
  relation: Rel;
  binding: DvtSubstraitRelationBindingV1;
  inputs: readonly string[];
  consumers: readonly string[];
  fields: readonly DvtSubstraitFieldBindingV1[];
}>;
export type SubstraitRelationIndex = Readonly<{
  rootId: string;
  relations: ReadonlyMap<string, IndexedRelation>;
  byAnchor: ReadonlyMap<number, string>;
  fields: ReadonlyMap<string, DvtSubstraitFieldBindingV1>;
  postorder: readonly string[];
}>;
export type RelationIndexResult =
  | Readonly<{ ok: true; index: SubstraitRelationIndex }>
  | Readonly<{ ok: false; error: SubstraitAnalysisError }>;

export function indexSubstraitRelations(document: SubstraitDocument): RelationIndexResult {
  try {
    return { ok: true, index: buildRelationIndex(document) };
  } catch (error) {
    if (error instanceof SubstraitAnalysisError) return { ok: false, error };
    throw error;
  }
}

function buildRelationIndex(document: SubstraitDocument): SubstraitRelationIndex {
  const root = requirePlanRoot(document.plan);
  if (!DvtSubstraitAuthoringSidecarV1Schema.safeParse(document.sidecar).success) {
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Invalid relation or field identity bindings.'
    );
  }
  const bindings = new Map(
    document.sidecar.relations.map((binding) => [binding.relAnchor, binding])
  );
  const byAnchor = new Map<number, string>();
  const relations = new Map<string, MutableRelation>();
  const graph = { bindings, byAnchor, relations };
  const { rootId, postorder } = indexPlan(document, root.input!, graph);
  validateBindings(graph);
  const fields = indexFields(document, relations);
  return { rootId, relations, byAnchor, fields, postorder };
}

function validateBindings({ bindings, relations, byAnchor }: PlanIndex): void {
  if (relations.size !== bindings.size) {
    throw new SubstraitAnalysisError('invalid_binding', 'A relation binding is outside the plan.');
  }
  const groupIssue = validateDvtSubstraitAuthoringGroupsV1(
    bindings.values(),
    (anchor) => relations.get(byAnchor.get(anchor)!)?.relation
  );
  if (groupIssue != null)
    throw new SubstraitAnalysisError('invalid_binding', groupIssue.message, groupIssue.relationId);
}

function indexFields(
  document: SubstraitDocument,
  relations: Map<string, MutableRelation>
): SubstraitRelationIndex['fields'] {
  const fields = new Map<string, DvtSubstraitFieldBindingV1>();
  for (const field of document.sidecar.fields) {
    fields.set(field.fieldId, field);
    relations.get(field.relationId)!.fields.push(field);
  }
  for (const entry of relations.values()) {
    entry.inputs.reverse();
    entry.fields.sort((a, b) => a.outputOrdinal - b.outputOrdinal);
  }
  return fields;
}
