/**
 * Owned concern: publish one verified DVT projection into one stable PostgreSQL table.
 * @baseline ADR-0003: Execution Model
 * @baseline ADR-0066: PostgreSQL Stable-Table Publication
 * @decision ADR-0066: Build a candidate before a target-scoped CAS transaction and preserve the target object.
 * @consequence Late runs, unmanaged collisions and schema drift fail without replacing the table.
 * @version 1.0.0
 */
import { createDvtPostgresOutputSchemaDigestV1 } from '@dvt/contracts';
import type { PoolClient } from 'pg';

import { PostgresAdapterClientSession } from './PostgresAdapterClientSession.js';
import { renderPostgresDvtPublicationMarker } from './PostgresDvtPublicationMarker.js';
import {
  derivePostgresDvtAdvisoryKeys,
  readPostgresDvtCandidateSchema,
  readPostgresDvtTargetMetadata,
  validatePostgresDvtTarget,
  verifyPostgresDvtSourceSchemas,
  type PostgresDvtTargetMetadata,
} from './PostgresDvtPublicationMetadata.js';
import {
  ACQUIRE_PUBLICATION_LOCK_SQL,
  CURRENT_DATABASE_SQL,
  commentTargetSql,
  countRelationSql,
  createCandidateSql,
  createTargetSql,
  deleteTargetSql,
  insertTargetSql,
  lockTargetSql,
} from './PostgresDvtPublicationSql.js';
import {
  POSTGRES_DVT_PUBLICATION_ERROR_CODE,
  PostgresDvtPublicationRejectedError,
  type PostgresDvtStableTablePublishInput,
  type PostgresDvtStableTablePublishResult,
} from './PostgresDvtPublicationTypes.js';

export class PostgresDvtStableTablePublisher {
  public constructor(private readonly session: PostgresAdapterClientSession) {}

  public async publish(
    input: PostgresDvtStableTablePublishInput
  ): Promise<PostgresDvtStableTablePublishResult> {
    assertInput(input);
    try {
      return await this.session.withTransaction((client) =>
        this.publishInTransaction(client, input)
      );
    } catch (error) {
      if (isPostgresPermissionError(error)) {
        throw new PostgresDvtPublicationRejectedError(
          POSTGRES_DVT_PUBLICATION_ERROR_CODE.permissionDenied
        );
      }
      throw error;
    }
  }

  private async publishInTransaction(
    client: PoolClient,
    input: PostgresDvtStableTablePublishInput
  ): Promise<PostgresDvtStableTablePublishResult> {
    assertNotAborted(input.signal);
    await verifyPostgresDvtSourceSchemas(client, input);
    const candidate = `dvt_candidate_${input.publicationToken.slice(0, 16)}`;
    await client.query(createCandidateSql({ candidate, projectionSql: input.sql }));
    const candidateSchema = await readPostgresDvtCandidateSchema(client, candidate);
    const candidateDigest = createDvtPostgresOutputSchemaDigestV1(candidateSchema);
    if (candidateDigest !== input.expectedSchemaDigestSha256) reject('schemaMismatch');
    const rowsWritten = await countRows(
      client,
      countRelationSql({ schema: 'pg_temp', relation: candidate })
    );
    assertNotAborted(input.signal);

    const target = await lockPublicationTarget(client, input.target);
    return this.publishCandidate(
      client,
      input,
      candidate,
      candidateSchema.columns,
      rowsWritten,
      target
    );
  }

  private async publishCandidate(
    client: PoolClient,
    input: PostgresDvtStableTablePublishInput,
    candidate: string,
    columns: readonly { readonly name: string }[],
    rowsWritten: number,
    target: PostgresDvtTargetMetadata | null
  ): Promise<PostgresDvtStableTablePublishResult> {
    const currentMarker = await validatePostgresDvtTarget(client, target, {
      schema: input.target.schema,
      relation: input.target.relation,
      schemaDigestSha256: input.expectedSchemaDigestSha256,
    });
    if (currentMarker?.token === input.publicationToken) {
      return result(
        input,
        await countRows(client, countRelationSql(input.target)),
        currentMarker.token,
        'verified-existing'
      );
    }
    if ((currentMarker?.token ?? null) !== input.expectedPredecessorToken) reject('stale');

    const outcome = target === null ? 'created' : 'replaced';
    if (target === null) {
      await client.query(createTargetSql(input.target, candidate));
    } else {
      await client.query(deleteTargetSql(input.target));
    }
    await client.query(
      insertTargetSql(
        input.target,
        candidate,
        columns.map((column) => column.name)
      )
    );
    await client.query(
      commentTargetSql(
        input.target,
        renderPostgresDvtPublicationMarker({
          token: input.publicationToken,
          schemaDigestSha256: input.expectedSchemaDigestSha256,
        })
      )
    );
    return result(input, rowsWritten, currentMarker?.token ?? null, outcome);
  }
}

function result(
  input: PostgresDvtStableTablePublishInput,
  rowsInTarget: number,
  predecessorToken: string | null,
  publicationOutcome: PostgresDvtStableTablePublishResult['publicationOutcome']
): PostgresDvtStableTablePublishResult {
  return {
    targetSchema: input.target.schema,
    targetRelation: input.target.relation,
    rowsInTarget,
    rowsWritten: publicationOutcome === 'verified-existing' ? 0 : rowsInTarget,
    publicationToken: input.publicationToken,
    predecessorToken,
    publicationOutcome,
  };
}

async function countRows(client: PoolClient, sql: string): Promise<number> {
  const count = Number((await client.query<{ readonly count: string }>(sql)).rows[0]?.count);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('POSTGRES_ROW_COUNT_INVALID');
  return count;
}

function reject(key: keyof typeof POSTGRES_DVT_PUBLICATION_ERROR_CODE): never {
  throw new PostgresDvtPublicationRejectedError(POSTGRES_DVT_PUBLICATION_ERROR_CODE[key]);
}

async function lockPublicationTarget(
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

function assertInput(input: PostgresDvtStableTablePublishInput): void {
  if (!Array.isArray(input.sourceSchemas)) throw new Error('DVT_SOURCE_SCHEMA_EVIDENCE_REQUIRED');
  if (input.sql.trim().length === 0) throw new Error('DVT_PROJECTION_SQL_EMPTY');
  const digests = [input.expectedSchemaDigestSha256, input.publicationToken];
  if (input.expectedPredecessorToken !== null) digests.push(input.expectedPredecessorToken);
  if (!digests.every((digest) => /^[0-9a-f]{64}$/u.test(digest))) {
    throw new Error('DVT_PUBLICATION_IDENTITY_INVALID');
  }
}

function assertNotAborted(signal: globalThis.AbortSignal | undefined): void {
  if (signal?.aborted === true) throw signal.reason ?? new Error('DVT publication cancelled.');
}

function isPostgresPermissionError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '42501';
}
