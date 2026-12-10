/**
 * Owned concern: render one protected terminal Transform to PostgreSQL and
 * publish its exact SQL bytes through the generic content-addressed store.
 */
import type { IContentAddressedArtifactStore } from '@dvt/artifacts';
import {
  DVT_REJECTIONS,
  createDvtPostgresOutputSchemaDigestV1,
  type DvtOperationalRejection,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';
import { projectDvtPostgresOutputSchemaV1 } from '@dvt/postgres-projection';

import type { DbtModelProducer } from '../ports/dbtModelProducer.js';

import type { DvtTerminalTransformProjectionBinding } from './dvtOperationalWorkloadProjector.js';
import { projectDvtPostgresTransform } from './dvtPostgresTransformProjection.js';
import { resolveDvtWorkloadPublication } from './dvtWorkloadPublication.js';
import { resolveDvtTerminalTransformClosure } from './resolveDvtTerminalTransformClosure.js';

const SQL_MEDIA_TYPE = 'application/sql; charset=utf-8';

export type DvtPostgresTargetProjectionPublishResult =
  | { readonly ok: true; readonly value: DvtTerminalTransformProjectionBinding }
  | ({ readonly ok: false } & DvtOperationalRejection);

export type DvtPostgresTargetProjectionPublishInput = {
  readonly scope: {
    readonly tenantId: string;
    readonly projectId: string;
    readonly environmentId: string;
  };
  readonly draft: WorkspaceGraphAuthoringDraft;
  readonly selectedNodeIds: readonly string[];
  readonly selectedEdgeIds: readonly string[];
  readonly externalProducers?: ReadonlyMap<string, DbtModelProducer>;
};

export class DvtPostgresTargetProjectionPublisher {
  public constructor(
    private readonly deps: {
      readonly artifactStore: Pick<IContentAddressedArtifactStore, 'publish'>;
      readonly locateArtifact: (identity: {
        readonly tenantId: string;
        readonly sha256: string;
      }) => string;
    }
  ) {}

  public async publish(
    input: DvtPostgresTargetProjectionPublishInput
  ): Promise<DvtPostgresTargetProjectionPublishResult> {
    const closure = resolveDvtTerminalTransformClosure(input, input.externalProducers);
    const publication = resolveDvtWorkloadPublication(closure);
    if (!publication.ok) return publication;
    const semanticDocument = closure.semanticDocument;
    const projected = await projectDvtPostgresTransform(closure, undefined, publication);
    const sql = projected.sql;
    const outputSchema = projectDvtPostgresOutputSchemaV1(projected.outputs);
    if (publication.intent !== null && outputSchema === null)
      return { ok: false, ...DVT_REJECTIONS.runSchemaDigestRequired };
    const bytes = Buffer.from(sql, 'utf8');
    const sha256 = sha256Hex(bytes);
    const storageUri = this.deps.locateArtifact({
      tenantId: input.scope.tenantId,
      sha256,
    });
    const expected = { storageUri, sha256, sizeBytes: bytes.byteLength, mediaType: SQL_MEDIA_TYPE };
    const published = await this.deps.artifactStore.publish({
      tenantId: input.scope.tenantId,
      ...expected,
      bytes,
    });
    const fields = ['storageUri', 'sha256', 'sizeBytes', 'mediaType'] as const;
    if (!fields.every((key) => published[key] === expected[key])) {
      throw new Error('Content-addressed artifact receipt does not match published SQL.');
    }

    return {
      ok: true,
      value: {
        outputNodeId: closure.transform.id,
        semanticPlanSha256: semanticDocument.semanticPlan.sha256,
        sourceSchemas: projected.sourceSchemas,
        ...(outputSchema == null
          ? {}
          : { schemaDigestSha256: createDvtPostgresOutputSchemaDigestV1(outputSchema) }),
        connectionRef: closure.connectionRef,
        profileId: closure.profileId,
        artifact: {
          artifactKind: 'compiled-sql',
          sha256: published.sha256,
          storageUri: published.storageUri,
          sizeBytes: published.sizeBytes,
          encoding: 'utf-8',
        },
      },
    };
  }
}
