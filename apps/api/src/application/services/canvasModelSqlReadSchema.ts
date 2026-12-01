/** Resolve the authoritative schema for a stored Read before exposing columns to SQL. */
import { jcsCanonicalize } from '@dvt/crypto';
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

function physicalReadTypes(read: ReadRelation, names: readonly string[]): AdmittedRead['types'] {
  const table = read.readType.case === 'namedTable' ? read.readType.value.names : null;
  if (jcsCanonicalize(table) !== jcsCanonicalize(names))
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  return read.baseSchema?.struct?.types ?? [];
}

export function admittedReadSchema(
  publication: ModelSqlPublishedInput,
  entry: IndexedRelation
): AdmittedRead {
  const relation = entry.relation.relType;
  if (relation.case !== 'read') throw new CanvasModelSqlUnavailableError('input_unavailable');
  const read = relation.value;
  const names = read.baseSchema?.names ?? [];
  const { source } = publication.input;
  if ('producer' in source)
    return { names, types: resolveProducerInput(entry, source.producer.document).types };
  return { names, types: physicalReadTypes(read, source.names) };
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
