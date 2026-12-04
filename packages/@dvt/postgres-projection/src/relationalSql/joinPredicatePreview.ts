/** Project a predicate in an explicit two-input scope using the execution lowering. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { SchemaField } from '@dvt/substrait-analysis';

import { pgQualifiedColumnRef } from '../postgresAst.js';
import { renderPostgresAst } from '../renderPostgresAst.js';

import { predicateSql } from './expressions.js';

export function renderPostgresJoinPredicate(
  plan: Plan,
  expression: Expression,
  inputs: readonly (readonly Readonly<{ field: SchemaField; name: string }>[])[]
): Promise<string> {
  const fields = inputs.flatMap((input) => input.map(({ field }) => field));
  const columns = inputs.flatMap((input, side) =>
    input.map(({ name }) => pgQualifiedColumnRef(side === 0 ? 'L' : 'R', name))
  );
  return renderPostgresAst(predicateSql(expression, { plan, fields, columns }));
}
