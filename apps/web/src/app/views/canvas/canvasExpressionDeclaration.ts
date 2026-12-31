/** Reuse declared function identities and allocate fresh references in an edited plan. */
import { create } from '@bufbuild/protobuf';
import { resolveFunctionReference } from '@dvt/postgres-projection';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import {
  SimpleExtensionDeclarationSchema,
  SimpleExtensionURNSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/extensions/extensions_pb.js';
type ScalarFunctionIdentity = Readonly<{ urn: string; name: string }>;

function nextUrnAnchor(plan: Plan): number {
  return Math.max(0, ...plan.extensionUrns.map((entry) => entry.extensionUrnAnchor)) + 1;
}

function nextFunctionAnchor(plan: Plan): number {
  return (
    Math.max(
      0,
      ...plan.extensions.flatMap((entry) =>
        entry.mappingType.case === 'extensionFunction'
          ? [entry.mappingType.value.functionAnchor]
          : []
      )
    ) + 1
  );
}
function findDeclaration(plan: Plan, identity: ScalarFunctionIdentity) {
  for (const { mappingType } of plan.extensions) {
    if (mappingType.case !== 'extensionFunction') continue;
    const resolved = resolveFunctionReference(plan, mappingType.value.functionAnchor);
    if (!resolved.ok)
      throw new Error(`Cannot author an ambiguous or dangling function: ${resolved.reason}`);
    if (resolved.value.urn === identity.urn && resolved.value.name === identity.name)
      return mappingType.value;
  }
}
function isTrimmed(value: string) {
  return value !== '' && value === value.trim();
}
export function ensureScalarFunction(
  plan: Plan,
  identity: ScalarFunctionIdentity
): Readonly<{ functionAnchor: number; urnAnchor: number }> {
  if (!isTrimmed(identity.urn) || !isTrimmed(identity.name)) {
    throw new Error('Substrait scalar function identity must be non-empty and trimmed.');
  }
  const existing = findDeclaration(plan, identity);
  if (existing)
    return { functionAnchor: existing.functionAnchor, urnAnchor: existing.extensionUrnReference };

  let urn = plan.extensionUrns.find((entry) => entry.urn === identity.urn);
  if (urn == null) {
    urn = create(SimpleExtensionURNSchema, {
      extensionUrnAnchor: nextUrnAnchor(plan),
      urn: identity.urn,
    });
    plan.extensionUrns.push(urn);
  }
  const functionAnchor = nextFunctionAnchor(plan);
  plan.extensions.push(
    create(SimpleExtensionDeclarationSchema, {
      mappingType: {
        case: 'extensionFunction',
        value: {
          extensionUrnReference: urn.extensionUrnAnchor,
          functionAnchor,
          name: identity.name,
        },
      },
    })
  );
  return { functionAnchor, urnAnchor: urn.extensionUrnAnchor };
}
