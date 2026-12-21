/** Bind scalar expressions supported as Model SQL targets. */
import type { Expression } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';

import type { PostgresAstNode } from '../postgresAst.js';

import { bindCoalesce } from './coalesceTarget.js';
import { sqlObject } from './context.js';
import { operand, type PredicateContext } from './predicateOperands.js';
import { bindPrefixTarget } from './prefixTarget.js';
import { bindArithmetic } from './sourceArithmetic.js';

type CalculatedTarget = Readonly<{ name: string; expression: Expression }>;

export function bindCalculatedTarget(
  context: PredicateContext,
  node: PostgresAstNode
): CalculatedTarget | null {
  if (node['CoalesceExpr'] != null)
    return { name: 'coalesce', expression: bindCoalesce(context, sqlObject(node['CoalesceExpr'])) };
  if (node['FuncCall'] != null) return bindPrefixTarget(context, sqlObject(node['FuncCall']));
  if (node['A_Const'] != null) return { name: '?column?', expression: operand(context, node) };
  if (node['A_Expr'] != null)
    return { name: '?column?', expression: bindArithmetic(context, node) };
  return null;
}
