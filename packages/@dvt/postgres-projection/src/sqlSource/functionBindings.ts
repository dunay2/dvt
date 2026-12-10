import {
  SimpleExtensionDeclarationSchema,
  SimpleExtensionURNSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/extensions/extensions_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { create } from '@bufbuild/protobuf';

import type { FunctionIdentity } from '../substrait-profile/functionReference.js';

function registerFamily(plan: Plan, urn: string): number {
  const existing = plan.extensionUrns.find((entry) => entry.urn === urn);
  if (existing != null) return existing.extensionUrnAnchor;
  const anchor = plan.extensionUrns.length + 1;
  plan.extensionUrns.push(create(SimpleExtensionURNSchema, { urn, extensionUrnAnchor: anchor }));
  return anchor;
}

export function ensureSourceFunction(plan: Plan, { urn, name }: FunctionIdentity): number {
  const extensionUrnReference = registerFamily(plan, urn);
  for (const { mappingType } of plan.extensions) {
    if (mappingType.case !== 'extensionFunction') continue;
    const fn = mappingType.value;
    if (fn.name === name && fn.extensionUrnReference === extensionUrnReference)
      return fn.functionAnchor;
  }
  const functionAnchor = plan.extensions.length + 1;
  plan.extensions.push(
    create(SimpleExtensionDeclarationSchema, {
      mappingType: {
        case: 'extensionFunction',
        value: { name, functionAnchor, extensionUrnReference },
      },
    })
  );
  return functionAnchor;
}
