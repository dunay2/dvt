/** Render one authorized Substrait relation without selecting a reader by tree shape. */
import {
  readDvtInputBindings,
  type ConnectedSourceRef,
  type DvtOperationalRunWorkloadV1,
} from '@dvt/contracts';
import {
  projectSubstraitProducerGraph,
  type DvtPostgresOrderKey,
  type PostgresAstNode,
} from '@dvt/postgres-projection';

import {
  requireDvtProjectedSourceCoverage,
  sameConnectedSource,
  verifiedSourceLocator,
} from './dvtSourceCoverage.js';
import { dvtSourcePublication } from './dvtSourcePublication.js';
import { resolveDvtWorkloadPublication } from './dvtWorkloadPublication.js';
import type { DvtTerminalTransformClosure } from './resolveDvtTerminalTransformClosure.js';

export type DvtPostgresTransformProjection = Readonly<{
  sql: string;
  ast: PostgresAstNode;
  orderBy: readonly DvtPostgresOrderKey[] | null;
  sourceRefs: readonly ConnectedSourceRef[];
  sourceSchemas: DvtOperationalRunWorkloadV1['targetProjection']['sourceSchemas'];
  outputs: readonly Readonly<{
    name: string;
    dataType: string;
    postgresType?: string | null;
    outputOrdinal: number;
    nullable?: boolean;
  }>[];
}>;

export async function projectDvtPostgresTransform(
  closure: DvtTerminalTransformClosure,
  relationId?: string,
  resolvedPublication?: ReturnType<typeof resolveDvtWorkloadPublication>
): Promise<DvtPostgresTransformProjection> {
  const publication = resolvedPublication ?? resolveDvtWorkloadPublication(closure);
  const result = await projectSubstraitProducerGraph({
    targetId: closure.transform.id,
    materializeOutput: relationId === undefined && publication.ok && publication.intent !== null,
    documents: closure.documents,
    literalConnections: closure.literalConnections ?? new Map(),
    externalProducers: closure.externalProducers,
    externalProjections: new Map(
      [...closure.externalProducers].map(([id, producer]) => [id, producer.projection])
    ),
    ...physicalSourceInputs(closure.sources),
    edges: closure.edges.map((edge) => {
      const inputBindings = readDvtInputBindings(edge);
      return { ...edge, ...(inputBindings == null ? {} : { inputBindings }) };
    }),
    ...(relationId == null ? {} : { relationId }),
  });
  const requireAllSources = relationId === undefined && !closure.preview;
  const expectedInputs = requireAllSources ? closure.sources.length : 0;
  if (result.projection.inputs.length + expectedInputs > 0)
    requireDvtProjectedSourceCoverage(result.projection.inputs, closure.sources, requireAllSources);
  return {
    sql: result.sql,
    ast: result.ast,
    orderBy: result.orderBy,
    sourceRefs: result.projection.inputs
      .map((input) => input.sourceRef)
      .filter(
        (ref, index, refs) => refs.findIndex((other) => sameConnectedSource(ref, other)) === index
      ),
    sourceSchemas: result.projection.inputs.map(({ schema, table, columns }) => ({
      schema,
      table,
      columns: [...columns],
    })),
    outputs: result.projection.outputs,
  };
}

function physicalSourceInputs(sources: DvtTerminalTransformClosure['sources']) {
  return {
    sources: new Map(sources.map(({ node, ref }) => [node.id, ref])),
    resolvePhysicalSource: (ref: ConnectedSourceRef) => verifiedSourceLocator(sources, ref),
    sourcePublications: new Map(
      sources.flatMap(({ node }) => {
        const fields = dvtSourcePublication(node);
        return fields == null ? [] : [[node.id, fields] as const];
      })
    ),
  };
}
