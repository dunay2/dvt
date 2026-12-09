import { createHmac, timingSafeEqual } from 'node:crypto';

import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import type {
  SourceObjectCatalogRequest,
  SourceObjectCatalogResponse,
  SourceObjectCatalogSchemaSummary,
} from '@dvt/contracts';
import { Client } from 'pg';
import { z } from 'zod';

import type {
  IWarehouseConnectionProbe,
  IWarehouseSourceDataSampleProbe,
  InspectWarehouseConnectionResult,
  TestWarehouseConnectionResult,
  WarehouseConnectionCatalogEntry,
  WarehouseConnectionProbeTarget,
  WarehouseSourceObjectCatalogProbeTarget,
  WarehouseSourceDataSampleProbeResult,
  WarehouseSourceDataSampleProbeTarget,
} from '../../application/ports/warehouseSourceImport.js';
import {
  SourceObjectNotFoundError,
  UnsupportedWarehouseAdapterError,
  WarehouseSourceDiscoveryFailedError,
} from '../../application/ports/warehouseSourceImport.js';
import { parseRelationalSourceObjectId } from '../postgres/postgresAuthorizedSourceObject.js';
import { postgresSampleTypes } from '../postgres/postgresDataSampleSerialization.js';

import type { PostgresColumnDiscoveryRow } from './postgresCatalogColumns.js';
import { postgresCatalogObjects } from './postgresCatalogObjects.js';
import { queryCatalogPage, queryCatalogRelations } from './postgresCatalogQueries.js';
import {
  parseOptionalNonNegativeInteger,
  type PostgresTableDiscoveryRow,
} from './postgresCatalogRelation.js';
import {
  testWarehouseConnection,
  withProbeConnection,
  withWarehouseClient,
  discoveryError,
  requireProbeCredential,
  isPostgresPermissionError,
} from './postgresWarehouseProbeConnection.js';
import { postgresSampleError, samplePostgresRelation } from './postgresWarehouseSourceSample.js';

type PostgresSchemaSummaryRow = {
  readonly table_catalog: string;
  readonly table_schema: string;
  readonly object_count: number | string;
};

export class WorkspaceWarehouseConnectionProbe
  implements IWarehouseConnectionProbe, IWarehouseSourceDataSampleProbe
{
  public constructor(
    private readonly options: {
      readonly credentialResolver: IPostgresCredentialBindingResolver;
      readonly now: () => Date;
    }
  ) {}

  public async inspectConnection(
    input: WarehouseConnectionProbeTarget
  ): Promise<InspectWarehouseConnectionResult> {
    if (input.type !== 'postgres') {
      return this.failedInspection(
        'unsupported_adapter',
        `Unsupported warehouse adapter: ${input.type}`
      );
    }

    const observedAt = this.checkedAt();
    const sourceObjects = await withProbeConnection(
      this.options.credentialResolver,
      input.credentialRef,
      input.database,
      async (client) => {
        const result = await queryCatalogRelations(client);
        const columns = await loadPostgresCatalogColumnsForRelations(client, result.rows);
        const objects = await postgresCatalogObjects(client, result.rows, columns, {
          observedAt,
          allowExactRowCount: true,
        });
        const databaseUser = result.rows[0]?.database_user?.trim();
        return { ...(databaseUser ? { databaseUser } : {}), sourceObjects: objects };
      }
    );
    if (!sourceObjects.ok) {
      return this.failedInspection(sourceObjects.reason, sourceObjects.message);
    }

    return {
      status: 'passed' as const,
      checkedAt: observedAt,
      ...(sourceObjects.databaseUser === undefined
        ? {}
        : { databaseUser: sourceObjects.databaseUser }),
      sourceObjects: sourceObjects.sourceObjects,
    };
  }

  public async listSourceObjectCatalog(
    input: WarehouseSourceObjectCatalogProbeTarget,
    request: SourceObjectCatalogRequest
  ): Promise<SourceObjectCatalogResponse> {
    if (input.type !== 'postgres') throw new UnsupportedWarehouseAdapterError(input.type);
    const connectionString = await requireProbeCredential(
      this.options.credentialResolver,
      input.credentialRef
    );
    const cursorAuthority = buildCatalogCursorAuthority(input, request, connectionString);
    const client = new Client({ connectionString });
    return withWarehouseClient(client, input.database, () =>
      request.kind === 'schema-list'
        ? loadPostgresSchemaCatalogPage(client, request, cursorAuthority)
        : loadPostgresObjectCatalogPage(client, request, this.checkedAt(), cursorAuthority)
    ).catch((error: unknown) => {
      throw discoveryError(error);
    });
  }

  public async testConnection(
    input: WarehouseConnectionCatalogEntry
  ): Promise<TestWarehouseConnectionResult> {
    return testWarehouseConnection(input, this.options.credentialResolver, this.options.now);
  }

  public async previewSourceObjectRows(
    input: WarehouseSourceDataSampleProbeTarget
  ): Promise<WarehouseSourceDataSampleProbeResult> {
    if (input.type !== 'postgres') {
      throw new UnsupportedWarehouseAdapterError(input.type);
    }
    const locator = parseRelationalSourceObjectId(input.objectId);
    if (locator === null || locator.catalog !== input.database) {
      throw new SourceObjectNotFoundError(input.objectId);
    }
    const connectionString = await requireProbeCredential(
      this.options.credentialResolver,
      input.credentialRef
    );
    const client = new Client({ connectionString, types: postgresSampleTypes });
    return withWarehouseClient(client, input.database, () =>
      samplePostgresRelation(client, input, locator, this.options.now)
    ).catch((error: unknown) => {
      throw postgresSampleError(error);
    });
  }

  private failedInspection(
    reason: 'invalid_credentials' | 'unsupported_adapter' | 'connection_failed',
    message: string
  ): InspectWarehouseConnectionResult {
    return {
      status: 'failed',
      reason,
      message,
      checkedAt: this.checkedAt(),
    };
  }

  private checkedAt(): string {
    return this.options.now().toISOString();
  }
}

