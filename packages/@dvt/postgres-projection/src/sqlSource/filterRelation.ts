import {
  RelSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';

import {
  appendSourceRelation,
  nextSourceRelation,
  sourceOutputFields,
  type SqlCompilationState,
  type SqlScope,
} from './context.js';

export function filterSourceRows(
  state: SqlCompilationState,
  scope: SqlScope,
  condition: Expression
): SqlScope {
  const binding = nextSourceRelation(state);
  return {
    bindings: scope.bindings,
    entry: appendSourceRelation(state, {
      relation: create(RelSchema, {
        relType: {
          case: 'filter',
          value: {
            common: { relAnchor: binding.relAnchor },
            input: scope.entry.relation,
            condition,
          },
        },
      }),
      binding,
      inputs: [scope.entry.binding.relationId],
      fields: sourceOutputFields(
        binding.relationId,
        scope.entry.fields.map((field) => field.displayName!),
        scope.entry.fields.map((field) => field.fieldId)
      ),
    }),
  };
}
