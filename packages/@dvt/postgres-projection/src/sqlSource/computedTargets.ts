import {
  RelSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import { bindCalculatedTarget } from './calculatedTargets.js';
import {
  appendSourceRelation,
  nextSourceRelation,
  sourceNameScope,
  sourceOutputFields,
  sqlList,
  sqlObject,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import { bindExactCase, readExactCase } from './exactCase.js';
import { bindNamedWindows } from './windowBindings.js';
import { bindWindowTarget } from './windowTargets.js';

type ComputedTarget = Readonly<{ name: string; expression: Expression }>;
type ComputedSelection = ComputedTarget & Readonly<{ ordinal: number }>;

export function projectComputedTargets(
  state: SqlCompilationState,
  scope: SqlScope,
  computed: readonly ComputedTarget[]
): SqlScope {
  if (computed.length === 0) return scope;
  const binding = nextSourceRelation(state);
  const input = scope.entry;
  return {
    bindings: scope.bindings,
    entry: appendSourceRelation(state, {
      binding,
      relation: create(RelSchema, {
        relType: {
          case: 'project',
          value: {
            common: { relAnchor: binding.relAnchor },
            input: input.relation,
            expressions: computed.map(({ expression }) => expression),
          },
        },
      }),
      inputs: [input.binding.relationId],
      fields: sourceOutputFields(
        binding.relationId,
        [...input.fields.map((field) => field.displayName!), ...computed.map(({ name }) => name)],
        input.fields.map((field) => field.fieldId)
      ),
    }),
  };
}

export function computeSourceTargets(
  state: SqlCompilationState,
  scope: SqlScope,
  select: PostgresAstNode
): Readonly<{ scope: SqlScope; computed: ReadonlyMap<number, ComputedSelection> }> {
  const names = sourceNameScope(state, scope);
  const windowScope = { state, names };
  const windows = bindNamedWindows(windowScope, select['windowClause']);
  const computed = new Map<number, ComputedSelection>();
  for (const [index, target] of sqlList(select['targetList']).entries()) {
    const item = sqlObject(sqlObject(target)['ResTarget']);
    const node = sqlObject(item['val']);
    const expression =
      bindWindowTarget(windowScope, node, windows) ??
      (node['CaseExpr'] == null
        ? bindCalculatedTarget({ state, scope: names }, node)
        : {
            name: 'case',
            expression: bindExactCase(
              { state, scope: names },
              readExactCase(sqlObject(node['CaseExpr']))
            ),
          });
    if (expression == null) continue;
    computed.set(index, { ...expression, ordinal: scope.entry.fields.length + computed.size });
  }
  return { scope: projectComputedTargets(state, scope, [...computed.values()]), computed };
}
