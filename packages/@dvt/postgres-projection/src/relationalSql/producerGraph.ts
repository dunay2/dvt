/** Resolve only explicit producer references inside an already authorized graph closure. */
import {
  resolveProducerGraph,
  selectDvtSubstraitRelation,
  type IndexedRelation,
  type ProducerGraph,
  type ResolvedProducer,
} from '@dvt/substrait-analysis';

import { renderPostgresAst } from '../renderPostgresAst.js';

import { bindPhysicalReads, type PhysicalSourceResolver } from './bindPhysicalReads.js';
import type { ProducerSqlBinding } from './producerRead.js';
import {
  projectSubstraitToPostgresAst,
  type SubstraitPostgresAstProjection,
  type SubstraitPostgresProjection,
} from './project.js';

type ProjectionGraph = ProducerGraph &
  Readonly<{
    relationId?: string;
    materializeOutput?: boolean;
    resolvePhysicalSource?: PhysicalSourceResolver;
    externalProjections?: ReadonlyMap<string, SubstraitPostgresAstProjection>;
  }>;

function externalResult(
  external: SubstraitPostgresAstProjection | undefined,
  root: IndexedRelation
): SubstraitPostgresAstProjection {
  if (external != null) {
    const outputs = external.projection.outputs;
    const sameFields =
      outputs.length === root.fields.length &&
      root.fields.every((field) => outputs[field.outputOrdinal]?.name === field.displayName);
    if (sameFields) return external;
  }
  throw new Error(
    'An external publication requires its authorized SQL result and exact output contract.'
  );
}

function rootProjectionMode(
  args: ProjectionGraph
): 'materialization' | 'publication' | 'selected-relation' {
  if (args.materializeOutput) return 'materialization';
  return args.relationId == null ? 'publication' : 'selected-relation';
}

function requireRetainedOutput(
  original: ResolvedProducer['document'] | undefined,
  { document, index }: ResolvedProducer
): void {
  if (!original || original === document) return;
  const root = index.relations.get(index.rootId)!;
  if (root.fields.length > 0) return;
  if (original.sidecar.fields.some((field) => field.relationId === index.rootId)) {
    throw new Error('Producer refresh removed every output field.');
  }
}

export async function projectSubstraitProducerGraph(
  args: ProjectionGraph
): Promise<SubstraitPostgresProjection> {
  const documents = new Map(args.documents);
  if (args.relationId != null) {
    const target = documents.get(args.targetId);
    if (target == null) throw new Error('Selected producer is outside the authorized closure.');
    documents.set(args.targetId, selectDvtSubstraitRelation(target, args.relationId));
  }
  const graph = resolveProducerGraph({ ...args, documents });
  const results = new Map<string, SubstraitPostgresAstProjection>();
  const project = (nodeId: string): SubstraitPostgresAstProjection => {
    const previous = results.get(nodeId);
    if (previous != null) return previous;
    const resolved = graph.get(nodeId)!;
    requireRetainedOutput(documents.get(nodeId), resolved);
    const { index } = resolved;
    if (args.externalProducers?.has(nodeId)) {
      const root = index.relations.get(index.rootId)!;
      const external = externalResult(args.externalProjections?.get(nodeId), root);
      results.set(nodeId, external);
      return external;
    }
    const producers = new Map<string, ProducerSqlBinding>();
    for (const entry of index.relations.values()) {
      const reference = entry.binding.producerRef;
      if (reference == null) continue;
      const projection = project(reference.nodeId);
      producers.set(entry.binding.relationId, {
        document: graph.get(reference.nodeId)!.document,
        projection,
      });
    }
    const mode = nodeId === args.targetId ? rootProjectionMode(args) : 'publication';
    const document = bindPhysicalReads(resolved, args.resolvePhysicalSource);
    const result = projectSubstraitToPostgresAst(document, producers, mode);
    results.set(nodeId, result);
    return result;
  };
  const result = project(args.targetId);
  return { ...result, sql: await renderPostgresAst(result.ast) };
}
