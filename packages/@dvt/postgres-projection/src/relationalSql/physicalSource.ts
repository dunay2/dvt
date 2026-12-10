/** Admit physical Reads and preserve their connection, schema and column identities. */
import type { ReadRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { PostgresIdentifierV1Schema, type ConnectedSourceRef } from '@dvt/contracts';
import type { IndexedRelation, SchemaField } from '@dvt/substrait-analysis';

import { DvtSubstraitPostgresProjectionError } from '../dvtProjection.js';
import { postgresOutputType } from '../postgresOutputType.js';
import { hasSameConnectionRef, namedTableIdentity } from '../substraitJoinInspectionGuards.js';
import { matchesNames } from '../substraitProjectionSourceBindings.js';

import { isNullTestable } from './scalarArguments.js';
import { unsupported } from './scope.js';

export type SqlSource = Readonly<{
  relationId: string;
  sourceRef: ConnectedSourceRef;
  schema: string;
  table: string;
  columns: readonly Readonly<{ name: string; postgresType: string }>[];
}>;

type PhysicalRead = Readonly<{ source: SqlSource; signature: string }>;

export function admitPhysicalRead(
  entry: IndexedRelation,
  read: ReadRel,
  schema: readonly SchemaField[]
): PhysicalRead {
  schema.forEach(({ type }) => validateReadType(type));
  const identity = namedTableIdentity(entry.relation);
  const sourceRef = entry.binding.sourceRef;
  const names = read.baseSchema!.names;
  if (identity == null || sourceRef?.connectionRef.provider !== 'postgres') invalidSourceBinding();
  if (![identity.schema, identity.table, ...names].every(validIdentifier)) invalidSourceBinding();
  if (new Set(names).size !== names.length || !matchesNames(entry.fields, names))
    invalidSourceBinding();
  return {
    source: {
      relationId: entry.binding.relationId,
      sourceRef,
      ...identity,
      columns: describePhysicalColumns(schema, names),
    },
    signature: JSON.stringify([identity, names, read.baseSchema!.struct!.types]),
  };
}

function describePhysicalColumns(
  schema: readonly SchemaField[],
  names: readonly string[]
): SqlSource['columns'] {
  return schema.flatMap((field, ordinal) => {
    const postgresType = postgresOutputType(field.type);
    return postgresType == null ? [] : [{ name: names[ordinal]!, postgresType }];
  });
}

function validateReadType(type: SchemaField['type']): void {
  const { kind } = type;
  if (
    kind.case == null ||
    (kind.case !== 'unbound' && !isNullTestable(type)) ||
    ('typeVariationReference' in kind.value && kind.value.typeVariationReference !== 0)
  )
    unsupported('Read type is outside the admitted PostgreSQL profile.');
}

function validIdentifier(value: string): boolean {
  return PostgresIdentifierV1Schema.safeParse(value).success;
}

export function sameSourceConnection(left: SqlSource, right: SqlSource): boolean {
  return hasSameConnectionRef(left.sourceRef.connectionRef, right.sourceRef.connectionRef);
}

function invalidSourceBinding(): never {
  throw new DvtSubstraitPostgresProjectionError(
    'invalid_source_binding',
    'Read fields and physical source bindings must match the protected PostgreSQL source.'
  );
}

export function appendPhysicalSource(
  sources: SqlSource[],
  physical: Map<string, string>,
  { source, signature }: PhysicalRead
): void {
  const first = sources[0];
  if (first != null && !sameSourceConnection(first, source)) invalidSourceBinding();
  const { sourceObjectId } = source.sourceRef;
  const previous = physical.get(sourceObjectId);
  if (previous != null && previous !== signature)
    throw new DvtSubstraitPostgresProjectionError(
      'invalid_source_binding',
      'Repeated source occurrences have contradictory physical schemas.'
    );
  physical.set(sourceObjectId, signature);
  sources.push(source);
}
