/** Preserve physical scope and profile integrity independently of relation shape. */
import type { ReadRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { isDvtSubstraitLiteralRowPlanV1 } from '@dvt/contracts';
import type { IndexedRelation, SubstraitDocument, SubstraitSchemas } from '@dvt/substrait-analysis';

import {
  hasCurrentJoinSemanticHash,
  hasPinnedPlanVersion,
} from '../substraitJoinInspectionGuards.js';

import {
  admitPhysicalRead,
  appendPhysicalSource,
  sameSourceConnection,
  type SqlSource,
} from './physicalSource.js';
import type { ProducerSqlBinding } from './producerRead.js';
import { unsupported } from './scope.js';

export function admitSqlSources(
  document: SubstraitDocument,
  analysis: SubstraitSchemas,
  producers: ReadonlyMap<string, ProducerSqlBinding> = new Map()
): readonly SqlSource[] {
  validatePlanProfile(document);
  if (isDvtSubstraitLiteralRowPlanV1(document.plan, document.sidecar)) {
    if (producers.size !== 0) unsupported('A literal model cannot consume a producer.');
    return [];
  }
  validateFunctionDeclarations(document.plan);
  const sources: SqlSource[] = [];
  let hasResolvedProducer = false;
  const physical = new Map<string, string>();
  for (const id of analysis.index.postorder) {
    const entry = analysis.index.relations.get(id)!;
    const read = getProfileRead(entry);
    if (read == null) continue;
    if (entry.binding.producerRef != null) {
      const producer = producers.get(id);
      if (producer == null)
        unsupported('A producer input requires its authorized connected result.');
      hasResolvedProducer = true;
      sources.push(...producer.projection.projection.inputs);
      continue;
    }
    appendPhysicalSource(
      sources,
      physical,
      admitPhysicalRead(entry, read, analysis.schemas.get(id)!)
    );
  }
  if (sources.length === 0 && !hasResolvedProducer)
    unsupported('A physical source or an authorized producer result is required.');
  if (sources.some((source) => !sameSourceConnection(sources[0]!, source)))
    unsupported('Producer inputs must share the protected PostgreSQL connection.');
  return sources;
}

function validatePlanProfile(document: SubstraitDocument): void {
  if (!hasPinnedPlanVersion(document.plan) || !hasCurrentJoinSemanticHash(document))
    unsupported('A current pinned Substrait document is required.');
  if (document.plan.advancedExtensions != null || document.plan.expectedTypeUrls.length > 0)
    unsupported('Plan extensions are outside the PostgreSQL profile.');
}

function getProfileRead(entry: IndexedRelation): ReadRel | null {
  const { relType } = entry.relation;
  if (relType.case === 'read') {
    if (relType.value.readType.case === 'virtualTable')
      unsupported('A virtual table must match the complete literal-row profile.');
    return relType.value;
  }
  if (entry.binding.sourceRef != null)
    unsupported('Only Read relations own physical source bindings.');
  return null;
}

function validateFunctionDeclarations(plan: SubstraitDocument['plan']): void {
  const declarations = plan.extensions.flatMap((entry) =>
    entry.mappingType.case === 'extensionFunction' ? [entry.mappingType.value] : []
  );
  if (
    declarations.length !== plan.extensions.length ||
    new Set(declarations.map((fn) => fn.functionAnchor)).size !== declarations.length ||
    new Set(plan.extensionUrns.map((urn) => urn.extensionUrnAnchor)).size !==
      plan.extensionUrns.length
  )
    unsupported('Extension identities must be unambiguous function declarations.');
}
