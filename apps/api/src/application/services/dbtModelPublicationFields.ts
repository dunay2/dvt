/** Bind only the file-published fields to their authorized compiled output types. */
import type { WorkspaceDbtModelReference } from '@dvt/contracts';
import {
  postgresDecimalType,
  resolvePostgresInputDataType,
  sourceFieldType,
} from '@dvt/postgres-projection';

import type { DbtDecimalOutputs } from '../ports/dbtModelOutputTypes.js';

type Field = WorkspaceDbtModelReference['fields'][number];

const numericDeclaration = /^(?:numeric|decimal)(?:\s*\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\))?$/i;

export function requiresDecimalEvidence(field: Pick<Field, 'dataType'>): boolean {
  return numericDeclaration.test(field.dataType.trim());
}

export function dbtModelPublicationField(field: Field, outputs: DbtDecimalOutputs) {
  const declaration = numericDeclaration.exec(field.dataType.trim());
  const shape = outputs.get(field.name);
  if (shape != null && declaration != null) {
    const [, precision, scale] = declaration;
    const sameShape = shape.precision === Number(precision) && shape.scale === Number(scale ?? 0);
    if (precision == null || sameShape)
      return { ...field, type: postgresDecimalType(shape.precision, shape.scale, field.nullable) };
  }
  return {
    ...field,
    type: sourceFieldType(resolvePostgresInputDataType(field.dataType), field.nullable),
  };
}
