/** Evaluate canonical expression children before their parent without recursive stack growth. */
import type {
  Expression,
  Expression_WindowFunction,
  FunctionArgument,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import { invalidSchema } from './schemaTypes.js';

export function argumentExpressions(args: readonly FunctionArgument[]): Expression[] {
  return args.flatMap((argument) =>
    argument.argType.case === 'value' ? [argument.argType.value] : []
  );
}

/** An aggregate evaluates its own inputs before any window at this query level. */
export type AggregateOperandScope = Readonly<{ rejectWindow: (reason: string) => never }>;

function windowOperands(
  fn: Expression_WindowFunction,
  aggregate?: AggregateOperandScope
): readonly Expression[] {
  aggregate?.rejectWindow(
    'Window functions cannot occur inside a same-level aggregate expression.'
  );
  return [
    ...argumentExpressions(fn.arguments),
    ...fn.partitions,
    ...fn.sorts.map((sort) => sort.expr ?? invalidSchema('Window sort expression is missing.')),
  ];
}

function childrenOf(
  { rexType }: Expression,
  aggregate?: AggregateOperandScope
): readonly Expression[] {
  switch (rexType.case) {
    case 'cast':
      return [rexType.value.input ?? invalidSchema('Cast operand is missing.')];
    case 'scalarFunction':
      return argumentExpressions(rexType.value.arguments);
    case 'ifThen':
      return [
        ...rexType.value.ifs.flatMap((clause) => [
          clause.if ?? invalidSchema('Conditional predicate is missing.'),
          clause.then ?? invalidSchema('Conditional branch is missing.'),
        ]),
        rexType.value.else ?? invalidSchema('Conditional fallback is missing.'),
      ];
    case 'windowFunction':
      return windowOperands(rexType.value, aggregate);
    case 'nested':
      if (rexType.value.nestedType.case === 'struct') return rexType.value.nestedType.value.fields;
      return invalidSchema('Nested constructor is outside the schema profile.');
    default:
      return [];
  }
}

export function evaluateSubstraitExpression<T>(
  root: Expression,
  evaluate: (node: Expression, childValues: readonly T[]) => T,
  aggregate?: AggregateOperandScope
): T {
  const results = new Map<Expression, T>();
  const pending: Array<{ node: Expression; children?: readonly Expression[] }> = [{ node: root }];
  while (pending.length > 0) {
    const { node, children } = pending.pop()!;
    if (results.has(node)) continue;
    if (children != null) {
      results.set(
        node,
        evaluate(
          node,
          children.map((child) => results.get(child)!)
        )
      );
      continue;
    }
    const operands = childrenOf(node, aggregate);
    pending.push({ node, children: operands });
    for (const child of [...operands].reverse()) pending.push({ node: child });
  }
  return results.get(root)!;
}
