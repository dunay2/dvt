/** Owned concern: prove current file authority and compilation precede planner and persistence admission. */
import {
  asSha256HexString,
  parseExecutionSelection,
  projectDbtFileExecutionGraph,
} from '@dvt/contracts';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { PreviewPlanUseCase } from '../../../src/application/services/PreviewPlanUseCase.js';
import type { ResolveAuthorizedPreviewSelectionService } from '../../../src/application/services/resolveAuthorizedPreviewSelection.js';

import {
  COMPILED_MODEL_SELECTOR,
  MODEL_ID,
  GRAPH_SOURCE,
  PROVENANCE,
  buildContext,
  buildProjection,
  buildService,
} from './resolveAuthorizedPreviewSelection.fixtures.js';

const FILE_INPUT = {
  selection: parseExecutionSelection({ mode: 'explicit', nodeIds: [MODEL_ID] }),
  graphSource: GRAPH_SOURCE,
  provenance: PROVENANCE,
};

function forbidPlanningAndPersistence(service: ResolveAuthorizedPreviewSelectionService): {
  readonly plan: Mock<() => never>;
  readonly persist: Mock<() => never>;
  readonly useCase: PreviewPlanUseCase;
} {
  const plan = vi.fn((): never => {
    throw new Error('Rejected selection reached planner.');
  });
  const persist = vi.fn((): never => {
    throw new Error('Rejected selection reached plan storage.');
  });
  const useCase = new PreviewPlanUseCase({
    previewSelectionResolver: service,
    planner: { buildPlan: plan, deriveExecutableSubgraph: plan },
    planStore: {
      storePlanArtifact: persist,
      markStoredPlanArtifactValid: persist,
      markStoredPlanArtifactInvalid: persist,
      getStoredPlanValidationRecord: persist,
      getPlanRecordByRef: persist,
    },
    planValidator: { materializeAndValidatePlan: persist },
  });
  return { plan, persist, useCase };
}

async function expectNoAdmission(
  service: ResolveAuthorizedPreviewSelectionService,
  cause: string
): Promise<void> {
  const { plan, persist, useCase } = forbidPlanningAndPersistence(service);
  await expect(
    useCase.execute({ ...FILE_INPUT, targetAdapter: 'temporal' }, buildContext())
  ).resolves.toMatchObject({
    kind: 'selection-rejected',
    rejection: { cause },
  });
  expect(plan).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
}

