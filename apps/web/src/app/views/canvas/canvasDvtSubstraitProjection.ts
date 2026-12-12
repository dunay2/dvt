/** Bind one inspected Substrait projection to its Canvas graph occurrence. */
import { ConnectedSourceRefSchema, type ConnectedSourceRef } from '@dvt/contracts';

import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';
import { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
import { decodeDvtSubstraitProjectionDocument } from './canvasDvtSubstraitProjectionDocument';
import { canonicalizeDvtSubstraitProjectionDataType } from './canvasDvtSubstraitProjectionStructure';
import type {
  DvtSubstraitProjection,
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjectionField,
  DvtSubstraitProjectionSemantics,
  DvtSubstraitProjectionSource,
} from './canvasDvtSubstraitProjectionModel';

export {
  STRING_DATA_TYPES,
  TIMESTAMPTZ_DATA_TYPES,
  normalizeProjectionDataType,
  type DvtSubstraitColumnFunction,
  invocationArgumentRange,
  admitsProposedArgumentCount,
  admitsCompleteArgumentCount,
  resolveDvtSubstraitColumnFunctions,
} from '@dvt/postgres-projection';
export { canonicalizeDvtSubstraitProjectionDataType } from './canvasDvtSubstraitProjectionStructure';
export type {
  DvtSubstraitProjectionAuthoringRejection,
  DvtSubstraitProjectionField,
  DvtSubstraitProjectionSource,
  DvtSubstraitScalarExpression,
  DvtSubstraitProjectionOutput,
  DvtSubstraitProjectionDraft,
  DvtSubstraitProjection,
  DvtSubstraitProjectionSemantics,
  DvtSubstraitProjectionInspection,
} from './canvasDvtSubstraitProjectionModel';
export {
  createDvtSubstraitProjectionDraft,
  createDvtSubstraitProjectionDraftFromTransform,
} from './canvasDvtSubstraitProjectionDraft';
export { inspectDvtSubstraitProjectionDraft } from './canvasDvtSubstraitProjectionInspection';
export { applyDvtSubstraitProjectionFunction } from './canvasDvtSubstraitProjectionEdit';
export { reorderDvtSubstraitProjectionOutputs } from './canvasDvtSubstraitProjectionOrder';
export {
  decodeDvtSubstraitProjectionDocument,
  encodeDvtSubstraitProjectionDocument,
} from './canvasDvtSubstraitProjectionDocument';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readNonblankText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function readColumn(candidate: unknown): DvtSubstraitProjectionField | null {
  if (!isRecord(candidate)) return null;
  const name = readNonblankText(candidate.name);
  const dataType = readNonblankText(candidate.type ?? candidate.dataType);
  if (name == null || dataType == null) return null;
  const nullable = candidate['nullable'];
  return { name, dataType, ...(typeof nullable === 'boolean' ? { nullable } : {}) };
}

function readColumns(columns: unknown): readonly DvtSubstraitProjectionField[] | null {
  if (!Array.isArray(columns) || columns.length === 0) return null;
  const fields = columns.map(readColumn).filter((field) => field != null);
  const names = new Set(fields.map((field) => field.name));
  return names.size === columns.length ? fields : null;
}

export function resolveDvtSubstraitProjectionSource(
  node: CanonicalNode
): DvtSubstraitProjectionSource | null {
  if (node.kind !== 'dvt:source' || node.role !== 'input') return null;
  const source = readProjectionSource(node.metadata);
  return source == null ? null : { nodeId: node.id, ...source };
}

function readProjectionSource(
  metadata: CanonicalNode['metadata']
): Omit<DvtSubstraitProjectionSource, 'nodeId'> | null {
  if (metadata == null) return null;
  const sourceRef = ConnectedSourceRefSchema.safeParse(metadata.connectedSourceRef);
  if (!sourceRef.success || sourceRef.data.connectionRef.provider !== 'postgres') return null;
  const schema = readNonblankText(metadata.schema);
  const table = readNonblankText(metadata.tableName);
  const fields = readColumns(metadata.columns);
  if (schema == null || table == null || fields == null) return null;
  return { schema, table, sourceRef: sourceRef.data, fields };
}

function sameConnectedSourceRef(first: ConnectedSourceRef, second: ConnectedSourceRef): boolean {
  return (
    first.schemaVersion === second.schemaVersion &&
    first.sourceObjectId === second.sourceObjectId &&
    first.connectionRef.schemaVersion === second.connectionRef.schemaVersion &&
    first.connectionRef.provider === second.connectionRef.provider &&
    first.connectionRef.connectionId === second.connectionRef.connectionId
  );
}

type Projection = DvtSubstraitProjectionSemantics;
type Graph = Readonly<{
  nodes: readonly CanonicalNode[];
  edges: readonly Pick<CanonicalEdge, 'sourceId' | 'targetId'>[];
}>;
type ResolveDvtSubstraitProjectionEntryArgs = Graph &
  Readonly<{
    targetNode: CanonicalNode;
    draft: DvtSubstraitProjectionDraft;
  }>;

function graphInputs(graph: Graph, target: CanonicalNode): readonly CanonicalNode[] {
  const sources = new Set(
    graph.edges.filter((edge) => edge.targetId === target.id).map((edge) => edge.sourceId)
  );
  return sources.size === 0 ? [target] : graph.nodes.filter((node) => sources.has(node.id));
}

function matchingSource(
  node: CanonicalNode,
  projection: Projection
): DvtSubstraitProjectionSource | null {
  const source = resolveDvtSubstraitProjectionSource(node);
  return source != null &&
    source.table === projection.source.table &&
    sameConnectedSourceRef(source.sourceRef, projection.source.sourceRef) &&
    source.fields.length === projection.inputFields.length &&
    source.fields.every((field, ordinal) => field.name === projection.inputFields[ordinal]?.name)
    ? source
    : null;
}

function sourceTypeLabel(actual: string, preferred?: string): string {
  return actual !== 'unknown' &&
    preferred != null &&
    canonicalizeDvtSubstraitProjectionDataType(preferred) === actual
    ? preferred
    : actual;
}

function bindSource(
  targetNodeId: string,
  source: DvtSubstraitProjectionSource,
  projection: Projection
): DvtSubstraitProjection {
  const types = new Map(source.fields.map(({ name, dataType }) => [name, dataType]));
  return {
    targetNodeId,
    source,
    outputs: projection.outputs.map((output) => ({
      ...output,
      dataType: sourceTypeLabel(output.dataType, types.get(output.sourceFieldName ?? '')),
    })),
  };
}

function resolveUpstream(
  node: CanonicalNode,
  projection: Projection,
  graph: Graph,
  visited: ReadonlySet<string>
): DvtSubstraitProjection | null {
  if (node.pluginId !== 'dvt' || node.kind !== 'dvt:transform') return null;
  try {
    const authority = readDvtTransformAuthoringAuthority(node);
    if (authority == null) return null;
    const draft = decodeDvtSubstraitProjectionDocument(authority.semanticDocument);
    const inspected = inspectDvtSubstraitProjectionDraft(draft);
    if (!inspected.ok || inspected.projection.targetRelationId !== projection.inputRelationId)
      return null;
    return bindGraphProjection(graph, node, inspected.projection, visited);
  } catch {
    return null;
  }
}

function bindUpstream(
  targetNodeId: string,
  projection: Projection,
  node: CanonicalNode,
  upstream: DvtSubstraitProjection
): DvtSubstraitProjection | null {
  const byId = new Map(upstream.outputs.map((output) => [output.fieldId, output]));
  const inputs = projection.inputFields.map((input) => byId.get(input.fieldId));
  if (inputs.some((input) => input == null)) return null;
  return {
    targetNodeId,
    source: {
      ...upstream.source,
      nodeId: node.id,
      fields: inputs.map((input, index) => ({
        name: input!.name,
        dataType: sourceTypeLabel(projection.inputFields[index]!.dataType, input!.dataType),
        nullable: projection.inputFields[index]!.nullable,
      })),
    },
    outputs: projection.outputs.map((output) => {
      const current = byId.get(output.sourceFieldId ?? '');
      return current == null
        ? output
        : {
            ...output,
            sourceFieldName: current.name,
            dataType: sourceTypeLabel(output.dataType, current.dataType),
          };
    }),
  };
}

function bindGraphProjection(
  graph: Graph,
  target: CanonicalNode,
  projection: Projection,
  visited: ReadonlySet<string>
): DvtSubstraitProjection | null {
  if (visited.has(target.id)) return null;
  const inputs = graphInputs(graph, target);
  if (projection.inputProjection == null) {
    const sources = inputs
      .map((node) => matchingSource(node, projection))
      .filter((source) => source != null);
    return sources.length === 1 ? bindSource(target.id, sources[0]!, projection) : null;
  }
  const nextVisited = new Set([...visited, target.id]);
  const matches = inputs.flatMap((node) => {
    const upstream = resolveUpstream(node, projection, graph, nextVisited);
    const binding = upstream == null ? null : bindUpstream(target.id, projection, node, upstream);
    return binding == null ? [] : [binding];
  });
  return matches.length === 1 ? matches[0]! : null;
}

export function resolveDvtSubstraitProjectionEntry(
  args: ResolveDvtSubstraitProjectionEntryArgs
): DvtSubstraitProjection | null {
  const inspected = inspectDvtSubstraitProjectionDraft(args.draft);
  return inspected.ok
    ? bindGraphProjection(args, args.targetNode, inspected.projection, new Set())
    : null;
}
