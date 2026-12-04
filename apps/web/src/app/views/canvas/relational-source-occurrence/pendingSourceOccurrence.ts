/** Preserve and validate the canonical identity of a detached draft Read. */
import {
  indexSubstraitRelations,
  deriveRelationSchema,
  resolveProducerInput,
  type IndexedRelation,
} from '@dvt/substrait-analysis';
import { create } from '@bufbuild/protobuf';
import {
  RelSchema,
  type ReadRel,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { jcsCanonicalize } from '@dvt/crypto';
import type { CanvasDvtCompositionInput } from '../canvasDvtCompositionInputCatalog';
import { createCanvasInputRead } from '../canvasSourceRelation';
import { restorePhysicalRead } from './restorePhysicalRead';
import type { DvtRelationalAuthoringDraftV1 } from '@dvt/contracts';
import { decodeDvtSubstraitSemanticDocument } from '../canvasDvtSubstraitSemanticDocument';
import { selectedCanvasInputOrdinals } from '../canvasInputComposition';
import { rootFields } from '../canvasDerivedOutputExpression';

export type PendingSourceOccurrence = Readonly<{
  sourceNodeId: string;
  read: ReturnType<typeof createCanvasInputRead>;
  initialOutputFieldIds?: readonly string[];
}>;

/** Resolve published local roots by stable producer identity, without narrowing the Read. */
export function pendingSourceOccurrencePublishedFieldIds(
  occurrence: PendingSourceOccurrence,
  input: CanvasDvtCompositionInput
): readonly string[] {
  const published = new Set(
    selectedCanvasInputOrdinals(input).map((ordinal) => {
      const field = input.fields[ordinal]!;
      return field.id ?? field.name;
    })
  );
  const { read } = occurrence;
  return rootFields(read.fields)
    .filter((field) => {
      const producerFieldId = read.binding.producerRef?.fields.find(
        (binding) => binding.fieldId === field.fieldId
      )?.producerFieldId;
      return input.sourceRef == null
        ? producerFieldId != null && published.has(producerFieldId)
        : published.has(field.displayName ?? field.fieldId);
    })
    .map((field) => field.fieldId);
}

export function createPendingSourceOccurrence(
  input: CanvasDvtCompositionInput
): PendingSourceOccurrence {
  const occurrence: PendingSourceOccurrence = {
    sourceNodeId: input.nodeId,
    read: createCanvasInputRead(input, 1),
  };
  return {
    ...occurrence,
    initialOutputFieldIds: pendingSourceOccurrencePublishedFieldIds(occurrence, input),
  };
}
export function restorePendingSourceOccurrence(
  input: CanvasDvtCompositionInput | undefined,
  source: DvtRelationalAuthoringDraftV1['sources'][number],
  outputOwnedByConfiguration = false
): PendingSourceOccurrence | null {
  try {
    if (input != null && input.nodeId !== source.sourceNodeId) return null;
    const document = decodeDvtSubstraitSemanticDocument(source.semanticDocument);
    const indexed = indexSubstraitRelations(document);
    if (!indexed.ok || indexed.index.relations.size !== 1) return null;
    const read = indexed.index.relations.get(source.relationId);
    if (read == null) return null;
    const relation = validatePendingSourceInput(read, input, source.sourceNodeId);
    if (relation == null) return null;
    deriveRelationSchema({ ...read, relation }, []);
    const occurrence: PendingSourceOccurrence = {
      sourceNodeId: source.sourceNodeId,
      read: {
        relation,
        binding: { ...read.binding, displayName: source.displayName },
        fields: read.fields,
      },
    };
    if (source.initialOutputFieldIds == null && (outputOwnedByConfiguration || input == null))
      return occurrence;
    return {
      ...occurrence,
      initialOutputFieldIds:
        source.initialOutputFieldIds == null
          ? pendingSourceOccurrencePublishedFieldIds(occurrence, input!)
          : [...source.initialOutputFieldIds],
    };
  } catch {
    return null;
  }
}

function retainedReadIsOwned(
  read: IndexedRelation,
  relation: ReadRel,
  sourceNodeId: string
): boolean {
  const { producerRef, sourceRef } = read.binding;
  if (producerRef != null) return producerRef.nodeId === sourceNodeId && sourceRef == null;
  const table = relation.readType;
  if (sourceRef == null || table.case !== 'namedTable') return false;
  return (
    table.value.names.length === 2 && table.value.names.every((name) => name.trim().length > 0)
  );
}

function validatePendingSourceInput(
  read: IndexedRelation,
  input: CanvasDvtCompositionInput | undefined,
  sourceNodeId: string
) {
  const { relation } = read;
  if (relation.relType.case !== 'read') return null;
  const saved = relation.relType.value;
  if (input == null) {
    return retainedReadIsOwned(read, saved, sourceNodeId) ? relation : null;
  }
  if (input.sourceRef == null) return restoreProducerRead(read, input);
  return restoreConnectedRead(read, saved, input);
}

function restoreProducerRead(
  read: IndexedRelation,
  input: Extract<CanvasDvtCompositionInput, { sourceRef: null }>
) {
  if (read.binding.producerRef?.nodeId !== input.nodeId) return null;
  resolveProducerInput(read, input.producer.document);
  return read.relation;
}

function restoreConnectedRead(
  read: IndexedRelation,
  saved: ReadRel,
  input: CanvasDvtCompositionInput
) {
  if (jcsCanonicalize(read.binding.sourceRef ?? null) !== jcsCanonicalize(input.sourceRef))
    return null;
  const updated = restorePhysicalRead(saved, input);
  if (updated == null) return null;
  return updated === saved
    ? read.relation
    : create(RelSchema, { relType: { case: 'read', value: updated } });
}
