/** Describe admitted scalar invocations in their editable formula syntax. */
import type {
  Expression,
  Expression_ScalarFunction,
  FunctionArgument,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { resolveFunctionReference } from '@dvt/postgres-projection';
import { dvtSubstraitExpression } from './canvasDvtSubstraitExpression';

type Render = (expression: Expression) => string | null;
const arithmetic = new Map([
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
  ['divide', '/'],
]);

function argumentValue(argument: FunctionArgument | undefined): Expression | undefined {
  return argument?.argType.case === 'value' ? argument.argType.value : undefined;
}

function describeUtcYear(args: readonly FunctionArgument[], render: Render): string | null {
  if (!acceptsUtcYear(args)) return null;
  const operand = argumentValue(args[1]);
  const argument = operand == null ? null : render(operand);
  return argument == null ? null : `EXTRACT(YEAR FROM ${argument} AT TIME ZONE 'UTC')`;
}

function acceptsUtcYear(args: readonly FunctionArgument[]): boolean {
  if (args.length !== 3) return false;
  const component = args[0]!.argType;
  if (component.case !== 'enum' || component.value !== 'YEAR') return false;
  const zone = dvtSubstraitExpression.literalValue(argumentValue(args[2]));
  return zone?.dataType === 'string' && zone.value === 'UTC';
}

export function describeScalar(
  plan: Plan,
  scalar: Expression_ScalarFunction,
  render: Render
): string | null {
  const reference = resolveFunctionReference(plan, scalar.functionReference);
  if (!reference.ok) return null;
  const { urn, name: signature } = reference.value;
  if (urn === 'extension:io.substrait:functions_datetime' && signature === 'extract:req_ptstz_str')
    return describeUtcYear(scalar.arguments, render);
  const args = scalar.arguments.map((argument) => {
    const input = argumentValue(argument);
    return input == null ? null : render(input);
  });
  if (args.some((argument) => argument == null)) return null;
  const name = signature.split(':')[0]!;
  const operator = arithmetic.get(name);
  return operator != null && args.length === 2
    ? `(${args[0]} ${operator} ${args[1]})`
    : `${name.toUpperCase()}(${args.join(', ')})`;
}
