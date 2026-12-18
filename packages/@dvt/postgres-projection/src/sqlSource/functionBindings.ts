import {
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  SimpleExtensionDeclarationSchema,
  SimpleExtensionURNSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/extensions/extensions_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { findAdmittedDvtSubstraitScalarFunction } from '@dvt/contracts';

import type { PostgresAstNode } from '../postgresAst.js';
import type { FunctionIdentity } from '../substrait-profile/functionReference.js';

import { sourceError, sqlList } from './context.js';
import { sqlIdentifier } from './references.js';

const ordinaryCallFields = new Set(['funcname', 'args', 'funcformat', 'location']);

export function builtinSqlCallName(call: PostgresAstNode): string | undefined {
  const names = sqlList(call['funcname']).map(sqlIdentifier);
  if (names.length === 2 && names[0] === 'pg_catalog') return names[1];
  return names.length === 1 ? names[0] : undefined;
}

export function assertOrdinarySqlCall(call: PostgresAstNode): void {
  if (Object.keys(call).some((key) => !ordinaryCallFields.has(key)))
    sourceError('unsupported_sql', 'Function modifiers are outside this source profile.', call);
}

export function sourceScalar(
  plan: Plan,
  identity: FunctionIdentity,
  args: readonly Expression[],
  outputType: Type
): Expression {
  const capability = findAdmittedDvtSubstraitScalarFunction(identity);
  const invocation =
    capability?.overloads?.find(({ signature }) => signature === identity.name) ??
    capability?.invocation;
  if (invocation == null) return sourceError('unsupported_sql', 'Scalar function is not admitted.');
  return create(ExpressionSchema, {
    rexType: {
      case: 'scalarFunction',
      value: {
        functionReference: ensureSourceFunction(plan, identity),
        arguments: args.map((value) => ({ argType: { case: 'value' as const, value } })),
        outputType,
        options: invocation.options.map(({ name, preference }) => ({
          name,
          preference: [...preference],
        })),
      },
    },
  });
}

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
