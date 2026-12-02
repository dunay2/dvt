/** Resolve the authoritative schema for a stored Read before exposing columns to SQL. */
import { jcsCanonicalize } from '@dvt/crypto';
import { resolveRetainedPostgresSourceTypes } from '@dvt/postgres-projection';
import { resolveProducerInput, type IndexedRelation } from '@dvt/substrait-analysis';

import {
  CanvasModelSqlUnavailableError,
  type ModelSqlPublishedInput,
} from '../ports/canvasModelSql.js';

export type AdmittedRead = Readonly<{
  names: readonly string[];
  types: ReturnType<typeof resolveProducerInput>['types'];
}>;

type ReadRelation = Extract<IndexedRelation['relation']['relType'], { case: 'read' }>['value'];

function physicalReadTypes(
  read: ReadRelation,
  names: readonly string[],
  columns: ModelSqlPublishedInput['input']['columns']
): AdmittedRead {
  const table = read.readType.case === 'namedTable' ? read.readType.value.names : null;
  if (jcsCanonicalize(table) !== jcsCanonicalize(names))
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  const schema = read.baseSchema;
  if (schema?.struct == null) throw new CanvasModelSqlUnavailableError('input_unavailable');
  const types = resolveRetainedPostgresSourceTypes(
    { names: schema.names, types: schema.struct.types },
    columns
  );
  if (types == null) throw new CanvasModelSqlUnavailableError('input_unavailable');
  return { names: schema.names, types };
}

export function admittedReadSchema(
  publication: ModelSqlPublishedInput,
  entry: IndexedRelation
): AdmittedRead {
  const relation = entry.relation.relType;
  if (relation.case !== 'read') throw new CanvasModelSqlUnavailableError('input_unavailable');
  const read = relation.value;
  const { source, columns } = publication.input;
  if ('sourceRef' in source)
    return physicalReadTypes(read, source.names, source.columns ?? columns);
  return {
    names: read.baseSchema?.names ?? [],
    types: resolveProducerInput(entry, source.producer.document).types,
  };
}

export function assertReadColumn(
  read: AdmittedRead,
  ordinal: number,
  column: ModelSqlPublishedInput['input']['columns'][number] | undefined
): void {
  const expectedType = read.types[ordinal];
  if (column == null || expectedType == null)
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  if (
    column.name !== read.names[ordinal] ||
    jcsCanonicalize(column.type) !== jcsCanonicalize(expectedType)
  )
    throw new CanvasModelSqlUnavailableError('input_unavailable');
}
