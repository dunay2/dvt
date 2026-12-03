/** Match a catalog invocation to its admitted PostgreSQL scalar binding. */
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type {
  DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1,
  DvtSubstraitFunctionInvocationV1,
} from '@dvt/contracts';

import { scalarBindings } from '../relationalSql/scalarBindings.js';
export type ScalarEntry = Extract<
  (typeof DVT_SUBSTRAIT_CAPABILITY_CATALOG_V1.entries)[number],
  { kind: 'standard' }
>;
type Binding = (typeof scalarBindings)[string];

function bindingByName(name: string | undefined): Binding | undefined {
  return name != null && Object.hasOwn(scalarBindings, name) ? scalarBindings[name] : undefined;
}

function admitsBinding(binding: Binding, urn: string, operands: readonly Type[]): boolean {
  return (
    binding.arguments == null &&
    urn === `extension:io.substrait:${binding.family}` &&
    binding.accepts(operands)
  );
}

function resolveInvocation(
  entry: ScalarEntry,
  operands: readonly Type[]
): DvtSubstraitFunctionInvocationV1 | undefined {
  return (
    entry.overloads?.find((item) => operands.every((type) => type.kind.case === item.outputType)) ??
    entry.invocation
  );
}

export function bindingRange(
  binding: Binding
): Readonly<{ minimumArgumentCount: number; maximumArgumentCount?: number }> {
  return binding.maximum == null
    ? { minimumArgumentCount: binding.minimum }
    : { minimumArgumentCount: binding.minimum, maximumArgumentCount: binding.maximum };
}

export function resolveColumnBinding(
  entry: ScalarEntry,
  operands: readonly Type[]
): Readonly<{
  name: string;
  binding: Binding;
  invocation: DvtSubstraitFunctionInvocationV1 | undefined;
}> | null {
  const identity = entry.identity;
  if (identity.sourceKind !== 'simple-extension') return null;
  const invocation = resolveInvocation(entry, operands);
  if (entry.overloads != null && invocation == null) return null;
  const binding = bindingByName(invocation?.signature) ?? bindingByName(identity.name);
  if (binding == null || !admitsBinding(binding, identity.urn, operands)) return null;
  return { name: identity.name, binding, invocation };
}
