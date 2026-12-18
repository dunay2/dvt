import type { IContentAddressedArtifactStore } from '@dvt/artifacts';
import {
  ConnectedSourceRefSchema,
  DvtOperationalWorkloadContractV1,
  type DvtOperationalWorkloadV1,
  type GenericGraphSourceV1,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { vi, type Mock } from 'vitest';

import {
  DvtOperationalWorkloadProjector,
  type DvtTerminalTransformProjectionBinding,
} from '../../src/application/services/dvtOperationalWorkloadProjector.js';
import {
  DvtPostgresTargetProjectionPublisher,
  type DvtPostgresTargetProjectionPublishInput,
} from '../../src/application/services/dvtPostgresTargetProjectionPublisher.js';

type PublishedWorkload = {
  binding: DvtTerminalTransformProjectionBinding;
  graph: GenericGraphSourceV1;
  workload: DvtOperationalWorkloadV1;
};

function configurePublishedResult(draft: WorkspaceGraphAuthoringDraft): void {
  const connectionRef = ConnectedSourceRefSchema.parse(
    draft.nodes.find((node) => node.metadata?.['connectedSourceRef'])?.metadata?.[
      'connectedSourceRef'
    ]
  ).connectionRef;
  const transform = draft.nodes.at(-1)!;
  transform.metadata = {
    ...transform.metadata,
    config: {
      materialized: 'table',
      resultTarget: {
        schemaVersion: 'dvt-transform-result-target.v1',
        connectionRef,
        schema: 'analytics',
        relation: 'result',
      },
    },
  };
}

export function publicationHarness(
  source: WorkspaceGraphAuthoringDraft,
  run = false,
  selection?: Readonly<{ nodeIds: readonly string[]; edgeIds: readonly string[] }>
): {
  input: DvtPostgresTargetProjectionPublishInput;
  publisher: DvtPostgresTargetProjectionPublisher;
  publish: Mock<IContentAddressedArtifactStore['publish']>;
  execute: () => Promise<PublishedWorkload>;
} {
  const draft = globalThis.structuredClone(source);
  if (run) configurePublishedResult(draft);
  const publish = vi.fn<Pick<IContentAddressedArtifactStore, 'publish'>['publish']>(
    async (request) => ({ ...request, disposition: 'created' })
  );
  const publisher = new DvtPostgresTargetProjectionPublisher({
    artifactStore: { publish },
    locateArtifact: ({ sha256 }) => 's3://artifacts/tenants/tenant-a/' + sha256,
  });
  const selected = selection ?? {
    nodeIds: draft.nodeIds,
    edgeIds: draft.edges.map((edge) => edge.id),
  };
  const input = {
    scope: { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' },
    draft,
    selectedNodeIds: selected.nodeIds,
    selectedEdgeIds: selected.edgeIds,
  };
  async function execute(): Promise<PublishedWorkload> {
    const published = await publisher.publish(input);
    if (!published.ok) throw new Error(published.cause);
    const binding = published.value;
    const result = new DvtOperationalWorkloadProjector().project({
      ...input,
      draftRevision: 'revision-1',
      canvasId: draft.canvas.id!,
      targetProjection: binding,
    });
    if (!result.ok) throw new Error(result.cause);
    return {
      binding,
      graph: result.graphSource,
      workload: DvtOperationalWorkloadContractV1.schema.parse(
        result.graphSource.nodes[0]?.stepTypeConfig
      ),
    };
  }
  return { input, publisher, publish, execute };
}
