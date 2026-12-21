/** Iterative expression schema derivation over the original protobuf messages. */
import type {
  Expression,
  Expression_FieldReference,
  Expression_ReferenceSegment,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  TypeSchema,
  Type_Nullability,
  type Type,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';

import { evaluateSubstraitExpression, type AggregateOperandScope } from './expressionTraversal.js';
import { deriveConditionalType } from './schemaConditional.js';
import { deriveLiteralType } from './schemaLiteral.js';
import {
  invalidSchema,
  isSchemaTypeNullable,
  requireSchemaType,
  schemaFieldAt,
  withSchemaNullability,
  type SchemaField,
} from './schemaTypes.js';
export { argumentExpressions } from './expressionTraversal.js';

function readField(
  reference: Expression_FieldReference,
  input: readonly SchemaField[]
): SchemaField {
  if (
    reference.rootType.case !== 'rootReference' ||
    reference.referenceType.case !== 'directReference'
  )
    return invalidSchema('Only fields in the current input scope are supported.');
  return readFieldPath(reference.referenceType.value, input);
}

function readFieldPath(
  start: Expression_ReferenceSegment,
  input: readonly SchemaField[]
): SchemaField {
  let segment = start;
  let siblings = input;
  let nullableParent = false;
  while (segment.referenceType.case === 'structField') {
    const { field: ordinal, child } = segment.referenceType.value;
    const field = schemaFieldAt(siblings, ordinal);
    if (child == null) return nullableParent ? withSchemaNullability(field, true) : field;
    if (field.children == null)
      return invalidSchema('A field reference descends into a non-struct value.');
    nullableParent ||= isSchemaTypeNullable(field.type);
    siblings = field.children;
    segment = child;
  }
  return invalidSchema('Expected struct field reference.');
}

function deriveValue(
  expression: Expression,
  input: readonly SchemaField[],
  children: readonly SchemaField[]
): SchemaField {
  const rex = expression.rexType;
  const sourceFieldIds = [...new Set(children.flatMap((field) => field.sourceFieldIds))];
  switch (rex.case) {
    case 'selection':
      return readField(rex.value, input);
    case 'literal':
      return { type: deriveLiteralType(rex.value), sourceFieldIds: [] };
    case 'cast':
      return castSchema(rex.value.type, children[0]!, sourceFieldIds);
    case 'scalarFunction':
    case 'windowFunction':
      return { type: requireSchemaType(rex.value.outputType), sourceFieldIds };
    case 'ifThen':
      return { type: deriveConditionalType(children.map(({ type }) => type)), sourceFieldIds };
    case 'nested':
      return {
        type: structType(children, rex.value.nullable),
        sourceFieldIds,
        children,
      };
    default:
      return invalidSchema('Expression is outside the supported schema profile.');
  }
}

function castSchema(
  target: Type | undefined,
  operand: SchemaField,
  sourceFieldIds: readonly string[]
): SchemaField {
  const type = requireSchemaType(target);
  return withSchemaNullability(
    { type, sourceFieldIds },
    isSchemaTypeNullable(type) || isSchemaTypeNullable(operand.type)
  );
}

function structType(children: readonly SchemaField[], nullable: boolean): Type {
  return create(TypeSchema, {
    kind: {
      case: 'struct',
      value: {
        types: children.map((field) => field.type),
        nullability: nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED,
      },
    },
  });
}

export function deriveExpressionSchema(
  expression: Expression,
  input: readonly SchemaField[],
  aggregate?: AggregateOperandScope
): SchemaField {
  return evaluateSubstraitExpression<SchemaField>(
    expression,
    (node, children) => deriveValue(node, input, children),
    aggregate
  );
}
