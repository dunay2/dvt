/** Decide whether a whole admitted physical plan fits one PostgreSQL SELECT. */
import {
  JoinRel_JoinType,
  type AggregateRel,
  type JoinRel,
  type SortField,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { IndexedRelation, SubstraitSchemas } from '@dvt/substrait-analysis';

import type { DvtPostgresOrderKey } from '../sortFetchPostgresProjection.js';

import { groupedSelectInputs } from './groupedSelectInputs.js';
import { isDirectGrouping } from './grouping.js';
import { groupedOrder } from './ordering.js';

export type GroupedSelectLayout = Readonly<{
  join: JoinRel;
  joinId: string;
  reads: readonly IndexedRelation[];
  aggregate: AggregateRel;
  orderBy: readonly DvtPostgresOrderKey[];
  outputOrdinals: readonly number[];
}>;

/** Never drop a checked measure, even if a final Project hides it. */
function outputOrder(root: IndexedRelation, width: number): readonly number[] | undefined {
  const variant = root.relation.relType;
  const common = variant.case === 'project' ? variant.value.common : undefined;
  if (common?.emitKind.case !== 'emit') return Array.from({ length: width }, (_, i) => i);
  const order = common.emitKind.value.outputMapping;
  if (order.length !== width || new Set(order).size !== width) return undefined;
  return order;
}

type Relations = SubstraitSchemas['index']['relations'];

type OrderedGroup = Readonly<{ entry: IndexedRelation; sorts: readonly SortField[] }>;
function orderedGroup(relations: Relations, root: IndexedRelation): OrderedGroup {
  const outer = root.relation.relType;
  const entry =
    outer.case === 'project' && outer.value.expressions.length === 0
      ? relations.get(root.inputs[0]!)!
      : root;
  const order = entry.relation.relType;
  if (order.case !== 'sort' || !order.value.sorts.length) return { entry, sorts: [] };
  return { entry: relations.get(entry.inputs[0]!)!, sorts: order.value.sorts };
}

function physicalJoin(
  relations: Relations,
  entry: IndexedRelation
): Pick<GroupedSelectLayout, 'join' | 'joinId' | 'reads'> | undefined {
  const input = relations.get(entry.inputs[0]!)!;
  const variant = input.relation.relType;
  if (variant.case !== 'join' || variant.value.type !== JoinRel_JoinType.INNER) return undefined;
  const reads = input.inputs.map((id) => relations.get(id)!);
  if (!reads.every((entry) => entry.binding.sourceRef != null)) return undefined;
  return { join: variant.value, joinId: input.binding.relationId, reads };
}

export function groupedSelectLayout(analysis: SubstraitSchemas): GroupedSelectLayout | undefined {
  const relations = groupedSelectInputs(analysis);
  if (!relations) return;
  const root = relations.get(analysis.index.rootId)!;
  const ordered = orderedGroup(relations, root);
  const group = ordered.entry.relation.relType;
  if (group.case !== 'aggregate' || !isDirectGrouping(group.value)) return;
  const inputs = physicalJoin(relations, ordered.entry);
  if (!inputs) return;
  const outputOrdinals = outputOrder(
    root,
    analysis.schemas.get(ordered.entry.binding.relationId)!.length
  );
  if (!outputOrdinals) return;
  const orderBy = groupedOrder(ordered.sorts, outputOrdinals);
  if (!orderBy) return;
  return { ...inputs, aggregate: group.value, orderBy, outputOrdinals };
}
