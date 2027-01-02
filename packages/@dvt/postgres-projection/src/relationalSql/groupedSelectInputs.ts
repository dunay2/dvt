/** Resolve transparent SELECT boundaries by identity without rewriting the indexed plan. */
import { SortFieldSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { equals } from '@bufbuild/protobuf';
import type { IndexedRelation, SubstraitSchemas } from '@dvt/substrait-analysis';

import { forwardsAllFields, standardRelationCommon } from './relations.js';

type Inputs = ReadonlyMap<string, IndexedRelation>;

function repeatedOrder(entry: IndexedRelation, input: IndexedRelation): boolean {
  const outer = entry.relation.relType;
  const inner = input.relation.relType;
  if (outer.case !== 'sort' || inner.case !== 'sort') return false;
  const prior = inner.value.sorts;
  return (
    prior.length === outer.value.sorts.length &&
    prior.every((key, index) => equals(SortFieldSchema, key, outer.value.sorts[index]!))
  );
}

function transparentInput(
  entry: IndexedRelation,
  inputs: Inputs,
  schemas: SubstraitSchemas['schemas']
): IndexedRelation | undefined {
  if (entry.inputs.length !== 1) return;
  const id = entry.inputs[0]!;
  if (forwardsAllFields(entry.relation, schemas.get(id)!.length)) return inputs.get(id);
  const input = inputs.get(id)!;
  return repeatedOrder(entry, input) ? input : undefined;
}

const blockOperators = new Set(['read', 'join', 'aggregate', 'sort', 'project']);

/** A projection may reorder final outputs. Every interior emit must be a full pass-through. */
function admitsEmit(
  entry: IndexedRelation,
  inner: IndexedRelation | undefined,
  rootId: string
): boolean {
  const variant = entry.relation.relType;
  if (standardRelationCommon(variant)?.emitKind.case !== 'emit') return true;
  return variant.case === 'project' && (inner != null || entry.binding.relationId === rootId);
}

export function groupedSelectInputs({ index, schemas }: SubstraitSchemas): Inputs | undefined {
  const inputs = new Map<string, IndexedRelation>();
  for (const id of index.postorder) {
    const entry = index.relations.get(id)!;
    const variant = entry.relation.relType;
    if (!blockOperators.has(variant.case ?? '')) return;
    if (entry.binding.producerRef) return;
    const inner = transparentInput(entry, inputs, schemas);
    if (!admitsEmit(entry, inner, index.rootId)) return;
    inputs.set(id, inner ?? entry);
  }
  return inputs;
}
