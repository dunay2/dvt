/** Canonical grouping order determines the field order and the meaning of the set index. */
import type { AggregateRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import { invalidSchema } from './schemaTypes.js';

export function aggregateGrouping(aggregate: AggregateRel): 'single' | 'detail-total' {
  const { groupings, groupingExpressions } = aggregate;
  const references = groupings[0]?.expressionReferences ?? [];
  if (groupings.length > 1) {
    const detail = references.length === 1 && references[0] === 0;
    const total = groupings.length === 2 && groupings[1]!.expressionReferences.length === 0;
    if (groupingExpressions.length === 1 && detail && total) return 'detail-total';
    return invalidSchema('Expected one detail grouping followed by the grand total.');
  }
  if (
    references.length !== groupingExpressions.length ||
    new Set(references).size !== references.length ||
    references.some((ordinal) => groupingExpressions[ordinal] == null)
  ) {
    return invalidSchema('Aggregate grouping references do not cover its grouping expressions.');
  }
  return 'single';
}
