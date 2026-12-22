/** One admission check for inspecting and reconfiguring a saved ranking window. */
import type { Rel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { DvtSubstraitSortDirection } from '@dvt/postgres-projection';
import { rankingFunction } from './canvasMeasureFunctions';
import { selectedSortDirections } from './canvasSelectedRelationSortFetch';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

export function projectedWindow(relation: Rel) {
  const project = relation.relType;
  if (project.case !== 'project' || project.value.expressions.length !== 1) return;
  const expression = project.value.expressions[0]!.rexType;
  if (expression.case === 'windowFunction') return expression.value;
}

export function readWindowOrder(window: NonNullable<ReturnType<typeof projectedWindow>>) {
  if (window.sorts.length !== 1) return;
  const { expr, sortKind } = window.sorts[0]!;
  if (sortKind.case !== 'direction' || !selectedSortDirections.has(sortKind.value)) return;
  const ordinal = dvtSubstraitExpression.fieldOrdinal(expr);
  if (ordinal != null) return { ordinal, direction: sortKind.value as DvtSubstraitSortDirection };
}

export function windowBinding(plan: Plan, relation: Rel) {
  const window = projectedWindow(relation);
  if (!window) return { restriction: 'windowShape' } as const;
  const name = rankingFunction.read(plan, window);
  if (!name) return { restriction: 'windowShape' } as const;
  const order = readWindowOrder(window);
  if (!order) return { restriction: 'windowOrder', name } as const;
  const partitions = window.partitions.map((key) => dvtSubstraitExpression.fieldOrdinal(key));
  if (!partitions.every((key): key is number => key != null))
    return { restriction: 'windowPartitions', name } as const;
  if (new Set(partitions).size !== partitions.length)
    return { restriction: 'windowPartitions', name } as const;
  return { window, name, partitions, ...order } as const;
}
