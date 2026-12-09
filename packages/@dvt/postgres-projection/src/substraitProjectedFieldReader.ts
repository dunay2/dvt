/** Resolve projected output fields against the exact identities and ordinals of their source. */
import type { ProjectRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Plan } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import type { DvtSubstraitFieldBindingV1 } from '@dvt/contracts';

import { hasExactAdmittedExtensions } from './substraitExtensionReader.js';
import {
  readProjectExpression,
  type ProjectExpression,
} from './substraitProjectExpressionReader.js';
import type {
  DvtCalculatedExpression,
  DvtConnectedFieldProjection,
} from './substraitProjectionReadModel.js';

type Output = DvtConnectedFieldProjection['outputs'][number];
type SourceField = Readonly<{ binding: DvtSubstraitFieldBindingV1; dataType: string }>;
const calculatedTypes = {
  'string-literal': 'string',
  'timestamp-literal': 'timestamp with time zone',
  'row-number': 'bigint',
} satisfies Record<DvtCalculatedExpression['kind'], string>;

function projectedField(
  target: DvtSubstraitFieldBindingV1,
  sourceFields: readonly SourceField[],
  expression: ProjectExpression
): Output | null {
  const identity = {
    fieldId: target.fieldId,
    name: target.displayName!,
    outputOrdinal: target.outputOrdinal,
    ...(target.description == null ? {} : { description: target.description }),
  };
  if ('calculation' in expression) {
    const { calculation } = expression;
    if (target.sourceFieldId !== undefined) return null;
    if (calculation.kind === 'row-number' && calculation.orderSourceOrdinal >= sourceFields.length)
      return null;
    return { ...identity, calculation, dataType: calculatedTypes[calculation.kind] };
  }
  const field = sourceProjection(target, sourceFields, expression);
  return field ? { ...identity, ...field } : null;
}

function sourceProjection(
  target: DvtSubstraitFieldBindingV1,
  sourceFields: readonly SourceField[],
  expression: Exclude<ProjectExpression, { calculation: DvtCalculatedExpression }>
): Pick<Output, 'sourceFieldId' | 'sourceFieldName' | 'dataType' | 'operations'> | null {
  const source = sourceFields[expression.sourceOrdinal];
  if (!source || source.binding.displayName == null) return null;
  if (target.sourceFieldId !== undefined && target.sourceFieldId !== source.binding.fieldId)
    return null;
  const { operations } = expression;
  return {
    sourceFieldId: source.binding.fieldId,
    sourceFieldName: source.binding.displayName,
    dataType: source.dataType,
    ...(operations.length ? { operations } : {}),
  };
}

export function inspectProjectedFields({
  plan,
  project,
  sourceFields,
  targets,
  mapping,
}: {
  plan: Plan;
  project: ProjectRel;
  sourceFields: readonly SourceField[];
  targets: readonly DvtSubstraitFieldBindingV1[];
  mapping: readonly number[];
}): Output[] | null {
  const anchors = new Set<number>();
  const expressions = new Set<number>();
  const fields: Output[] = [];
  function resolve(mappingOrdinal: number): ProjectExpression | null {
    if (mappingOrdinal < sourceFields.length)
      return { sourceOrdinal: mappingOrdinal, operations: [] };
    const ordinal = mappingOrdinal - sourceFields.length;
    const expression = project.expressions[ordinal];
    if (expression == null) return null;
    expressions.add(ordinal);
    return readProjectExpression(plan, expression, sourceFields.length, anchors);
  }
  for (const [ordinal, mappingOrdinal] of mapping.entries()) {
    const expression = resolve(mappingOrdinal);
    if (expression == null) return null;
    const field = projectedField(targets[ordinal]!, sourceFields, expression);
    if (field == null) return null;
    fields.push(field);
  }
  if (expressions.size !== project.expressions.length) return null;
  return hasExactAdmittedExtensions(plan, anchors) ? fields : null;
}
