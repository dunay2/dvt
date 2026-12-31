/** Match catalogue identities and validate a target binding before lowering. */
import type { Expression_ScalarFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import {
  findAdmittedDvtSubstraitScalarFunction,
  type DvtSubstraitStandardCapabilityV1,
} from '@dvt/contracts';

import type { PostgresAstNode } from '../postgresAst.js';
import {
  resolveFunctionReference,
  type FunctionIdentity,
} from '../substrait-profile/functionReference.js';
import { isRoundedShare } from '../substrait-profile/roundedRatio.js';

import { lowerRoundedShare } from './roundedRatio.js';
import { valuesOnly } from './scalarArguments.js';
import { scalarBindings, scalarResultType } from './scalarBindings.js';
import { unsupported, type ExpressionScope } from './scope.js';

type ScalarBinding = (typeof scalarBindings)[string];

function findScalarBinding(name: string): ScalarBinding | undefined {
  const base = name.split(':')[0]!;
  if (Object.hasOwn(scalarBindings, name)) return scalarBindings[name];
  return Object.hasOwn(scalarBindings, base) ? scalarBindings[base] : undefined;
}

function matchesScalarArguments(
  binding: ScalarBinding,
  fn: Expression_ScalarFunction,
  count: number,
  types: readonly Type[]
): boolean {
  if (count < binding.minimum || count > (binding.maximum ?? Infinity)) return false;
  return binding.accepts(types) && (binding.arguments ?? valuesOnly)(fn);
}

function matchesScalarOptions(
  actual: Expression_ScalarFunction['options'],
  expected: readonly Readonly<{ name: string; preference: readonly string[] }>[]
): boolean {
  if (actual.length !== expected.length) return false;
  return actual.every(({ name, preference }, i) => {
    const option = expected[i]!;
    return name === option.name && preference.join() === option.preference.join();
  });
}

function selectScalarInvocation(
  capability: DvtSubstraitStandardCapabilityV1,
  name: string
): DvtSubstraitStandardCapabilityV1['invocation'] {
  const invocation =
    capability.overloads?.find((item) => item.signature === name) ?? capability.invocation;
  if (capability.overloads != null && invocation == null)
    return unsupported('Arithmetic overload is not admitted.');
  return invocation;
}

function admittedScalarInvocation(identity: FunctionIdentity): Readonly<{
  binding: ScalarBinding;
  signature: string;
  options: readonly Readonly<{ name: string; preference: readonly string[] }>[];
}> {
  const binding = findScalarBinding(identity.name);
  const capability = findAdmittedDvtSubstraitScalarFunction(identity);
  if (binding == null || capability?.kind !== 'standard')
    return unsupported('Scalar function has no admitted PostgreSQL binding.');
  if (identity.urn !== `extension:io.substrait:${binding.family}`)
    return unsupported('Scalar function has no admitted PostgreSQL binding.');
  const invocation = selectScalarInvocation(capability, identity.name);
  return {
    binding,
    signature: invocation?.signature ?? binding.signature,
    options: invocation?.options ?? [],
  };
}

export function scalarSql(
  { plan, purpose }: Pick<ExpressionScope, 'plan' | 'purpose'>,
  fn: Expression_ScalarFunction,
  args: readonly PostgresAstNode[],
  types: readonly Type[]
): PostgresAstNode {
  const reference = resolveFunctionReference(plan, fn.functionReference);
  if (!reference.ok) return unsupported(reference.reason);
  if (isRoundedShare(reference.value)) return lowerRoundedShare({ plan, purpose }, fn, args, types);
  const { binding, signature, options } = admittedScalarInvocation(reference.value);
  const checks = [
    reference.value.name === signature,
    matchesScalarArguments(binding, fn, args.length, types),
    matchesScalarOptions(fn.options, options),
  ];
  if (!checks.every(Boolean))
    return unsupported('Scalar invocation differs from the admitted signature.');
  if (fn.outputType == null || !equals(TypeSchema, fn.outputType, scalarResultType(binding, types)))
    return unsupported('Scalar invocation differs from the admitted signature.');
  return binding.sql(args, purpose, types);
}
