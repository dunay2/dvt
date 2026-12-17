/** Render canonical calls for the expression inspector and relational cards. */
import type {
  Expression,
  Expression_ScalarFunction,
  Expression_WindowFunction,
  FunctionArgument,
  SortField,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import { sortDirectionLabel } from './semanticWorkbenchRelationMetadata';

const operators: Readonly<Record<string, string>> = {
  equal: '=',
  not_equal: '!=',
  is_null: 'IS NULL',
  is_not_null: 'IS NOT NULL',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
  and: 'AND',
  or: 'OR',
  not: 'NOT',
};
const postfixOperators = new Set(['is_null', 'is_not_null']);

export type ExpressionLabel = (expression: Expression) => string;

export function operatorLabel(name: string): string {
  return operators[name] ?? name;
}

function argumentLabels(
  args: readonly FunctionArgument[],
  render: ExpressionLabel
): readonly string[] {
  return args.flatMap(({ argType }) => {
    if (argType.case === 'value') return [render(argType.value)];
    return argType.case === 'enum' ? [argType.value] : [];
  });
}

export function scalarLabel(
  scalar: Expression_ScalarFunction,
  name: string,
  render: ExpressionLabel,
  nested: boolean
): string {
  const args = argumentLabels(scalar.arguments, render);
  const operator = operatorLabel(name);
  const call = `${operator}(${args.join(', ')})`;
  switch (args.length) {
    case 1:
      return postfixOperators.has(name) ? `${args[0]} ${operator}` : call;
    case 2: {
      if (operator === name) return call;
      const binary = `${args[0]} ${operator} ${args[1]}`;
      return nested ? `(${binary})` : binary;
    }
    default:
      return call;
  }
}

function windowSortLabels(sorts: readonly SortField[], render: ExpressionLabel): readonly string[] {
  return sorts.flatMap(({ expr, sortKind }) => {
    if (expr == null) return [];
    const direction = sortKind.case === 'direction' ? sortDirectionLabel(sortKind.value) : '';
    return [`${render(expr)} ${direction}`.trim()];
  });
}

export function windowLabel(
  window: Expression_WindowFunction,
  name: string,
  render: ExpressionLabel
): string {
  const args = argumentLabels(window.arguments, render);
  const partitions = window.partitions.map(render);
  const sorts = windowSortLabels(window.sorts, render);
  const clauses = [
    partitions.length > 0 ? `PARTITION BY ${partitions.join(', ')}` : '',
    sorts.length > 0 ? `ORDER BY ${sorts.join(', ')}` : '',
  ].filter(Boolean);
  return `${name}(${args.join(', ')}) OVER (${clauses.join(' ')})`;
}
