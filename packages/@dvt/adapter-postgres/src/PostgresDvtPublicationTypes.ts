/**
 * Owned concern: define the stable PostgreSQL publication port and failure vocabulary.
 * @baseline ADR-0003: Execution Model
 * @decision Keep provider publication inputs and outcomes outside Engine contracts.
 * @consequence Runtime plugins depend on one bounded PostgreSQL capability.
 * @version 1.0.0
 */
import {
  dvtPostgresTargetKey,
  type DvtOperationalRunWorkloadV1,
  type DvtPostgresRelationTargetV1,
} from '@dvt/contracts';

export const POSTGRES_DVT_PUBLICATION_ERROR_CODE = {
  staleSource: 'STALE_PUBLICATION_SOURCE',
  stale: 'STALE_PUBLICATION',
  unmanaged: 'UNMANAGED_PUBLICATION_TARGET',
  schemaMismatch: 'PUBLICATION_SCHEMA_MISMATCH',
  sourceSchemaMismatch: 'PUBLICATION_SOURCE_SCHEMA_MISMATCH',
  permissionDenied: 'PUBLICATION_PERMISSION_DENIED',
} as const;

export type PostgresDvtPublicationErrorCode =
  (typeof POSTGRES_DVT_PUBLICATION_ERROR_CODE)[keyof typeof POSTGRES_DVT_PUBLICATION_ERROR_CODE];

export class PostgresDvtPublicationRejectedError extends Error {
  public constructor(
    readonly code: PostgresDvtPublicationErrorCode,
    message: string = code
  ) {
    super(message);
    this.name = 'PostgresDvtPublicationRejectedError';
  }
}

export interface PostgresDvtStableTablePublishInput {
  readonly sql: string;
  readonly target: DvtPostgresRelationTargetV1;
  readonly expectedSchemaDigestSha256: string;
  readonly sourceSchemas: DvtOperationalRunWorkloadV1['targetProjection']['sourceSchemas'];
  readonly sourcePublications: readonly Readonly<{
    schema: string;
    relation: string;
    publicationToken: string;
  }>[];
  readonly publicationToken: string;
  readonly expectedPredecessorToken: string | null;
  readonly signal?: globalThis.AbortSignal;
}

export function assertPublicationInput(input: PostgresDvtStableTablePublishInput): void {
  if (!Array.isArray(input.sourceSchemas)) throw new Error('DVT_SOURCE_SCHEMA_EVIDENCE_REQUIRED');
  assertPublishedInputs(input);
  if (input.sql.trim().length === 0) throw new Error('DVT_PROJECTION_SQL_EMPTY');
  const digests = [input.expectedSchemaDigestSha256, input.publicationToken];
  if (input.expectedPredecessorToken !== null) digests.push(input.expectedPredecessorToken);
  if (!digests.every((digest) => /^[0-9a-f]{64}$/u.test(digest))) {
    throw new Error('DVT_PUBLICATION_IDENTITY_INVALID');
  }
}

function assertPublishedInputs(input: PostgresDvtStableTablePublishInput): void {
  if (!Array.isArray(input.sourcePublications)) throw new Error('DVT_PUBLICATION_SOURCES_REQUIRED');
  const schemas = new Set(
    input.sourceSchemas.map(({ schema, table }) =>
      dvtPostgresTargetKey({ schema, relation: table })
    )
  );
  schemas.delete(dvtPostgresTargetKey(input.target));
  for (const source of input.sourcePublications) {
    if (
      !schemas.delete(dvtPostgresTargetKey(source)) ||
      !/^[0-9a-f]{64}$/u.test(source.publicationToken)
    ) {
      throw new Error('DVT_PUBLICATION_SOURCE_INVALID');
    }
  }
}

export interface PostgresDvtStableTablePublishResult {
  readonly targetSchema: string;
  readonly targetRelation: string;
  readonly rowsWritten: number;
  readonly rowsInTarget: number;
  readonly publicationToken: string;
  readonly predecessorToken: string | null;
  readonly publicationOutcome: 'created' | 'replaced' | 'verified-existing';
}
