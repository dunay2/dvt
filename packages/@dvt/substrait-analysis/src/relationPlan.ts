/** Traverse the physical trees first, resolving shared edges only to earlier definitions. */
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { DvtSubstraitFieldBindingV1, DvtSubstraitRelationBindingV1 } from '@dvt/contracts';

import { SubstraitAnalysisError, type SubstraitDocument } from './document.js';
import { readRelationStructure } from './relationStructure.js';

export type MutableRelation = {
  relation: Rel;
  binding: DvtSubstraitRelationBindingV1;
  inputs: string[];
  consumers: string[];
  fields: DvtSubstraitFieldBindingV1[];
};

export type PlanIndex = Readonly<{
  bindings: ReadonlyMap<number, DvtSubstraitRelationBindingV1>;
  byAnchor: Map<number, string>;
  relations: Map<string, MutableRelation>;
}>;

export function indexPlan(
  document: SubstraitDocument,
  root: Rel,
  graph: PlanIndex
): { rootId: string; postorder: string[] } {
  const { relations } = graph;
  const postorder: string[] = [];
  const definitions: string[] = [];
  for (const item of document.plan.relations.slice(1)) {
    if (item.relType.case !== 'rel')
      throw new SubstraitAnalysisError(
        'invalid_structure',
        'Only the first relation may be a root.'
      );
    const ids = indexTree(item.relType.value, graph);
    attachReferences(ids, relations, definitions);
    definitions.push(ids[0]!);
    postorder.push(...ids.reverse());
  }
  const main = indexTree(root, graph);
  attachReferences(main, relations, definitions);
  if (definitions.some((id) => !relations.get(id)!.consumers.length))
    throw new SubstraitAnalysisError('invalid_structure', 'Unreachable shared definition.');
  const rootId = main[0]!;
  postorder.push(...main.reverse());
  return { rootId, postorder };
}

function relationBinding(
  relation: Rel,
  anchor: number | undefined,
  { bindings, byAnchor }: PlanIndex
): DvtSubstraitRelationBindingV1 {
  const binding = bindings.get(anchor ?? -1);
  if (binding == null || byAnchor.has(binding.relAnchor)) {
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Every relation occurrence must have one unique anchor and binding.'
    );
  }
  if (binding.producerRef != null && relation.relType.case !== 'read')
    throw new SubstraitAnalysisError(
      'invalid_binding',
      'Only an input Read can reference a producer.'
    );
  return binding;
}

function indexTree(root: Rel, graph: PlanIndex): string[] {
  const { byAnchor, relations } = graph;
  const preorder: string[] = [];
  const pending: { relation: Rel; consumer?: string }[] = [{ relation: root }];
  while (pending.length > 0) {
    const { relation, consumer } = pending.pop()!;
    const { common, inputs } = readRelationStructure(relation);
    const binding = relationBinding(relation, common?.relAnchor, graph);
    const id = binding.relationId;
    byAnchor.set(binding.relAnchor, id);
    relations.set(id, {
      relation,
      binding,
      inputs: [],
      consumers: consumer == null ? [] : [consumer],
      fields: [],
    });
    preorder.push(id);
    if (consumer != null) relations.get(consumer)!.inputs.push(id);
    // Right-first preorder reversed below gives left-to-right postorder.
    for (const input of inputs) pending.push({ relation: input, consumer: id });
  }
  return preorder;
}

/** Earlier definitions form a topological order, so an input cannot point back to its consumer. */
function attachReferences(
  ids: readonly string[],
  relations: Map<string, MutableRelation>,
  definitions: readonly string[]
): void {
  for (const id of ids) {
    const ref = relations.get(id)!;
    const variant = ref.relation.relType;
    if (variant.case !== 'reference') continue;
    const target = definitions[variant.value.subtreeOrdinal - 1];
    if (target == null)
      throw new SubstraitAnalysisError(
        'invalid_structure',
        'Invalid or cyclic Substrait reference.',
        id
      );
    ref.inputs.push(target);
    relations.get(target)!.consumers.push(id);
  }
}
