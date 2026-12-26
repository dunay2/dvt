/**
 * Owned concern: inspect and validate PostgreSQL publication metadata and schema identity.
 * @baseline ADR-0003: Execution Model
 * @decision Derive CAS lock keys and schema fingerprints from provider-native metadata.
 * @consequence Publication rejects ownership, ACL and metadata drift before target mutation.
 * @version 1.0.0
 */
import { createHash } from 'node:crypto';

import {
  DvtPostgresOutputSchemaV1Schema,
  createDvtPostgresOutputSchemaDigestV1,
  type DvtPostgresOutputSchemaV1,
} from '@dvt/contracts';
import type { PoolClient } from 'pg';

import { parsePostgresDvtPublicationMarker } from './PostgresDvtPublicationMarker.js';
import {
  ACQUIRE_PUBLICATION_LOCK_SQL,
  CURRENT_DATABASE_SQL,
  RELATION_COLUMNS_SQL,
  SOURCE_COLUMN_MISMATCH_SQL,
  TARGET_METADATA_SQL,
  TEMP_RELATION_COLUMNS_SQL,
  lockTargetSql,
  publicationSourceLockSql,
} from './PostgresDvtPublicationSql.js';
import {
  POSTGRES_DVT_PUBLICATION_ERROR_CODE,
  PostgresDvtPublicationRejectedError,
  type PostgresDvtStableTablePublishInput,
} from './PostgresDvtPublicationTypes.js';

export type PostgresDvtTargetMetadata = {
  readonly oid: string;
  readonly relationKind: string;
  readonly owner: string;
  readonly currentRole: string;
  readonly marker: string | null;
  readonly hasExternalWriteGrant: boolean;
  readonly hasMetadataDrift: boolean;
};

export async function readPostgresDvtTargetMetadata(
  client: PoolClient,
  schema: string,
  relation: string
): Promise<PostgresDvtTargetMetadata | null> {
  const result = await client.query<PostgresDvtTargetMetadata>(TARGET_METADATA_SQL, [
    schema,
    relation,
  ]);
  return result.rows[0] ?? null;
}

export async function publishedTargetConfirmed(
  client: PoolClient,
  input: PostgresDvtStableTablePublishInput
): Promise<boolean> {
  if (!input.sourcePublications.length) return false;
  const { schema, relation } = input.target;
  const observed = await readPostgresDvtTargetMetadata(client, schema, relation);
  if (parsePostgresDvtPublicationMarker(observed?.marker ?? null)?.token !== input.publicationToken)
    return false;
  const target = await lockPublicationTarget(client, input.target);
  const marker = await verifiedMarker(client, target, input);
  if (marker?.token !== input.publicationToken) reject('stale');
  return true;
}

export async function verifiedMarker(
  client: PoolClient,
  target: PostgresDvtTargetMetadata | null,
  input: PostgresDvtStableTablePublishInput
): ReturnType<typeof validatePostgresDvtTarget> {
  return validatePostgresDvtTarget(client, target, {
    schema: input.target.schema,
    relation: input.target.relation,
    schemaDigestSha256: input.expectedSchemaDigestSha256,
  });
}

export async function lockPublicationTarget(
  client: PoolClient,
  destination: PostgresDvtStableTablePublishInput['target']
): Promise<PostgresDvtTargetMetadata | null> {
  const databaseResult = await client.query<{ readonly database: string }>(CURRENT_DATABASE_SQL);
  const database = databaseResult.rows[0]?.database;
  if (database === undefined) throw new Error('POSTGRES_DATABASE_IDENTITY_UNAVAILABLE');
  const [key1, key2] = derivePostgresDvtAdvisoryKeys(
    database,
    destination.schema,
    destination.relation
  );
  await client.query(ACQUIRE_PUBLICATION_LOCK_SQL, [key1, key2]);

  let target = await readPostgresDvtTargetMetadata(
    client,
    destination.schema,
    destination.relation
  );
  if (target !== null) {
    if (target.relationKind !== 'r') reject('unmanaged');
    await client.query(lockTargetSql(destination));
    target = await readPostgresDvtTargetMetadata(client, destination.schema, destination.relation);
  }
  return target;
}

export async function readPostgresDvtCandidateSchema(
  client: PoolClient,
  candidate: string
): Promise<DvtPostgresOutputSchemaV1> {
  const result = await client.query<ColumnRow>(TEMP_RELATION_COLUMNS_SQL, [candidate]);
  return parseColumns(result.rows);
}

