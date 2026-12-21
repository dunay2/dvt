/** Allocate a definition once and keep each use independently addressable. */
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PlanRelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create } from '@bufbuild/protobuf';
import type { IndexedRelation } from '@dvt/substrait-analysis';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceOutputFields,
  sourceError,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';
import type { Cte } from './cteScope.js';
import { sourceAlias } from './references.js';
import { assertOutputNames, projectSourceTargets } from './selection.js';

function bindCteColumns(state: SqlCompilationState, cte: Cte, scope: SqlScope): SqlScope {
  const { columns } = cte;
  const { fields } = scope.entry;
  if (columns.length > fields.length)
    return sourceError(
      'unsupported_sql',
      'CTE declares more names than result columns.',
      cte.query
    );
  if (columns.every((name, index) => name === fields[index]!.displayName)) return scope;
  const targets = fields.map((field, ordinal) => ({
    name: columns[ordinal] ?? field.displayName!,
    ordinal,
  }));
  assertOutputNames(targets);
  return projectSourceTargets(state, scope, targets);
}

function referenceScope(state: SqlCompilationState, cte: Cte, compile: () => SqlScope): SqlScope {
  let saved = state.definitions.get(cte);
  if (!saved) {
    const definition = compile();
    const ordinal = state.plan.relations.push(
      create(PlanRelSchema, { relType: { case: 'rel', value: definition.entry.relation } })
    );
    saved = { ordinal, input: definition.entry };
    state.definitions.set(cte, saved);
  }
  const { input, ordinal } = saved;
  const binding = { ...nextSourceRelation(state), displayName: cte.name };
  const fields = sourceOutputFields(
    binding.relationId,
    input.fields.map((field) => field.displayName!),
    input.fields.map((field) => field.fieldId)
  );
  const entry: IndexedRelation = appendSourceRelation(state, {
    binding,
    relation: create(RelSchema, {
      relType: {
        case: 'reference',
        value: { common: { relAnchor: binding.relAnchor }, subtreeOrdinal: ordinal },
      },
    }),
    fields,
    inputs: [input.binding.relationId],
  });
  return { entry, bindings: [] };
}

export function readSharedSource(
  state: SqlCompilationState,
  node: PostgresAstNode,
  select: (node: PostgresAstNode, columns: readonly string[]) => SqlScope
): SqlScope | undefined {
  const cte = state.ctes.get(node);
  if (!cte) return;
  const compile = (): SqlScope => bindCteColumns(state, cte, select(cte.query, cte.columns));
  const scope = cte.references === 1 ? compile() : referenceScope(state, cte, compile);
  const qualifier = sourceAlias((node['RangeVar'] as PostgresAstNode)['alias']) ?? cte.name;
  return {
    ...scope,
    bindings: scope.entry.fields.map((field) => ({
      name: field.displayName!,
      qualifier,
      ordinal: field.outputOrdinal,
    })),
  };
}
