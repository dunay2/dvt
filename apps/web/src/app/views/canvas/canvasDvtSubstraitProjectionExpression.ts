/** Describe only the Substrait expressions this field editor can round-trip. */
import type {
  Expression,
  Expression_ScalarFunction,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import { findAdmittedDvtSubstraitScalarFunction } from '@dvt/contracts';
import {
  inspectPostgresFieldType,
  resolveDvtSubstraitColumnFunctions,
  resolveFunctionReference,
} from '@dvt/postgres-projection';
import {
  deriveExpressionSchema,
  evaluateSubstraitExpression,
  type SchemaField,
} from '@dvt/substrait-analysis';

import {
  inspectDvtSubstraitCalculatedExpression,
  type DvtSubstraitCalculatedExpression,
} from './canvasDvtSubstraitCalculatedExpression';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';
import type { DvtSubstraitScalarExpression } from './canvasDvtSubstraitProjectionModel';

type FieldLineage = Readonly<{ sourceOrdinal: number; operations: readonly string[] }>;
export type EditableProjectionExpression =
  | FieldLineage
  | Readonly<{ scalarExpression: DvtSubstraitScalarExpression; operations: readonly string[] }>
  | Readonly<{ calculation: DvtSubstraitCalculatedExpression }>;

type Operand = Readonly<{
  expression: DvtSubstraitScalarExpression;
  dataType: string;
  sourceOrdinal?: number;
  operations: readonly string[];
}>;
type ExpressionScope = Readonly<{
  plan: Plan;
  names: readonly string[];
  inputs: readonly SchemaField[];
  anchors: Set<number>;
}>;

function yearOperand(
  fn: Expression_ScalarFunction,
  operands: readonly (Operand | null)[]
): Operand | null {
  const [component, input, timezone] = fn.arguments;
  if (fn.arguments.length !== 3 || input?.argType.case !== 'value') return null;
  if (component?.argType.case !== 'enum' || component.argType.value !== 'YEAR') return null;
  const zone =
    timezone?.argType.case === 'value'
      ? dvtSubstraitExpression.literalValue(timezone.argType.value)
      : null;
  return zone?.dataType === 'string' && zone.value === 'UTC' ? (operands[0] ?? null) : null;
}

function readArguments(
  name: string,
  fn: Expression_ScalarFunction,
  operands: readonly (Operand | null)[]
): readonly Operand[] | null {
  if (name === 'extract') {
    const operand = yearOperand(fn, operands);
    return operand == null ? null : [operand];
  }
  const values = operands.filter((operand) => operand != null);
  return values.length === fn.arguments.length ? values : null;
}

function matchesOptions(
  actual: Expression_ScalarFunction['options'],
  expected: readonly Readonly<{ name: string; preference: readonly string[] }>[]
): boolean {
  return (
    actual.length === expected.length &&
    actual.every((option, index) => {
      const { name, preference } = expected[index]!;
      return (
        option.name === name &&
        option.preference.length === preference.length &&
        option.preference.every((value, i) => value === preference[i])
      );
    })
  );
}

function isAdmittedInvocation(
  fn: Expression_ScalarFunction,
  identity: Readonly<{ urn: string; name: string }>,
  args: readonly Operand[]
): boolean {
  const entry = findAdmittedDvtSubstraitScalarFunction(identity);
  if (entry == null || fn.outputType == null) return false;
  const capability = resolveDvtSubstraitColumnFunctions({
    dataTypes: args.map((arg) => arg.dataType),
    provider: 'postgres',
  }).find(
    (candidate) => candidate.capabilityId === entry.entryId && candidate.signature === identity.name
  );
  return (
    capability != null &&
    equals(TypeSchema, fn.outputType, capability.outputType) &&
    matchesOptions(fn.options, capability.invocation?.options ?? entry.invocation?.options ?? [])
  );
}

function editableFunction(
  name: string,
  args: readonly DvtSubstraitScalarExpression[]
): DvtSubstraitScalarExpression | null {
  const [first, second, ...rest] = args;
  if (first == null) return null;
  if (second != null) return editableMultiOperandFunction(name, [first, second, ...rest]);
  if (isTextChainFunction(name))
    return { kind: 'scalar-function', functionName: name, arguments: [first] };
  return name === 'extract'
    ? {
        kind: 'scalar-function',
        functionName: name,
        arguments: [first],
        component: 'YEAR',
        timezone: 'UTC',
      }
    : null;
}

function isTextChainFunction(name: string): name is 'trim' | 'upper' | 'lower' {
  return name === 'trim' || name === 'upper' || name === 'lower';
}

function editableMultiOperandFunction(
  name: string,
  args: readonly [
    DvtSubstraitScalarExpression,
    DvtSubstraitScalarExpression,
    ...DvtSubstraitScalarExpression[],
  ]
): DvtSubstraitScalarExpression | null {
  if (name === 'coalesce') return { kind: 'scalar-function', functionName: name, arguments: args };
  return name === 'concat'
    ? {
        kind: 'scalar-function',
        functionName: name,
        arguments: [args[0], args[1]],
        nullHandling: 'ACCEPT_NULLS',
      }
    : null;
}

function readScalar(
  scope: ExpressionScope,
  fn: Expression_ScalarFunction,
  operands: readonly (Operand | null)[]
): Operand | null {
  const reference = resolveFunctionReference(scope.plan, fn.functionReference);
  if (!reference.ok || fn.outputType == null) return null;
  const name = reference.value.name.split(':')[0]!;
  const args = readArguments(name, fn, operands);
  if (args == null || !isAdmittedInvocation(fn, reference.value, args)) return null;
  const expression = editableFunction(
    name,
    args.map((arg) => arg.expression)
  );
  const dataType = inspectPostgresFieldType(fn.outputType);
  if (expression == null || dataType == null) return null;
  scope.anchors.add(fn.functionReference);
  return {
    expression,
    dataType,
    operations: [...args.flatMap((arg) => arg.operations), name],
    sourceOrdinal: isTextChainFunction(name) ? args[0]?.sourceOrdinal : undefined,
  };
}

function readLeaf(scope: ExpressionScope, expression: Expression): Operand | null {
  const sourceOrdinal = dvtSubstraitExpression.fieldOrdinal(expression);
  if (sourceOrdinal != null) {
    const name = scope.names[sourceOrdinal];
    const field = scope.inputs[sourceOrdinal];
    const dataType = field == null ? null : inspectPostgresFieldType(field.type);
    return name == null || dataType == null
      ? null
      : {
          expression: { kind: 'field-reference', sourceFieldName: name },
          dataType,
          sourceOrdinal,
          operations: [],
        };
  }
  const literal = dvtSubstraitExpression.literalValue(expression);
  if (literal?.dataType !== 'precisionTimestampTz') return null;
  const dataType = inspectPostgresFieldType(deriveExpressionSchema(expression, scope.inputs).type);
  return dataType == null
    ? null
    : {
        expression: { kind: 'timestamp-literal', value: literal.value },
        dataType,
        operations: [],
      };
}

export function inspectProjectionExpression(
  scope: ExpressionScope,
  expression: Expression
): EditableProjectionExpression | null {
  const calculated = inspectDvtSubstraitCalculatedExpression(scope.plan, expression);
  if (calculated != null) {
    calculated.functionAnchors.forEach((anchor) => scope.anchors.add(anchor));
    return { calculation: calculated.calculation };
  }
  const operand = evaluateSubstraitExpression<Operand | null>(expression, (node, args) =>
    node.rexType.case === 'scalarFunction'
      ? readScalar(scope, node.rexType.value, args)
      : readLeaf(scope, node)
  );
  if (operand == null) return null;
  const { sourceOrdinal, operations } = operand;
  return sourceOrdinal == null
    ? { scalarExpression: operand.expression, operations }
    : { sourceOrdinal, operations };
}
