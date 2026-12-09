import type { ReadRel } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import type { IContentAddressedArtifactStore } from '@dvt/artifacts';
import {
  ConnectedSourceRefSchema,
  DVT_REJECTIONS,
  createDvtPostgresOutputSchemaDigestV1,
  decodeDvtSubstraitPlanV1,
  DvtTransformAuthoringAuthorityV1Schema,
  encodeDvtSubstraitPlanV1,
} from '@dvt/contracts';
import { sha256Hex } from '@dvt/crypto';
import { projectDvtPostgresOutputSchemaV1 } from '@dvt/postgres-projection';
import { indexSubstraitRelations, type SubstraitDocument } from '@dvt/substrait-analysis';
import { describe, expect, it, vi, type Mock } from 'vitest';

import {
  DvtPostgresTargetProjectionPublisher,
  type DvtPostgresTargetProjectionPublishInput,
} from '../../../src/application/services/dvtPostgresTargetProjectionPublisher.js';
import { buildDvtTerminalTransformPreviewDraft } from '../../fixtures/workspaceGraphDraftFixture.js';

function fixtureRead(document: SubstraitDocument): ReadRel {
  const analysis = indexSubstraitRelations(document);
  if (!analysis.ok) throw analysis.error;
  for (const { relation } of analysis.index.relations.values()) {
    if (relation.relType.case === 'read') return relation.relType.value;
  }
  throw new Error('Expected connected-field fixture.');
}

function input(typed: boolean): DvtPostgresTargetProjectionPublishInput {
  const draft = buildDvtTerminalTransformPreviewDraft();
  const transform = draft.nodes[1]!;
  const authority = DvtTransformAuthoringAuthorityV1Schema.parse(
    transform.metadata!.transformAuthoring
  );
  const document = authority.semanticDocument;
  if (typed) {
    const plan = decodeDvtSubstraitPlanV1(document);
    fixtureRead({ plan, sidecar: document.sidecar }).baseSchema!.struct!.types[0]!.kind = {
      case: 'i64',
      value: {
        $typeName: 'substrait.Type.I64',
        nullability: Type_Nullability.NULLABLE,
        typeVariationReference: 0,
      },
    };
    document.semanticPlan = encodeDvtSubstraitPlanV1(plan);
    document.sidecar.semanticPlanSha256 = document.semanticPlan.sha256;
  }
  transform.metadata!.transformAuthoring = authority;
  return {
    scope: { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'environment-a' },
    draft,
    selectedNodeIds: draft.nodeIds,
    selectedEdgeIds: draft.edges.map((edge) => edge.id),
  };
}

function harness(): {
  publisher: DvtPostgresTargetProjectionPublisher;
  publish: Mock<Pick<IContentAddressedArtifactStore, 'publish'>['publish']>;
} {
  const publish = vi.fn<Pick<IContentAddressedArtifactStore, 'publish'>['publish']>(
    async (request) => ({ ...request, disposition: 'created' })
  );
  const publisher = new DvtPostgresTargetProjectionPublisher({
    artifactStore: { publish },
    locateArtifact: ({ sha256 }) => 's3://artifacts/tenants/tenant-a/' + sha256,
  });
  return { publisher, publish };
}

describe('DvtPostgresTargetProjectionPublisher with canonical documents', () => {
  it.each([false, true])(
    'admits configured publication only with a verified schema (typed: %s)',
    async (typed) => {
      const request = input(typed);
      const connectionRef = ConnectedSourceRefSchema.parse(
        request.draft.nodes[0]!.metadata!.connectedSourceRef
      ).connectionRef;
      request.draft.nodes[1]!.metadata!.config = {
        materialized: 'table',
        resultTarget: {
          schemaVersion: 'dvt-transform-result-target.v1',
          connectionRef,
          schema: 'analytics',
          relation: 'orders_result',
        },
      };
      const { publisher, publish } = harness();
      const result = await publisher.publish(request);
      if (typed) {
        expect(result).toMatchObject({
          ok: true,
          value: {
            schemaDigestSha256: expect.any(String),
            sourceSchemas: [
              expect.objectContaining({ columns: [{ name: 'order_id', postgresType: 'bigint' }] }),
            ],
          },
        });
        expect(publish).toHaveBeenCalledOnce();
      } else {
        expect(result).toEqual({ ok: false, ...DVT_REJECTIONS.runSchemaDigestRequired });
        expect(publish).not.toHaveBeenCalled();
      }
    }
  );

  it('publishes exact projected bytes and fingerprints the semantic output schema', async () => {
    const request = input(true);
    const { publisher, publish } = harness();
    const result = await publisher.publish(request);
    if (!result.ok) throw new Error(result.cause);
    const binding = result.value;
    expect(publish).toHaveBeenCalledOnce();
    const artifact = publish.mock.calls[0]![0];
    const schema = projectDvtPostgresOutputSchemaV1([
      { name: 'order_id', dataType: 'i64', outputOrdinal: 0, nullable: true },
    ])!;
    expect(artifact.bytes.byteLength).toBeGreaterThan(0);
    expect(artifact).toMatchObject({
      tenantId: 'tenant-a',
      sha256: sha256Hex(artifact.bytes),
      sizeBytes: artifact.bytes.byteLength,
      mediaType: 'application/sql; charset=utf-8',
    });
    expect(binding.outputNodeId).toBe(request.draft.nodes[1]!.id);
    expect(binding.schemaDigestSha256).toBe(createDvtPostgresOutputSchemaDigestV1(schema));
    expect(binding.artifact).toMatchObject({
      sha256: artifact.sha256,
      storageUri: artifact.storageUri,
      sizeBytes: artifact.sizeBytes,
    });
  });

  it('preserves SQL publication for an explicitly unbound semantic type without inventing a fingerprint', async () => {
    const { publisher, publish } = harness();
    const result = await publisher.publish(input(false));
    if (!result.ok) throw new Error(result.cause);
    expect(result.value.schemaDigestSha256).toBeUndefined();
    expect(publish).toHaveBeenCalledOnce();
  });

  it.each(['closed gate', 'foreign source'] as const)(
    'rejects %s before artifact publication',
    async (corruption) => {
      const request = input(true);
      if (corruption === 'closed gate')
        request.draft.edges[0]!.metadata = { executionGate: 'closed' };
      else
        request.draft.nodes[0]!.metadata!.connectedSourceRef = {
          schemaVersion: 'connected-source-ref.v1',
          sourceObjectId: 'foreign',
          connectionRef: {
            schemaVersion: 'connection-ref.v1',
            connectionId: 'local-postgres-proof',
            provider: 'postgres',
          },
        };
      const { publisher, publish } = harness();
      await expect(publisher.publish(request)).rejects.toThrow();
      expect(publish).not.toHaveBeenCalled();
    }
  );
});
