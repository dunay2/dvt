/** Register admitted Substrait predicate functions and type their scalar Boolean results. */
import {
  ExpressionSchema,
  type Expression,
  type Expression_Literal,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  SimpleExtensionDeclarationSchema,
  SimpleExtensionURNSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/extensions/extensions_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { findAdmittedDvtSubstraitScalarFunction } from '@dvt/contracts';

import { sourceError } from './context.js';

function registerFamily(plan: Plan, urn: string): number {
  const existing = plan.extensionUrns.find((entry) => entry.urn === urn);
  if (existing != null) return existing.extensionUrnAnchor;
  const anchor = plan.extensionUrns.length + 1;
  plan.extensionUrns.push(create(SimpleExtensionURNSchema, { urn, extensionUrnAnchor: anchor }));
  return anchor;
}

function registerFunction(plan: Plan, name: string): number {
  const family = ['and', 'or'].includes(name) ? 'functions_boolean' : 'functions_comparison';
  const urn = `extension:io.substrait:${family}`;
  if (!findAdmittedDvtSubstraitScalarFunction({ urn, name }))
    return sourceError('unsupported_sql', 'Predicate is outside the admitted Model profile.');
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

export function predicateCall(plan: Plan, name: string, args: readonly Expression[]): Expression {
  const nullability = ['is_null', 'is_not_null'].includes(name)
    ? Type_Nullability.REQUIRED
    : Type_Nullability.NULLABLE;
  return create(ExpressionSchema, {
    rexType: {
      case: 'scalarFunction',
      value: {
        functionReference: registerFunction(plan, name),
        arguments: args.map((value) => ({ argType: { case: 'value' as const, value } })),
        outputType: { kind: { case: 'bool', value: { nullability } } },
      },
    },
  });
}

export function predicateLiteral(literalType: Expression_Literal['literalType']): Expression {
  return create(ExpressionSchema, { rexType: { case: 'literal', value: { literalType } } });
}
