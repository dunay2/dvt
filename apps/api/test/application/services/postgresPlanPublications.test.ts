import {
  ConnectedSourceRefSchema,
  DvtOperationalRunWorkloadV1Schema,
  parseExecutionSelection,
  WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
  type WorkspaceGraphAuthoringDraft,
} from '@dvt/contracts';
import { PlannerFacade } from '@dvt/planner';
import { describe, expect, it, vi } from 'vitest';

import { DvtOperationalWorkloadProjector } from '../../../src/application/services/dvtOperationalWorkloadProjector.js';
import { publicationTopology } from '../../../src/application/services/postgres/postgresPublicationTopology.js';
import { ResolveAuthorizedDvtPreviewSelectionService } from '../../../src/application/services/resolveAuthorizedDvtPreviewSelection.js';
import { ResolveAuthorizedExecutableSubgraphService } from '../../../src/application/services/resolveAuthorizedExecutableSubgraph.js';
import {
  dependentDraft,
  instanceDraft,
  sharedDraft,
} from '../../fixtures/dvtInstancePublicationDraft.js';
import { publicationHarness } from '../../fixtures/dvtProjectionPublicationHarness.js';
import { buildDvtPreviewIntegrationContext } from '../../integration/dvtProtectedPreview.integration.fixtures.js';

class Selection {
  readonly scope = { tenantId: 'tenant-a', projectId: 'project-a', environmentId: 'env-a' };
  readonly planner = new PlannerFacade();
  readonly read = vi.fn(async () => ({
    scope: this.scope,
    schemaVersion: WORKSPACE_GRAPH_DRAFT_ACTIVE_SCHEMA_VERSION,
    revision: 'flow-revision',
    draftPayload: this.draft,
    updatedAt: '2026-12-23T00:00:00.000Z',
  }));
  constructor(readonly draft: WorkspaceGraphAuthoringDraft) {}

  async execute(ids: string[]): ReturnType<ResolveAuthorizedDvtPreviewSelectionService['execute']> {
    const graphDraftResolver = new ResolveAuthorizedExecutableSubgraphService({
      planner: this.planner,
      workspaceGraphDraftStore: {
        migrate: vi.fn(),
        close: vi.fn(),
        read: this.read,
        save: vi.fn().mockRejectedValue(new Error('Read-only test')),
      },
    });
    const service = new ResolveAuthorizedDvtPreviewSelectionService({
      graphDraftResolver,
      targetProjectionPublisher: publicationHarness(this.draft).publisher,
      workloadProjector: new DvtOperationalWorkloadProjector(),
    });
    return service.execute(
      {
        selection: parseExecutionSelection({ mode: 'upstream', nodeIds: ids }),
        provenance: { kind: 'dvt-protected-workspace-graph', canvasId: this.draft.canvas.id! },
      },
      buildDvtPreviewIntegrationContext(this.scope)
    );
  }
}

async function example(): Promise<WorkspaceGraphAuthoringDraft> {
  const draft = await sharedDraft();
  return instanceDraft(instanceDraft(draft, 'tf'), 'gc');
}

