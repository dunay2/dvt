/** Bind only the file-published fields to their authorized compiled output types. */
import { TypeSchema, type Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import type { WorkspaceDbtModelReference } from '@dvt/contracts';
import {
  normalizeProjectionDataType,
  resolvePostgresFieldType,
  sourceFieldType,
} from '@dvt/postgres-projection';

import type { DbtModelOutputTypes } from '../ports/dbtModelOutputTypes.js';

type Field = WorkspaceDbtModelReference['fields'][number];

const declarationsWithNativeModifiers = new Map<string, ReadonlySet<string>>([
  ['decimal', new Set(['decimal', 'numeric'])],
  ['varchar', new Set(['varchar', 'character varying'])],
  ['fixedChar', new Set(['char', 'character', 'bpchar'])],
  ['precisionTimestamp', new Set(['timestamp', 'timestamp without time zone'])],
  ['precisionTimestampTz', new Set(['timestamptz', 'timestamp_tz', 'timestamp with time zone'])],
]);

function requiresNativeTypeEvidence(field: Pick<Field, 'dataType'>): boolean {
  return /^(numeric|decimal|timestamp|timestamptz|timestamp_tz|char|character|varchar|bpchar)\b/.test(
    normalizeProjectionDataType(field.dataType)
  );
}

function matchesDeclaration(field: Field, native: Type): boolean {
  const declaration = normalizeProjectionDataType(field.dataType);
  const declared = resolvePostgresFieldType(declaration, field.nullable);
  if (equals(TypeSchema, native, declared)) return true;
  return declarationsWithNativeModifiers.get(native.kind.case ?? '')?.has(declaration) ?? false;
}

export function dbtModelPublicationField(field: Field, outputs: DbtModelOutputTypes | undefined) {
  const unknown = sourceFieldType(null, field.nullable);
  if (outputs === undefined) {
    const type = requiresNativeTypeEvidence(field)
      ? unknown
      : resolvePostgresFieldType(field.dataType, field.nullable);
    return { ...field, type };
  }
  const declaration = outputs.get(field.name);
  if (declaration === undefined) return { ...field, type: unknown };
  const native = resolvePostgresFieldType(declaration, field.nullable);
  return { ...field, type: matchesDeclaration(field, native) ? native : unknown };
}