type SchemaListRequest = Extract<SourceObjectCatalogRequest, { kind: 'schema-list' }>;
type ObjectPageRequest = Exclude<SourceObjectCatalogRequest, SchemaListRequest>;

async function loadPostgresSchemaCatalogPage(
  client: Pick<Client, 'query'>,
  request: SchemaListRequest,
  cursorAuthority: CatalogCursorAuthority
): Promise<SourceObjectCatalogResponse> {
  const after = request.cursor
    ? (readCatalogCursor(request.cursor, 2, cursorAuthority)[1] ?? '')
    : '';
  const result = await client.query<PostgresSchemaSummaryRow>(
    [
      'select current_database() as table_catalog, namespace.nspname as table_schema, count(*)::bigint as object_count',
      'from pg_class relation join pg_namespace namespace on namespace.oid = relation.relnamespace',
      'where namespace.nspname > $1',
      "and namespace.nspname not in ('pg_catalog', 'information_schema')",
      "and relation.relkind in ('r', 'p', 'v', 'm', 'f')",
      "and has_table_privilege(relation.oid, 'SELECT')",
      'group by table_catalog, table_schema order by table_catalog, table_schema limit $2',
    ].join(' '),
    [after, request.limit + 1]
  );
  const rows = result.rows.slice(0, request.limit);
  const schemas: SourceObjectCatalogSchemaSummary[] = rows.map((row) => {
    const objectCount = parseOptionalNonNegativeInteger(row.object_count);
    if (objectCount === undefined) {
      throw new WarehouseSourceDiscoveryFailedError(
        'connection_failed',
        'Warehouse schema object count is invalid.'
      );
    }
    return { catalog: row.table_catalog, schema: row.table_schema, objectCount };
  });
  const truncated = result.rows.length > request.limit;
  const last = schemas.at(-1);
  return {
    kind: 'schema-list',
    schemas,
    truncated,
    ...(truncated && last
      ? { nextCursor: writeCatalogCursor([last.catalog, last.schema], cursorAuthority) }
      : {}),
  };
}

async function loadPostgresObjectCatalogPage(
  client: Pick<Client, 'query'>,
  request: ObjectPageRequest,
  observedAt: string,
  cursorAuthority: CatalogCursorAuthority
): Promise<SourceObjectCatalogResponse> {
  const cursor = request.cursor
    ? readCatalogCursor(request.cursor, 3, cursorAuthority)
    : ['', '', ''];
  const result = await queryCatalogPage(client, request, cursor);
  const visibleRows = result.rows.slice(0, request.limit);
  const columnRows = await loadPostgresCatalogColumnsForRelations(client, visibleRows);
  const objects = await postgresCatalogObjects(client, visibleRows, columnRows, {
    observedAt,
    allowExactRowCount: false,
  });
  const truncated = result.rows.length > request.limit;
  const last = visibleRows.at(-1);
  return {
    kind: 'object-page',
    objects,
    truncated,
    ...(truncated && last
      ? {
          nextCursor: writeCatalogCursor(
            [last.table_catalog, last.table_schema, last.table_name],
            cursorAuthority
          ),
        }
      : {}),
  };
}

