/** Build a canonical JOIN from bound occurrences. Resolve ON before null extension. */
import {
  JoinRel_JoinType,
  RelSchema,
  type Rel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import type { PostgresAstNode } from '../postgresAst.js';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceOutputFields,
  type SqlCompilationState,
  type SqlNameBinding,
  type SqlScope,
} from './context.js';
import { sourcePredicate } from './predicates.js';
import { mergeSourceScopes } from './references.js';

export type SourceJoin = Readonly<{ type: JoinRel_JoinType; predicate: PostgresAstNode }>;

function buildSourceJoin(
  state: SqlCompilationState,
  input: Readonly<{
    left: SqlScope;
    right: SqlScope;
    bindings: readonly SqlNameBinding[];
    relAnchor: number;
  }>,
  join?: SourceJoin
): Rel {
  const { left, right, bindings, relAnchor } = input;
  const operands = {
    common: { relAnchor },
    left: left.entry.relation,
    right: right.entry.relation,
  };
  if (join == null) return create(RelSchema, { relType: { case: 'cross', value: operands } });

  // ON sees both input schemas before the outer join applies its NULL extension.
  const schema = [
    ...state.schemas.get(left.entry.binding.relationId)!,
    ...state.schemas.get(right.entry.binding.relationId)!,
  ];
  const expression = sourcePredicate(state, { bindings, schema }, join.predicate);
  return create(RelSchema, {
    relType: { case: 'join', value: { ...operands, type: join.type, expression } },
  });
}

export function combineSqlSources(
  state: SqlCompilationState,
  left: SqlScope,
  right: SqlScope,
  join?: SourceJoin
): SqlScope {
  const bindings = mergeSourceScopes(left, right);
  const identity = nextSourceRelation(state);
  const leftOnly = join?.type === JoinRel_JoinType.LEFT_ANTI;
  const fields = leftOnly ? left.entry.fields : [...left.entry.fields, ...right.entry.fields];
  const relation = buildSourceJoin(
    state,
    { left, right, bindings, relAnchor: identity.relAnchor },
    join
  );
  const entry = appendSourceRelation(state, {
    relation,
    binding: identity,
    inputs: [left.entry.binding.relationId, right.entry.binding.relationId],
    fields: sourceOutputFields(
      identity.relationId,
      fields.map((field) => field.displayName!),
      fields.map((field) => field.fieldId)
    ),
  });
  return { entry, bindings: leftOnly ? left.bindings : bindings };
}
