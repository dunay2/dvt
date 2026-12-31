/** Own the immutable semantic authority and provenance of a retained Read. */
import { RelSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { equals } from '@bufbuild/protobuf';
import { jcsCanonicalize } from '@dvt/crypto';
import type {
  IndexedRelation,
  SubstraitDocument,
  SubstraitRelationIndex,
} from '@dvt/substrait-analysis';

import { sourceError, type ModelSqlSourceInput, type SqlCompilationState } from './context.js';
import { checkedSourceAnalysis } from './provenance.js';
import { admitRetainedSourceColumns } from './publication.js';

export type AdmittedRetainedRead = Readonly<{ entry: IndexedRelation; types: readonly Type[] }>;

function sameOccurrence(left: IndexedRelation, right: IndexedRelation): boolean {
  return (
    equals(RelSchema, left.relation, right.relation) &&
    jcsCanonicalize([left.binding, left.fields]) === jcsCanonicalize([right.binding, right.fields])
  );
}

export function sameReadOccurrences(
  before: SubstraitRelationIndex,
  after: SubstraitRelationIndex
): boolean {
  for (const entry of before.relations.values()) {
    if (entry.relation.relType.case !== 'read') continue;
    const retained = after.relations.get(entry.binding.relationId);
    if (!retained || !sameOccurrence(entry, retained)) return false;
  }
  return true;
}

function collectDocumentReads(state: SqlCompilationState, document: SubstraitDocument): void {
  for (const entry of checkedSourceAnalysis(document).index.relations.values()) {
    if (entry.relation.relType.case !== 'read') continue;
    const previous = state.retainedReads.get(entry.binding.relationId);
    if (previous != null && !sameOccurrence(previous, entry))
      sourceError('invalid_model', 'Retained Read identities have conflicting authorities.');
    state.retainedReads.set(entry.binding.relationId, entry);
  }
}

export function prepareRetainedSourceAuthority(state: SqlCompilationState): void {
  const documents = [state.context.currentDocument, ...(state.context.retainedDocuments ?? [])];
  for (const document of documents) {
    if (document != null) collectDocumentReads(state, document);
  }
}

function requireCurrentAuthority(state: SqlCompilationState, entry: IndexedRelation): void {
  const known = state.retainedReads.get(entry.binding.relationId);
  if (known == null)
    sourceError('input_unavailable', 'The retained Read is outside current semantic authority.');
  if (!sameOccurrence(known, entry))
    sourceError('input_unavailable', 'The retained Read is outside current semantic authority.');
}

function requirePhysicalBinding(
  entry: IndexedRelation,
  source: Extract<ModelSqlSourceInput['source'], { sourceRef: unknown }>
): void {
  const relation = entry.relation.relType;
  if (relation.case !== 'read')
    return sourceError('input_unavailable', 'Expected a retained Read.');
  if (relation.value.readType.case !== 'namedTable')
    return sourceError('input_unavailable', 'The retained physical binding changed.');
  const retainedIdentity = [entry.binding.sourceRef ?? null, relation.value.readType.value.names];
  if (jcsCanonicalize(retainedIdentity) !== jcsCanonicalize([source.sourceRef, source.names]))
    sourceError('input_unavailable', 'The retained physical binding changed.');
}

function requireCurrentBinding(entry: IndexedRelation, input: ModelSqlSourceInput): void {
  if ('sourceRef' in input.source) return requirePhysicalBinding(entry, input.source);
  const identities = [entry.binding.producerRef?.nodeId, input.source.producer.nodeId];
  if (!identities.every((identity) => identity === input.nodeId))
    sourceError('input_unavailable', 'The retained producer binding changed.');
}

export function admitRetainedRead(
  state: SqlCompilationState,
  input: ModelSqlSourceInput
): AdmittedRetainedRead | null {
  const entry = input.retainedRead;
  if (entry == null) return null;
  requireCurrentAuthority(state, entry);
  requireCurrentBinding(entry, input);
  return { entry, types: admitRetainedSourceColumns(entry, input) };
}