describe('ResolveAuthorizedPreviewSelectionService file admission', () => {
  it.each(['DBT_BUILD', 'DBT_DOCS', 'DBT_SOURCE_FRESHNESS'])(
    'keeps %s off the generic graph route',
    async (stepKind) => {
      const { service, graphDraftResolver } = buildService();
      const graphSource = {
        ...GRAPH_SOURCE,
        nodes: GRAPH_SOURCE.nodes.map((n) => ({ ...n, stepKind })),
      };
      await expect(
        service.execute({ selection: FILE_INPUT.selection, graphSource }, buildContext())
      ).resolves.toMatchObject({
        ok: false,
        rejection: { cause: 'dbt_project_selection_provenance_mismatch' },
      });
      expect(graphDraftResolver.execute).not.toHaveBeenCalled();
    }
  );

  it('refuses a Python model on the authorized target before invoking dbt', async () => {
    const current = buildProjection();
    const nodes = current.nodes.map((node) =>
      node.uniqueId === MODEL_ID ? { ...node, originalFilePath: 'models/orders.py' } : node
    );
    const { service, dbtCompilation } = buildService({ ...current, nodes });
    await expect(service.execute(FILE_INPUT, buildContext())).resolves.toMatchObject({
      ok: false,
      rejection: {
        cause: 'dbt_project_selected_resource_not_executable',
        reason: expect.stringMatching(/PostgreSQL.*Python.*model\.analytics\.orders/),
      },
    });
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });

  it('rechecks Python ancestry when a docs command schedules only the SQL descendant', async () => {
    const current = buildProjection();
    const report = current.nodes.find((node) => node.uniqueId === MODEL_ID)!;
    const python = {
      ...report,
      uniqueId: 'model.analytics.base',
      name: 'base',
      originalFilePath: 'models/base.py',
    };
    const project = {
      ...current,
      nodes: [python, report],
      edges: [{ ...current.edges[0]!, sourceUniqueId: python.uniqueId }],
    };
    const operation = { command: 'docs generate' as const, resourceId: MODEL_ID };
    const graphSource = projectDbtFileExecutionGraph(project, operation);
    expect(graphSource.nodes.map((node) => node.nodeId)).toEqual([MODEL_ID]);
    const { service, dbtCompilation } = buildService(project);
    await expect(
      service.execute(
        { ...FILE_INPUT, provenance: { ...PROVENANCE, operation }, graphSource },
        buildContext()
      )
    ).resolves.toMatchObject({
      ok: false,
      rejection: {
        cause: 'dbt_project_selected_resource_not_executable',
        reason: expect.stringContaining(python.uniqueId),
      },
    });
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });

  it('discards the requested SQL when the revision changes during compilation', async () => {
    const project = buildProjection();
    const { service, dbtCompilation, projectGraph } = buildService(project);
    projectGraph.execute
      .mockResolvedValueOnce(project)
      .mockResolvedValueOnce({ ...project, analysisSha256: asSha256HexString('2'.repeat(64)) });
    const inspectDbtModel = { uniqueId: MODEL_ID, fileSha256: asSha256HexString('a'.repeat(64)) };
    dbtCompilation.execute.mockResolvedValueOnce({
      ok: true,
      selectors: new Map([[MODEL_ID, COMPILED_MODEL_SELECTOR]]),
      dbtModelSql: {
        ...inspectDbtModel,
        originalFilePath: 'models/orders.sql',
        dependencyUniqueIds: [],
        compiledSql: 'select 42 as authorized_only',
      },
    });
    const result = await service.execute({ ...FILE_INPUT, inspectDbtModel }, buildContext());
    expect(dbtCompilation.execute).toHaveBeenCalledWith(
      expect.objectContaining({ inspectDbtModel })
    );
    expect(result).toMatchObject({
      ok: false,
      rejection: { cause: 'dbt_project_preview_provenance_stale' },
    });
    expect(JSON.stringify(result)).not.toContain('authorized_only');
  });

  it('uses the physical source on both sides of compilation', async () => {
    const projection = buildProjection();
    const source = {
      ...projection.nodes[0]!,
      originalFilePath: 'models/checks.yml',
      identifier: 'physical_orders',
      sourceLocation: { schema: 'raw' },
      freshnessEnabled: true as const,
    };
    const current = { ...projection, nodes: [source], edges: [] };
    const { service, projectGraph } = buildService(current);
    projectGraph.execute.mockImplementation(async (request) =>
      request.includeGovernedSourceIdentity ? current : projection
    );
    const operation = { command: 'source freshness' as const, resourceId: source.uniqueId };
    const request = {
      selection: parseExecutionSelection({ mode: 'explicit', nodeIds: [source.uniqueId] }),
      graphSource: projectDbtFileExecutionGraph(current, operation),
      provenance: { ...PROVENANCE, selectedUniqueIds: [source.uniqueId], operation },
    };
    await expect(service.execute(request, buildContext())).resolves.toMatchObject({ ok: true });
    expect(projectGraph.execute).toHaveBeenCalledTimes(2);
    for (const [request] of projectGraph.execute.mock.calls)
      expect(request.includeGovernedSourceIdentity).toBe(true);
  });

  it('rejects a build that attempts to select just a parent and omit the root', async () => {
    const projection = buildProjection();
    const model = projection.nodes.find((node) => node.uniqueId === MODEL_ID)!;
    const report = {
      ...model,
      uniqueId: 'model.analytics.report',
      name: 'report',
      originalFilePath: 'models/report.sql',
    };
    const project = {
      ...projection,
      nodes: [model, report],
      edges: [
        { ...projection.edges[0]!, sourceUniqueId: MODEL_ID, targetUniqueId: report.uniqueId },
      ],
    };
    const { service, dbtCompilation } = buildService(project);
    const operation = { command: 'build' as const, resourceId: report.uniqueId };
    const graph = projectDbtFileExecutionGraph(project, operation);
    await expect(
      service.execute(
        {
          ...FILE_INPUT,
          provenance: { ...PROVENANCE, operation },
          graphSource: { ...graph, nodes: graph.nodes.filter((n) => n.nodeId === MODEL_ID) },
        },
        buildContext()
      )
    ).resolves.toMatchObject({
      ok: false,
      rejection: { cause: 'dbt_project_selection_provenance_mismatch' },
    });
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });

  it('does not admit a file plan when native compilation fails', async () => {
    const { service, dbtCompilation } = buildService();
    dbtCompilation.execute.mockResolvedValue({ ok: false, reason: 'Compilation failed.' });
    await expectNoAdmission(service, 'dbt_project_compilation_required');
  });

  it('rejects a connection-only target change before admitting a dbt Preview', async () => {
    const { service, dbtCompilation, projectGraph, graphDraftResolver, dvtPreview } = buildService(
      buildProjection({
        executionTarget: {
          ...PROVENANCE.executionTarget,
          connectionRef: {
            ...PROVENANCE.executionTarget.connectionRef,
            connectionId: 'warehouse-replaced',
          },
        },
      })
    );
    await expectNoAdmission(service, 'dbt_project_preview_provenance_stale');
    expect(projectGraph.execute).toHaveBeenCalledOnce();
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
    expect(graphDraftResolver.execute).not.toHaveBeenCalled();
    expect(dvtPreview.execute).not.toHaveBeenCalled();
  });

  it.each(['revision', 'target', 'connection'] as const)(
    'rejects a %s changed during compilation',
    async (changed) => {
      const { service, projectGraph, dbtCompilation } = buildService();
      const projectRevision = { ...buildProjection().projectRevision };
      const executionTarget = { ...PROVENANCE.executionTarget };
      if (changed === 'revision')
        projectRevision.contentSetSha256 = asSha256HexString('f'.repeat(64));
      if (changed === 'target') executionTarget.targetName = 'different';
      if (changed === 'connection')
        executionTarget.connectionRef = {
          ...executionTarget.connectionRef,
          connectionId: 'different',
        };
      projectGraph.execute
        .mockResolvedValueOnce(buildProjection())
        .mockResolvedValue(buildProjection({ projectRevision, executionTarget }));
      await expectNoAdmission(service, 'dbt_project_preview_provenance_stale');
      expect(dbtCompilation.execute).toHaveBeenCalledOnce();
    }
  );

  it.each(['before', 'after'] as const)(
    'rejects unavailable authority %s compilation',
    async (stage) => {
      const { service, projectGraph, dbtCompilation } = buildService();
      if (stage === 'after') projectGraph.execute.mockResolvedValueOnce(buildProjection());
      projectGraph.execute.mockRejectedValue(new Error('Authority unavailable.'));
      await expectNoAdmission(service, 'dbt_project_preview_projection_unavailable');
      expect(dbtCompilation.execute).toHaveBeenCalledTimes(stage === 'before' ? 0 : 1);
    }
  );

  it('rejects stale dbt revision provenance before planner persistence', async () => {
    const { service, dbtCompilation } = buildService(
      buildProjection({
        projectRevision: { ...buildProjection().projectRevision, contentSetSha256: 'c'.repeat(64) },
      })
    );
    await expectNoAdmission(service, 'dbt_project_preview_provenance_stale');
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });

  it('rejects browser graph semantics that differ from the authoritative dbt projection', async () => {
    const { service, dbtCompilation } = buildService();
    await expect(
      service.execute(
        {
          ...FILE_INPUT,
          graphSource: {
            ...GRAPH_SOURCE,
            nodes: [{ ...GRAPH_SOURCE.nodes[0]!, stepKind: 'DBT_SNAPSHOT' }],
          },
        },
        buildContext()
      )
    ).resolves.toMatchObject({
      ok: false,
      rejection: { cause: 'dbt_project_graph_source_mismatch' },
    });
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });

  it('rejects a file-backed selection that names only a non-executable dbt resource', async () => {
    const { service, dbtCompilation } = buildService();
    const sourceId = 'source.analytics.raw.orders';
    await expect(
      service.execute(
        {
          ...FILE_INPUT,
          selection: parseExecutionSelection({ mode: 'explicit', nodeIds: [sourceId] }),
          provenance: { ...PROVENANCE, selectedUniqueIds: [sourceId] },
        },
        buildContext()
      )
    ).resolves.toMatchObject({
      ok: false,
      rejection: { cause: 'dbt_project_selected_resource_not_executable' },
    });
    expect(dbtCompilation.execute).not.toHaveBeenCalled();
  });
});
