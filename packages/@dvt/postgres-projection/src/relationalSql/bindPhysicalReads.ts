/** Apply verified catalog coordinates to the execution copy, preserving the authored document. */
import { PlanSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/plan_pb.js';
import { clone } from '@bufbuild/protobuf';
import {
  encodeDvtSubstraitPlanV1,
  type ConnectedSourceRef,
  type RelationalSourceObjectLocator,
} from '@dvt/contracts';
import {
  indexSubstraitRelations,
  type IndexedRelation,
  type ResolvedProducer,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';

import { hasCurrentJoinSemanticHash, readTableName } from '../substraitJoinIdentity.js';

export type PhysicalSourceResolver = (
  ref: ConnectedSourceRef
) => RelationalSourceObjectLocator | undefined;

function replacement(
  entry: IndexedRelation,
  resolve: PhysicalSourceResolver
): string[] | undefined {
  const { sourceRef } = entry.binding;
  const read = entry.relation.relType;
  if (!sourceRef || read.case !== 'read') return;
  const current = readTableName(read.value);
  const target = resolve(sourceRef);
  if (!target || !current) return;
  if (current.schema === target.schema && current.table === target.name) return;
  return [target.schema, target.name];
}

export function bindPhysicalReads(
  { document, index }: ResolvedProducer,
  resolve?: PhysicalSourceResolver
): SubstraitDocument {
  if (!resolve) return document;
  const replacements = new Map<string, string[]>();
  for (const [id, entry] of index.relations) {
    const names = replacement(entry, resolve);
    if (names) replacements.set(id, names);
  }
  if (!replacements.size) return document;
  return rebindPlan(document, replacements);
}

function replaceNamedTable(entry: IndexedRelation | undefined, names: string[]): void {
  const read = entry?.relation.relType;
  if (read?.case !== 'read' || read.value.readType.case !== 'namedTable')
    throw new Error('Expected the same physical Read in the execution plan.');
  read.value.readType.value.names = names;
}

function rebindPlan(
  document: SubstraitDocument,
  replacements: ReadonlyMap<string, string[]>
): SubstraitDocument {
  if (!hasCurrentJoinSemanticHash(document))
    throw new Error('The saved plan and sidecar revisions differ.');
  const plan = clone(PlanSchema, document.plan);
  const indexed = indexSubstraitRelations({ ...document, plan });
  if (!indexed.ok) throw indexed.error;
  for (const [id, names] of replacements) {
    replaceNamedTable(indexed.index.relations.get(id), names);
  }
  return {
    plan,
    sidecar: { ...document.sidecar, semanticPlanSha256: encodeDvtSubstraitPlanV1(plan).sha256 },
  };
}
