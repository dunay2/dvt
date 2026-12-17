/** Select presentation identity from canonical relation semantics. */
import {
  SetRel_SetOp,
  type Rel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { CanvasPresentationOperation } from './canvasRelationalOperationPresentation';
import { canvasJoinOperationForType } from './canvasRelationalTreeJoinType';

export function canvasPresentationOperationForRel(rel: Rel): CanvasPresentationOperation {
  const variant = rel.relType;
  if (variant.case === 'join') return canvasJoinOperationForType(variant.value.type);
  if (variant.case === 'set') return setPresentationOperation(variant.value.op);
  const direct: Partial<Record<NonNullable<Rel['relType']['case']>, CanvasPresentationOperation>> =
    {
      cross: 'cross_join',
      project: 'field_transform',
      reference: 'reference',
      read: 'read',
      filter: 'filter',
      aggregate: 'aggregate',
      sort: 'sort',
      fetch: 'fetch',
    };
  return variant.case == null ? 'unsupported' : (direct[variant.case] ?? 'unsupported');
}

function setPresentationOperation(op: SetRel_SetOp): CanvasPresentationOperation {
  switch (op) {
    case SetRel_SetOp.UNION_ALL:
      return 'union_all';
    case SetRel_SetOp.UNION_DISTINCT:
      return 'union_distinct';
    case SetRel_SetOp.INTERSECTION_MULTISET:
      return 'intersect_distinct';
    case SetRel_SetOp.MINUS_PRIMARY:
      return 'except_distinct';
    case SetRel_SetOp.INTERSECTION_MULTISET_ALL:
      return 'intersect_all';
    case SetRel_SetOp.MINUS_PRIMARY_ALL:
      return 'except_all';
    default:
      return 'unsupported';
  }
}
