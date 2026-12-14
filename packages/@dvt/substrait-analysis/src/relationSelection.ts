/** Derive an isolated query subtree by identity. Full serialization remains an explicit document boundary. */
import { PlanSchema, type Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { clone, toBinary } from '@bufbuild/protobuf';
import { DvtSubstraitAuthoringSidecarV1Schema } from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';

import {
  requirePlanRoot,
  validateRevision,
  SubstraitAnalysisError,
  type SubstraitDocument,
} from './document.js';
import { indexSubstraitRelations, type SubstraitRelationIndex } from './relationIndex.js';
import { readRelationStructure } from './relationStructure.js';

export function selectDvtSubstraitRelation(
  document: SubstraitDocument,
  relationId: string
): SubstraitDocument {
  const inspection = indexSubstraitRelations(document);
  if (!inspection.ok) throw inspection.error;
  const { index } = inspection;
  const selected = index.relations.get(relationId);
  if (selected == null)
    throw new SubstraitAnalysisError(
      'unknown_relation',
      'The selected relation is outside the document.'
    );
  validateRevision(document);
  const included = includedRelations(index, relationId);
  const names = selected.fields.map(selectedOutputName);
  // Replace before cloning: unrelated relation trees are never copied.
  const root = document.plan.relations[0]!;

  const ordinals = selectedSubtrees(index, included);
  const plan = clone(PlanSchema, {
    ...document.plan,
    relations: [
      {
        ...root,
        relType: {
          case: 'root',
          value: { ...requirePlanRoot(document.plan), input: selected.relation, names },
        },
      },
      ...[...ordinals.keys()].map((n) => document.plan.relations[n]!),
    ],
  });
  for (const item of plan.relations) remapReferences(item, ordinals);
  return {
    plan,
    sidecar: DvtSubstraitAuthoringSidecarV1Schema.parse({
      ...document.sidecar,
      semanticPlanSha256: sha256Hex(toBinary(PlanSchema, plan)),
      relations: document.sidecar.relations.filter((binding) => included.has(binding.relationId)),
      fields: document.sidecar.fields.filter((field) => included.has(field.relationId)),
    }),
  };
}

function selectedSubtrees(
  index: SubstraitRelationIndex,
  included: ReadonlySet<string>
): Map<number, number> {
  const ordinals = new Set<number>();
  for (const id of included) {
    const rel = index.relations.get(id)!.relation.relType;
    if (rel.case === 'reference') ordinals.add(rel.value.subtreeOrdinal);
  }
  return new Map([...ordinals].sort((a, b) => a - b).map((n, i) => [n, i + 1]));
}

function remapReferences(
  item: Plan['relations'][number],
  ordinals: ReadonlyMap<number, number>
): void {
  if (!ordinals.size) return;
  const rel = item.relType;
  const tree = rel.case === 'root' ? rel.value.input : rel.value;
  const pending = [tree!];
  while (pending.length) {
    const next = pending.pop()!;
    const variant = next.relType;
    if (variant.case === 'reference')
      variant.value.subtreeOrdinal = ordinals.get(variant.value.subtreeOrdinal)!;
    pending.push(...readRelationStructure(next).inputs);
  }
}

function includedRelations(index: SubstraitRelationIndex, relationId: string): ReadonlySet<string> {
  const included = new Set<string>();
  const pending = [relationId];
  while (pending.length > 0) {
    const id = pending.pop()!;
    if (included.has(id)) continue;
    included.add(id);
    for (const input of index.relations.get(id)!.inputs) pending.push(input);
  }
  return included;
}

function selectedOutputName(field: SubstraitDocument['sidecar']['fields'][number]): string {
  if (field.displayName == null)
    throw new SubstraitAnalysisError('invalid_binding', 'A selected output name is absent.');
  return field.displayName;
}