async function loadPostgresCatalogColumnsForRelations(
  client: Pick<Client, 'query'>,
  relations: readonly PostgresTableDiscoveryRow[]
): Promise<readonly PostgresColumnDiscoveryRow[]> {
  if (relations.length === 0) return [];
  try {
    const result = await client.query<PostgresColumnDiscoveryRow>(
      [
        'with selected_relations as (select * from unnest($1::text[], $2::text[], $3::text[]) as selected(table_catalog, table_schema, table_name)),',
        'relation_constraints as (',
        'select constraints.constraint_catalog as table_catalog, constraints.constraint_schema as table_schema, constraints.table_name,',
        'constraints.constraint_name, constraints.constraint_type, array_agg(keys.column_name order by keys.ordinal_position) as column_names',
        'from selected_relations selected join information_schema.table_constraints constraints',
        'on constraints.constraint_catalog = selected.table_catalog and constraints.constraint_schema = selected.table_schema and constraints.table_name = selected.table_name',
        'join information_schema.key_column_usage keys',
        'on keys.constraint_catalog = constraints.constraint_catalog and keys.constraint_schema = constraints.constraint_schema',
        'and keys.constraint_name = constraints.constraint_name and keys.table_schema = constraints.table_schema and keys.table_name = constraints.table_name',
        "where constraints.constraint_type in ('PRIMARY KEY', 'UNIQUE')",
        'group by constraints.constraint_catalog, constraints.constraint_schema, constraints.table_name, constraints.constraint_name, constraints.constraint_type)',
        'select columns.table_catalog, columns.table_schema, columns.table_name, columns.column_name, pg_catalog.format_type(attribute.atttypid, attribute.atttypmod) as data_type, columns.is_nullable,',
        'col_description(relation.oid, attribute.attnum) as column_comment,',
        "coalesce(jsonb_agg(distinct jsonb_build_object('name', constraints.constraint_name, 'kind', case when constraints.constraint_type = 'PRIMARY KEY' then 'primary-key' else 'unique' end, 'columns', constraints.column_names)) filter (where constraints.constraint_name is not null), '[]'::jsonb) as constraints",
        'from selected_relations selected join information_schema.columns columns',
        'on columns.table_catalog = selected.table_catalog and columns.table_schema = selected.table_schema and columns.table_name = selected.table_name',
        'join pg_namespace namespace on namespace.nspname = columns.table_schema',
        'join pg_class relation on relation.relnamespace = namespace.oid and relation.relname = columns.table_name',
        'join pg_attribute attribute on attribute.attrelid = relation.oid and attribute.attname = columns.column_name and attribute.attnum > 0 and not attribute.attisdropped',
        'left join relation_constraints constraints on constraints.table_catalog = columns.table_catalog',
        'and constraints.table_schema = columns.table_schema and constraints.table_name = columns.table_name',
        'and columns.column_name = any(constraints.column_names)',
        'group by columns.table_catalog, columns.table_schema, columns.table_name, columns.ordinal_position, columns.column_name, columns.is_nullable, relation.oid, attribute.attnum, attribute.atttypid, attribute.atttypmod',
        'order by columns.table_catalog, columns.table_schema, columns.table_name, columns.ordinal_position',
      ].join(' '),
      [
        relations.map((row) => row.table_catalog),
        relations.map((row) => row.table_schema),
        relations.map((row) => row.table_name),
      ]
    );
    return result.rows;
  } catch (error) {
    if (isPostgresPermissionError(error)) return [];
    throw error;
  }
}

type CatalogCursorAuthority = Readonly<{ context: string; signingKey: string }>;

function buildCatalogCursorAuthority(
  input: WarehouseSourceObjectCatalogProbeTarget,
  request: SourceObjectCatalogRequest,
  signingKey: string
): CatalogCursorAuthority {
  const filter =
    request.kind === 'schema-list'
      ? null
      : request.kind === 'schema-page'
        ? { catalog: request.catalog, schema: request.schema }
        : { name: request.name };
  return {
    context: JSON.stringify({
      tenantId: input.scope.tenantId,
      projectId: input.scope.projectId,
      environmentId: input.scope.environmentId,
      connectionId: input.connectionId,
      database: input.database,
      kind: request.kind,
      filter,
    }),
    signingKey,
  };
}

function signCatalogCursor(payload: string, signingKey: string): string {
  return createHmac('sha256', signingKey).update(payload, 'utf8').digest('base64url');
}

function writeCatalogCursor(parts: readonly string[], authority: CatalogCursorAuthority): string {
  const payload = Buffer.from(
    JSON.stringify({ context: authority.context, parts }),
    'utf8'
  ).toString('base64url');
  return `${payload}.${signCatalogCursor(payload, authority.signingKey)}`;
}

function readCatalogCursor(
  value: string,
  expectedLength: number,
  authority: CatalogCursorAuthority
): readonly string[] {
  try {
    const [payload, signature] = z
      .tuple([z.string().min(1), z.string().regex(/^[A-Za-z0-9_-]+$/)])
      .parse(value.split('.'));
    const expected = signCatalogCursor(payload, authority.signingKey);
    if (!matchesCatalogSignature(signature, expected)) throw new Error('invalid');
    const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const schema = z.object({
      context: z.literal(authority.context),
      parts: z.array(z.string().min(1)).length(expectedLength),
    });
    return schema.parse(parsed).parts;
  } catch (_error) {
    throw new WarehouseSourceDiscoveryFailedError(
      'connection_failed',
      'Warehouse source catalog cursor is invalid.'
    );
  }
}

function matchesCatalogSignature(signature: string, expected: string): boolean {
  const submitted = Buffer.from(signature, 'ascii');
  const required = Buffer.from(expected, 'ascii');
  return submitted.length === required.length && timingSafeEqual(submitted, required);
}