async function verifyPublishedInputs(
  client: PoolClient,
  inputs: PostgresDvtStableTablePublishInput['sourcePublications']
): Promise<void> {
  if (!inputs.length) return;
  try {
    await client.query(publicationSourceLockSql(inputs, 'SHARE'));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '42P01') reject('staleSource');
    throw error;
  }
  for (const input of inputs) {
    const target = await readPostgresDvtTargetMetadata(client, input.schema, input.relation);
    const marker = parsePostgresDvtPublicationMarker(target?.marker ?? null);
    if (!target || marker?.token !== input.publicationToken || target.relationKind !== 'r') {
      reject('staleSource');
    }
    await validatePostgresDvtTarget(client, target, {
      ...input,
      schemaDigestSha256: marker.schemaDigestSha256,
    });
  }
}

export async function verifyPostgresDvtSourceSchemas(
  client: PoolClient,
  input: PostgresDvtStableTablePublishInput
): Promise<void> {
  const sources = input.sourceSchemas;
  await verifyPublishedInputs(client, input.sourcePublications);
  if (sources.length === 0) return;
  const relations = sources.map(({ schema, table }) => ({ schema, relation: table }));
  // ACCESS SHARE conflicts with schema replacement and is held until the CTAS transaction ends.
  await client.query(publicationSourceLockSql(relations, 'ACCESS SHARE'));
  const fields = sources.flatMap(({ schema, table, columns }) =>
    columns.map(({ name, postgresType }) => ({
      schema,
      relation: table,
      name,
      expected: postgresType,
    }))
  );
  const { rows } = await client.query<SourceColumnMismatch>(SOURCE_COLUMN_MISMATCH_SQL, [
    JSON.stringify(fields),
  ]);
  const mismatch = rows[0];
  if (mismatch === undefined) return;
  const { schema, relation, name, expected, actual } = mismatch;
  throw new PostgresDvtPublicationRejectedError(
    POSTGRES_DVT_PUBLICATION_ERROR_CODE.sourceSchemaMismatch,
    `${schema}.${relation}.${name}: expected ${expected}, found ${actual ?? 'missing column'}.`
  );
}

type SourceColumnMismatch = Readonly<{
  schema: string;
  relation: string;
  name: string;
  expected: string;
  actual: string | null;
}>;

export async function readPostgresDvtTargetSchemaDigest(
  client: PoolClient,
  schema: string,
  relation: string
): Promise<string> {
  const result = await client.query<ColumnRow>(RELATION_COLUMNS_SQL, [schema, relation]);
  return createDvtPostgresOutputSchemaDigestV1(parseColumns(result.rows));
}

export async function validatePostgresDvtTarget(
  client: PoolClient,
  target: PostgresDvtTargetMetadata | null,
  input: { readonly schema: string; readonly relation: string; readonly schemaDigestSha256: string }
): Promise<ReturnType<typeof parsePostgresDvtPublicationMarker>> {
  if (target === null) return null;
  if (target.owner !== target.currentRole) reject('permissionDenied');
  if (target.hasExternalWriteGrant) reject('unmanaged');
  if (target.hasMetadataDrift) reject('schemaMismatch');
  const marker = parsePostgresDvtPublicationMarker(target.marker);
  if (marker === null) reject('unmanaged');
  const actualDigest = await readPostgresDvtTargetSchemaDigest(
    client,
    input.schema,
    input.relation
  );
  if (
    marker.schemaDigestSha256 !== input.schemaDigestSha256 ||
    actualDigest !== input.schemaDigestSha256
  ) {
    reject('schemaMismatch');
  }
  return marker;
}

export function derivePostgresDvtAdvisoryKeys(
  database: string,
  schema: string,
  relation: string
): readonly [number, number] {
  const digest = createHash('sha256').update(`${database}\0${schema}\0${relation}`).digest();
  return [digest.readInt32BE(0), digest.readInt32BE(4)];
}

type ColumnRow = {
  readonly ordinal: number;
  readonly name: string;
  readonly postgresType: string;
  readonly nullable: boolean;
  readonly defaultExpression: string | null;
  readonly generatedExpression: string | null;
  readonly collation: string | null;
};

function parseColumns(rows: readonly ColumnRow[]): DvtPostgresOutputSchemaV1 {
  return DvtPostgresOutputSchemaV1Schema.parse({
    schemaVersion: 'dvt-postgres-output-schema.v1',
    columns: rows,
    constraints: [],
    indexes: [],
  });
}

function reject(key: keyof typeof POSTGRES_DVT_PUBLICATION_ERROR_CODE): never {
  throw new PostgresDvtPublicationRejectedError(POSTGRES_DVT_PUBLICATION_ERROR_CODE[key]);
}
