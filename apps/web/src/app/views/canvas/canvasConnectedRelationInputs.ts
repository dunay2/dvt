import type { Type } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
/** Match connected physical provenance independently of the operations between Read and output. */
import { hasSameConnectionRef, joinDataType, postgresOutputType } from '@dvt/postgres-projection';
import {
  deriveSubstraitSchemas,
  resolveProducerInput,
  type SubstraitDocument,
  type IndexedRelation,
} from '@dvt/substrait-analysis';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import {
  resolveCanvasDvtCompositionInputs,
  type CanvasDvtCompositionInput,
} from './canvasDvtCompositionInputCatalog';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { decodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';
import type { SourceSetInput } from './canvasSourceSet';
import { equals } from '@bufbuild/protobuf';
import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import {
  canvasInputSourceType,
  canvasInputConnection,
  type CanvasRelationInputSource,
} from './canvasSourceRelation';
import { canvasInputRequiresProjection } from './canvasInputComposition';

function matchesProducerRead(
  read: IndexedRelation,
  producer: NonNullable<CanvasDvtCompositionInput['producer']>
): boolean {
  if (read.binding.producerRef?.nodeId !== producer.nodeId) return false;
  try {
    resolveProducerInput(read, producer.document);
    return true;
  } catch {
    return false;
  }
}

type ConnectedSource = Pick<CanvasDvtCompositionInput, 'sourceRef'> & {
  producer?: CanvasDvtCompositionInput['producer'];
};

function matchesPhysicalSource(read: IndexedRelation, source: ConnectedSource): boolean {
  const actual = read.binding.sourceRef;
  const expected = source.sourceRef;
  if (!actual || !expected) return false;
  return (
    actual.sourceObjectId === expected.sourceObjectId &&
    hasSameConnectionRef(actual.connectionRef, expected.connectionRef)
  );
}

function matchesPhysicalSchema(read: IndexedRelation, source: CanvasDvtCompositionInput): boolean {
  const variant = read.relation.relType;
  if (variant.case !== 'read') return false;
  const schema = variant.value.baseSchema;
  const types = schema?.struct?.types;
  if (!schema || types?.length !== source.fields.length) return false;
  return source.fields.every((field, ordinal) =>
    matchesField(field, schema.names[ordinal], types[ordinal]!)
  );
}

function matchesField(
  field: CanvasDvtCompositionInput['fields'][number],
  name: string | undefined,
  type: Type
) {
  if (field.joinDataType == null || field.name !== name) return false;
  if (joinDataType(type) !== field.joinDataType) return false;
  return equals(TypeSchema, type, canvasInputSourceType(field));
}

function matchesRelations<T extends ConnectedSource>(
  document: SubstraitDocument,
  sources: readonly T[],
  physical: (read: IndexedRelation, source: T) => boolean
): boolean {
  const { index } = deriveSubstraitSchemas(document);
  const reads = [...index.relations.values()].filter(
    (entry) => entry.relation.relType.case === 'read'
  );
  const matches = (read: IndexedRelation, source: T) =>
    source.producer ? matchesProducerRead(read, source.producer) : physical(read, source);
  return (
    reads.length > 0 &&
    reads.every((read) => sources.filter((source) => matches(read, source)).length === 1) &&
    sources.every((source) => reads.some((read) => matches(read, source)))
  );
}

/** Execution closure checks provenance; physical schema admission belongs to authoring. */
export function hasConnectedRelationSources(
  document: SubstraitDocument,
  sources: readonly ConnectedSource[]
): boolean {
  return matchesRelations(document, sources, matchesPhysicalSource);
}

export function hasConnectedRelationInputs(
  document: SubstraitDocument,
  sources: readonly CanvasDvtCompositionInput[]
): boolean {
  return matchesRelations(
    document,
    sources,
    (read, source) => matchesPhysicalSource(read, source) && matchesPhysicalSchema(read, source)
  );
}

export function resolveConnectedSetEntry(
  args: Readonly<{
    targetNode: CanonicalNode;
    nodes: readonly CanonicalNode[];
    edges: readonly CanonicalEdge[];
    requirePersistedAuthority?: boolean;
  }>
): Readonly<{
  inputs: readonly SourceSetInput<CanvasRelationInputSource>[];
  targetNodeId: string;
}> | null {
  if (args.targetNode.kind !== 'dvt:transform' || args.targetNode.role !== 'transform') return null;
  const sources = resolveCanvasDvtCompositionInputs({ ...args, targetNodeId: args.targetNode.id });
  if (sources.some(canvasInputRequiresProjection)) return null;
  const connected = new Set(
    args.edges.filter((edge) => edge.targetId === args.targetNode.id).map((edge) => edge.sourceId)
  );
  if (connected.size !== sources.length) return null;
  const first = sources[0];
  if (!first || sources.length < 2) return null;
  const expected = first.fields.map((field) => postgresOutputType(canvasInputSourceType(field)));
  if (expected.includes(null)) return null;
  if (
    !sources.every(
      (source) =>
        hasSameConnectionRef(canvasInputConnection(first), canvasInputConnection(source)) &&
        matchesSetColumns(source.fields, expected)
    )
  )
    return null;
  if (args.requirePersistedAuthority) {
    try {
      const authority = readDvtTransformAuthoringAuthority(args.targetNode);
      if (
        authority == null ||
        !hasConnectedRelationInputs(
          decodeDvtSubstraitSemanticDocument(authority.semanticDocument),
          sources
        )
      )
        return null;
    } catch {
      return null;
    }
  }
  return {
    targetNodeId: args.targetNode.id,
    inputs: sources.map((source) => ({
      ...source,
      fields: source.fields.map((field) => ({
        id: field.id,
        name: field.name,
        type: field.dataType,
        nullable: field.nullable,
      })),
    })),
  };
}

function matchesSetColumns(
  fields: CanvasDvtCompositionInput['fields'],
  expected: readonly (string | null)[]
): boolean {
  if (fields.length !== expected.length) return false;
  return fields.every(
    (field, ordinal) => postgresOutputType(canvasInputSourceType(field)) === expected[ordinal]
  );
}
