/** Bind saved Read occurrences by canonical provenance; aliases are SQL syntax only. */
import { isDvtSubstraitLiteralRowPlanV1 } from '@dvt/contracts';
import { jcsCanonicalize } from '@dvt/crypto';
import {
  deriveSubstraitSchemas,
  isExternalReadRelation,
  type IndexedRelation,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

import {
  CanvasModelSqlUnavailableError,
  type ModelSqlPublishedInput,
} from '../ports/canvasModelSql.js';

import {
  admittedReadSchema,
  assertReadColumn,
  type AdmittedRead,
} from './canvasModelSqlReadSchema.js';

function matchingReadPublication(
  publications: readonly ModelSqlPublishedInput[],
  entry: IndexedRelation
): ModelSqlPublishedInput {
  const matching = publications.filter(({ input }) =>
    entry.binding.producerRef != null
      ? input.nodeId === entry.binding.producerRef.nodeId
      : 'sourceRef' in input.source &&
        jcsCanonicalize(input.source.sourceRef) === jcsCanonicalize(entry.binding.sourceRef ?? null)
  );
  if (matching.length !== 1) throw new CanvasModelSqlUnavailableError('input_unavailable');
  return matching[0]!;
}

function bindPublishedReadField(
  publication: ModelSqlPublishedInput,
  occurrence: Readonly<{ binding: IndexedRelation['binding']; read: AdmittedRead }>,
  field: IndexedRelation['fields'][number],
  ordinal: number
): ModelSqlPublishedInput['input']['columns'][number] | undefined {
  const id =
    occurrence.binding.producerRef?.fields.find((mapping) => mapping.fieldId === field.fieldId)
      ?.producerFieldId ?? field.displayName;
  const physicalFacts =
    'sourceRef' in publication.input.source ? publication.input.source.columns : undefined;
  if (physicalFacts && id !== occurrence.read.names[ordinal])
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  const published = publication.input.columns.find((candidate) => candidate.id === id);
  if (published || !physicalFacts) assertReadColumn(occurrence.read, ordinal, published);
  return published;
}

function readPublicationColumns(
  publication: ModelSqlPublishedInput,
  entry: IndexedRelation,
  read: AdmittedRead
): ModelSqlPublishedInput['input']['columns'] {
  const fields = entry.fields
    .filter((field) => field.parentFieldId == null)
    .sort((a, b) => a.outputOrdinal - b.outputOrdinal);
  const occurrence = { binding: entry.binding, read };
  const columns = fields.flatMap((field, ordinal) => {
    const column = bindPublishedReadField(publication, occurrence, field, ordinal);
    return column == null ? [] : [column];
  });
  if (columns.length === 0) throw new CanvasModelSqlUnavailableError('input_unavailable');
  if (read.names.length !== fields.length || entry.fields.length !== fields.length)
    throw new CanvasModelSqlUnavailableError('input_unavailable');
  return columns;
}

function bindReadOccurrence(
  publications: readonly ModelSqlPublishedInput[],
  entry: IndexedRelation
): ModelSqlPublishedInput {
  const publication = matchingReadPublication(publications, entry);
  const read = admittedReadSchema(publication.input, entry);
  const columns = readPublicationColumns(publication, entry, read);
  return {
    ...publication,
    input: {
      ...publication.input,
      sqlName: entry.binding.displayName ?? publication.name,
      columns,
      retainedRead: entry,
    },
    columns: columns.map((column) =>
      publication.columns.find((candidate) => candidate.id === column.id)!
    ),
  };
}

function bindDocumentReads(
  document: SubstraitDocument,
  publications: readonly ModelSqlPublishedInput[],
  state: Readonly<{ retained: Set<string>; result: ModelSqlPublishedInput[] }>
): void {
  if (isDvtSubstraitLiteralRowPlanV1(document.plan, document.sidecar)) return;
  const { index } = deriveSubstraitSchemas(document);
  for (const entry of index.relations.values()) {
    if (!isExternalReadRelation(entry) || state.retained.has(entry.binding.relationId)) continue;
    const publication = bindReadOccurrence(publications, entry);
    state.retained.add(entry.binding.relationId);
    state.result.push(publication);
  }
}

function appendRemainingPublications(
  result: ModelSqlPublishedInput[],
  publications: readonly ModelSqlPublishedInput[]
): void {
  for (const publication of publications) {
    if (
      !result.some(
        (item) =>
          item.input.nodeId === publication.input.nodeId &&
          jcsCanonicalize(item.columns) === jcsCanonicalize(publication.columns)
      )
    )
      result.push(publication);
  }
}

function uniqueSqlInputNames(
  publications: readonly ModelSqlPublishedInput[]
): ModelSqlPublishedInput[] {
  const counts = new Map<string, number>();
  for (const { name } of publications) counts.set(name, (counts.get(name) ?? 0) + 1);
  // A published name shared by multiple occurrences is never an implicit choice of the first Read.
  const occupied = new Set(counts.keys());
  return publications.map((publication) => {
    const input = publication.input;
    const uniquePublication = counts.get(publication.name) === 1;
    const base = uniquePublication ? publication.name : input.sqlName;
    let name = base;
    let ordinal = 2;
    if (!uniquePublication) {
      while (occupied.has(name)) name = `${base}_${ordinal++}`;
    }
    occupied.add(name);
    const aliases = [...new Set([publication.name, input.sqlName])].filter(
      (alias) => alias !== name
    );
    return { ...publication, input: { ...input, sqlName: name, aliases } };
  });
}

export function bindModelSqlReadInputs(
  publications: readonly ModelSqlPublishedInput[],
  documents: readonly SubstraitDocument[]
): ModelSqlPublishedInput[] {
  const result: ModelSqlPublishedInput[] = [];
  const retained = new Set<string>();
  const state = { result, retained };
  for (const document of documents) bindDocumentReads(document, publications, state);
  appendRemainingPublications(result, publications);
  return uniqueSqlInputNames(result);
}
