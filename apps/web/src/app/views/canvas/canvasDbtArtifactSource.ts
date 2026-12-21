/** Resolve physical and staged source bindings for a generated dbt source() expression. */
import { ConnectedSourceRefSchema, WAREHOUSE_CONNECTION_TYPE } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import { createDbtNodeAuthoringMetadata } from './canvasDbtAuthoringModel';
import { isDbtCompatibleSource } from './canvasDbtRelationCatalog';
import { createDvtNodeAuthoringMetadata } from './canvasDvtAuthoringModel';
import {
  isObjectFilePostgresNode,
  resolveObjectFilePostgresAuthoringMetadata,
} from './objectFilePostgresAuthoringModel';

export type DbtModelArtifactSource = Readonly<{
  sourceName: string;
  schemaName: string;
  tableName: string;
  database?: string;
  identifier?: string;
  schemaBinding?: 'object-file-postgres-scope';
}>;

export type DbtModelOriginProjection = Readonly<{
  nodeId: string;
  nodeName: string;
  sql: string;
  columnNames: readonly string[];
  source?: DbtModelArtifactSource;
}>;

type OriginResult =
  | DbtModelOriginProjection
  | Readonly<{ ok: false; reason: 'origin_metadata_unavailable'; message: string }>;

function sourceProjection(
  origin: CanonicalNode,
  source: DbtModelArtifactSource,
  columnNames: readonly string[] = []
): DbtModelOriginProjection {
  return {
    nodeId: origin.id,
    nodeName: origin.name,
    sql: `{{ source('${source.sourceName}', '${source.tableName}') }}`,
    columnNames,
    source,
  };
}

function projectWarehouseOrigin(origin: CanonicalNode): OriginResult {
  const connectedSourceRef = ConnectedSourceRefSchema.safeParse(
    origin.metadata?.connectedSourceRef
  );
  if (!connectedSourceRef.success || origin.metadata?.sourceObjectId !== undefined) {
    return {
      ok: false,
      reason: 'origin_metadata_unavailable',
      message: `DBT source origin "${origin.name}" does not expose a valid connected source binding.`,
    };
  }
  const provider = connectedSourceRef.data.connectionRef.provider;
  if (!WAREHOUSE_CONNECTION_TYPE.some((supportedProvider) => supportedProvider === provider)) {
    return {
      ok: false,
      reason: 'origin_metadata_unavailable',
      message: `DBT source origin "${origin.name}" uses unsupported connection provider "${provider}".`,
    };
  }

  const metadata = createDvtNodeAuthoringMetadata(origin);
  if (metadata?.kind !== 'source') {
    return {
      ok: false,
      reason: 'origin_metadata_unavailable',
      message: `DBT source origin "${origin.name}" does not expose warehouse source metadata.`,
    };
  }

  return sourceProjection(origin, {
    sourceName: metadata.alias,
    schemaName: metadata.schema,
    tableName: metadata.table,
  });
}

export function projectSourceOrigin(origin: CanonicalNode): OriginResult {
  if (isDbtCompatibleSource(origin)) {
    const { database, identifier, sourceName, schemaName, tableName } =
      createDbtNodeAuthoringMetadata(origin);
    return sourceProjection(origin, {
      sourceName,
      schemaName,
      tableName,
      ...(database ? { database } : {}),
      ...(identifier ? { identifier } : {}),
    });
  }
  if (!isObjectFilePostgresNode(origin)) return projectWarehouseOrigin(origin);
  const metadata = resolveObjectFilePostgresAuthoringMetadata(origin);
  if (metadata == null)
    return {
      ok: false,
      reason: 'origin_metadata_unavailable',
      message: `DBT source origin "${origin.name}" has incomplete object-file staging metadata.`,
    };
  const { schema, relation } = metadata.target;
  return sourceProjection(
    origin,
    {
      sourceName: schema,
      schemaName: schema,
      tableName: relation,
      schemaBinding: 'object-file-postgres-scope',
    },
    metadata.columns.map((column) => column.targetColumn)
  );
}