describe('PostgreSQL Flow projection', () => {
  it('requires the visible instance rather than its hidden publication definition', async () => {
    const draft = await dependentDraft();
    const gc = draft.nodes.find((node) => node.id === 'gc')!;
    const definition = draft.nodes.find((node) => node.id === gc.definitionId)!;
    definition.metadata = { ...definition.metadata, config: gc.instancePublication };
    draft.nodeIds = draft.nodeIds.filter((id) => id !== definition.id);
    delete draft.nodePositions[definition.id];
    const subject = new Selection(draft);
    const result = await subject.execute(['gc', 'tf', 'total']);
    if (!result.ok) throw new Error(JSON.stringify(result.rejection));
    expect(
      result.value.graphSource.nodes.find((node) => node.nodeId === 'total')?.dependsOn
    ).toEqual(['gc', 'tf']);
    expect(await subject.execute(['tf', 'total'])).toMatchObject({
      ok: false,
      rejection: { cause: 'dvt_run_dependent_target' },
    });
  });

  it('derives both island dependencies and rejects an incomplete publication selection', async () => {
    const subject = new Selection(await dependentDraft());
    const result = await subject.execute(['tf', 'total', 'gc']);
    if (!result.ok) throw new Error(JSON.stringify(result.rejection));
    expect(
      result.value.graphSource.nodes.map(({ nodeId, dependsOn }) => ({ nodeId, dependsOn }))
    ).toEqual([
      { nodeId: 'gc', dependsOn: [] },
      { nodeId: 'tf', dependsOn: [] },
      { nodeId: 'total', dependsOn: ['gc', 'tf'] },
    ]);
    for (const roots of [['total'], ['total', 'gc'], ['total', 'tf']]) {
      expect(await subject.execute(roots)).toMatchObject({
        ok: false,
        rejection: { cause: 'dvt_run_dependent_target' },
      });
    }
  });
  it('resolves both instance inputs from the same authorized snapshot', async () => {
    const subject = new Selection(await example());
    const result = await subject.execute(['tf', 'gc']);
    if (!result.ok) throw new Error(JSON.stringify(result.rejection));
    expect(subject.read).toHaveBeenCalledOnce();
    expect(result.value.nodeIds).toEqual(['gc', 'tf']);
    expect(
      result.value.graphSource.nodes.map((node) =>
        DvtOperationalRunWorkloadV1Schema.parse(node.stepTypeConfig)
      )
    ).toMatchObject(
      ['gc', 'tf'].map((id) => ({
        graph: { draftRevision: 'flow-revision', selectedNodeIds: ['source-' + id, id].sort() },
        output: { nodeId: id, target: { relation: 'normalizada_' + id } },
        targetProjection: { sourceSchemas: [{ schema: 'canarias', table: 'ventas_' + id }] },
      }))
    );
  });

  it('rejects a fourth root before reading anything', async () => {
    const subject = new Selection(await example());
    expect(await subject.execute(['gc', 'tf', 'another', 'last'])).toMatchObject({
      ok: false,
      rejection: { cause: 'dvt_run_workload_count_invalid' },
    });
    expect(subject.read).not.toHaveBeenCalled();
  });

  it('does not silently drop a source selected as a result', async () => {
    const subject = new Selection(await example());
    expect(await subject.execute(['tf', 'source-tf'])).toMatchObject({ ok: false });
  });

  it('rejects a different connection for an instance without dropping its sibling', async () => {
    const draft = await example();
    const source = draft.nodes.find((node) => node.id === 'source-tf')!;
    const ref = ConnectedSourceRefSchema.parse(source.metadata?.['connectedSourceRef']);
    const connectionRef = { ...ref.connectionRef, connectionId: 'other-postgres' };
    source.metadata = { ...source.metadata, connectedSourceRef: { ...ref, connectionRef } };
    const subject = new Selection(draft);
    expect(await subject.execute(['gc'])).toMatchObject({ ok: true });
    const rejected = await subject.execute(['gc', 'tf']);
    expect(rejected).toMatchObject({ ok: false });
    expect(rejected).not.toHaveProperty('value');
  });

  it('rejects valid independent workloads with different connection identities', async () => {
    const result = await new Selection(await example()).execute(['gc', 'tf']);
    if (!result.ok) throw new Error(JSON.stringify(result.rejection));
    const [gc, tf] = result.value.graphSource.nodes.map((node) =>
      DvtOperationalRunWorkloadV1Schema.parse(node.stepTypeConfig)
    );
    if (tf?.output.disposition !== 'table') throw new Error('Expected table publication');
    const connectionRef = { ...tf.connectionRef, connectionId: 'other-postgres' };
    const other = DvtOperationalRunWorkloadV1Schema.parse({
      ...tf,
      connectionRef,
      output: { ...tf.output, target: { ...tf.output.target, connectionRef } },
    });
    expect(publicationTopology([gc!, other])).toMatchObject({
      ok: false,
      cause: 'dvt_run_connection_unavailable',
    });
  });

  it('rejects a repeated physical target before offering a runnable plan', async () => {
    const draft = await example();
    const gc = draft.nodes.find((node) => node.id === 'gc')!;
    const tf = draft.nodes.find((node) => node.id === 'tf')!;
    gc.instancePublication = globalThis.structuredClone(tf.instancePublication!);
    expect(await new Selection(draft).execute(['gc', 'tf'])).toMatchObject({
      ok: false,
      rejection: { cause: 'dvt_run_target_duplicate' },
    });
  });

  it.each(['nodeIds', 'edgeIds'] as const)(
    'rejects an unrepresented authorized %s entry',
    async (key) => {
      const subject = new Selection(await example());
      const derive = subject.planner.deriveExecutableSubgraph.bind(subject.planner);
      vi.spyOn(subject.planner, 'deriveExecutableSubgraph').mockImplementation((input) => {
        const result = derive(input);
        if (input.selection.nodeIds.length === 2) result[key].push('not-covered');
        return result;
      });
      expect(await subject.execute(['tf', 'gc'])).toMatchObject({
        ok: false,
        rejection: { cause: 'dvt_preview_workload_projection_failed' },
      });
    }
  );
});
