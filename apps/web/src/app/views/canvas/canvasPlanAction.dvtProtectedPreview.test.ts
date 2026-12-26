/**
 * Owned concern: verify protected DVT Preview selection and its readiness projection.
 * @baseline ADR-0044: Diagnostic prose is not a presentation contract.
 * @decision Exercise the existing command and read model with real rejection definitions.
 * @consequence Localized summaries cannot accidentally grant Run or replace diagnostics.
 * @version 1.0.0
 */
import { DVT_REJECTIONS } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import type { IPlansPort } from '../../ports/plans';
import type { SessionContextPort } from '../../ports/sessionContext';
import type { CanvasExecutionStrategy } from '../../plugins/canvasExecutionStrategyContracts';
import { makePlanRef, makeRunContext } from '../../testing/contractTestUtils';
import type { CanonicalEdge, CanonicalNode } from '../../types/canonical';
import type { PlanViewModel } from '../../types/plans';
import { evaluateCanvasExecutionGraph } from './canvasExecutionGraph';
import { deriveCanvasExecutionState } from './canvasExecutionState';
import { presentPlanRunReadiness } from './canvasReadinessPresentation';
import { executeCanvasPlanAction } from './canvasPlanAction';
import {
  createDvtSubstraitProjectionDraft,
  encodeDvtSubstraitProjectionDocument,
} from './canvasDvtSubstraitProjection';
import { applyDvtSubstraitSemanticDocument } from './canvasDvtTransformAuthoringAuthority';
import { canvasViewCopy } from './copy';

const source: CanonicalNode = {
  id: 'source-orders',
  name: 'Orders',
  pluginId: 'dvt.warehouse-source',
  kind: 'dvt:source',
  role: 'input',
  status: 'success',
  tags: ['source'],
  metadata: {
    schema: 'raw',
    tableName: 'orders',
    connectedSourceRef: {
      schemaVersion: 'connected-source-ref.v1',
      connectionRef: {
        schemaVersion: 'connection-ref.v1',
        connectionId: 'postgres-main',
        provider: 'postgres',
      },
      sourceObjectId: 'raw.orders',
    },
    columns: [{ name: 'order_id', type: 'integer' }],
  },
};

const transform: CanonicalNode = applyDvtSubstraitSemanticDocument(
  {
    id: 'transform-orders',
    name: 'Orders projection',
    pluginId: 'dvt',
    kind: 'dvt:transform',
    role: 'transform',
    status: 'idle',
    tags: [],
    metadata: {},
  },
  encodeDvtSubstraitProjectionDocument(
    createDvtSubstraitProjectionDraft({
      source: {
        nodeId: source.id,
        schema: 'raw',
        table: 'orders',
        sourceRef: source.metadata?.connectedSourceRef as never,
        fields: [{ name: 'order_id', dataType: 'integer' }],
      },
      targetNodeId: 'transform-orders',
      outputs: [
        {
          fieldId: 'field:transform-orders:order_id',
          name: 'order_id',
          sourceFieldName: 'order_id',
        },
      ],
    })
  )
);

const lineage: CanonicalEdge = {
  id: 'source-transform',
  sourceId: source.id,
  targetId: transform.id,
  relation: 'lineage',
};

const strategy: Extract<CanvasExecutionStrategy, { kind: 'dvt_protected_preview' }> = {
  kind: 'dvt_protected_preview',
  previewProfile: 'planner-generic-v1',
  sourceFamily: 'dvt',
};

function sessionContext(): SessionContextPort {
  const context = makeRunContext('preview_context');
  return {
    buildRunContext: () => context,
    getWorkspaceScope: () => context,
    getWorkspaceScopeSnapshot: () => context,
    subscribeWorkspaceScope: () => () => undefined,
  };
}

function selection(
  ids = [transform.id]
): Omit<Parameters<typeof evaluateCanvasExecutionGraph>[0], 'registeredStrategy'> {
  return {
    graphDraftCanvasId: 'canvas-main',
    canonicalNodes: [source, ...ids.map((id) => ({ ...transform, id }))],
    canonicalEdges: ids.map((id) => ({ ...lineage, id: 'line-' + id, targetId: id })),
    selectionIntent: { mode: 'explicit' as const, nodeIds: [...ids] },
    workspaceNodeIds: [source.id, ...ids].sort(),
  };
}

function selectedGraph(): ReturnType<typeof evaluateCanvasExecutionGraph> {
  return evaluateCanvasExecutionGraph({ ...selection(), registeredStrategy: strategy });
}

function previewInput(
  previewPlan: IPlansPort['previewPlan'],
  ids = [transform.id]
): Parameters<typeof executeCanvasPlanAction>[0] {
  return {
    ...selection(ids),
    canPlan: true,
    execution: strategy,
    plansService: { previewPlan },
    sessionContext: sessionContext(),
  };
}
function persistedPlan(): PlanViewModel {
  return {
    planId: 'plan-dvt-preview',
    planVersion: '1.0.0',
    generatedAt: '2026-09-11T00:00:00.000Z',
    adapter: 'temporal',
    target: 'development',
    capabilities: [],
    steps: [],
  };
}

describe('executeCanvasPlanAction protected DVT branch', () => {
  it('offers the complete selection when an explicit predecessor reads another publication', () => {
    const input = selection(['publish', 'quality', 'upstream']);
    for (const node of input.canonicalNodes.slice(1)) {
      const upstream = node.id === 'upstream';
      node.metadata = {
        ...node.metadata,
        config: {
          materialized: 'table',
          resultTarget: {
            schemaVersion: 'dvt-transform-result-target.v1',
            connectionRef: {
              schemaVersion: 'connection-ref.v1',
              connectionId: 'postgres-main',
              provider: 'postgres',
            },
            schema: upstream ? 'raw' : 'analytics',
            relation: upstream ? 'orders' : node.id,
          },
        },
      };
    }
    const args = {
      ...input,
      registeredStrategy: strategy,
      publicationRequirements: [{ publicationId: 'publish', requires: ['quality'] }],
    };
    const single = evaluateCanvasExecutionGraph({
      ...args,
      selectionIntent: { mode: 'explicit', nodeIds: ['publish'] },
    });
    expect(single.outputReview?.missing).toEqual(['quality', 'upstream']);
    expect(single.canPlanGraph).toBe(false);
    expect(evaluateCanvasExecutionGraph(args).canPlanGraph).toBe(true);
    const physical = evaluateCanvasExecutionGraph({
      ...args,
      publicationRequirements: undefined,
      selectionIntent: { mode: 'explicit', nodeIds: ['quality'] },
    });
    expect(physical.outputReview?.missing).toEqual(['upstream']);
  });

  it('blocks Preview before contacting the service when the confirmed revision requires a missing publication', async () => {
    const previewPlan = vi.fn<IPlansPort['previewPlan']>();
    const input = previewInput(previewPlan, [transform.id, 'quality']);
    const publicationRequirements = [{ publicationId: transform.id, requires: ['quality'] }];
    const selectionIntent = { mode: 'explicit' as const, nodeIds: [transform.id] };
    const graph = evaluateCanvasExecutionGraph({
      ...selection([transform.id, 'quality']),
      registeredStrategy: strategy,
      selectionIntent,
      publicationRequirements,
    });
    expect(graph.canPlanGraph).toBe(false);
    expect(graph.outputReview?.missing).toEqual(['quality']);
    const result = await executeCanvasPlanAction({
      ...input,
      selectionIntent,
      flushDraftForExecution: async () => ({
        ok: true,
        canonicalNodes: input.canonicalNodes,
        canonicalEdges: input.canonicalEdges,
        workspaceNodeIds: input.workspaceNodeIds,
        publicationRequirements,
      }),
    });
    expect(result.ok).toBe(false);
    expect(previewPlan).not.toHaveBeenCalled();
    const direct = await executeCanvasPlanAction({
      ...input,
      selectionIntent,
      publicationRequirements,
    });
    expect(direct.ok).toBe(false);
    expect(previewPlan).not.toHaveBeenCalled();
  });
  it.each([true, false])(
    'flushes only authorized requests and stops before Preview when saving fails: %s',
    async (canPlan) => {
      const previewPlan = vi.fn<IPlansPort['previewPlan']>();
      const flushDraftForExecution = vi
        .fn()
        .mockResolvedValue({ ok: false, message: 'Draft conflict' });
      const result = await executeCanvasPlanAction({
        ...previewInput(previewPlan),
        canPlan,
        flushDraftForExecution,
      });
      expect(result).toEqual({
        ok: false,
        message: canPlan ? 'Draft conflict' : canvasViewCopy.planPermissionDeniedMessage,
        writtenArtifactPaths: [],
      });
      expect(flushDraftForExecution).toHaveBeenCalledTimes(canPlan ? 1 : 0);
      expect(previewPlan).not.toHaveBeenCalled();
    }
  );

  it.each([[['transform-orders']], [['gc', 'tf', 'transform-orders']]])(
    'requests every upstream terminal once for %j',
    async (ids) => {
      const plan = persistedPlan();
      const previewPlan = vi.fn<IPlansPort['previewPlan']>().mockResolvedValue({
        kind: 'accepted',
        plan: { ...plan, planRef: makePlanRef({ planId: plan.planId }) },
      });

      const input = previewInput(previewPlan, ids);
      const selectionIntent =
        ids.length > 1
          ? { mode: 'explicit' as const, nodeIds: ids, maxParallel: 2 }
          : input.selectionIntent;
      const result = await executeCanvasPlanAction({ ...input, selectionIntent });

      expect(result).toMatchObject({
        ok: true,
        writtenArtifactPaths: [],
        previewOutcome: {
          kind: 'accepted',
          plan: {
            preview: {
              selectionIntent: {
                mode: 'explicit',
                requestedRootNodeIds: ids,
                derivedDependencyNodeIds: [source.id],
                authorizedScopeNodeIds: [source.id, ...ids].sort(),
              },
            },
          },
        },
      });
      expect(previewPlan).toHaveBeenCalledOnce();
      const request = previewPlan.mock.calls[0]?.[0];
      expect(request).toEqual({
        previewProfile: 'planner-generic-v1',
        selection: { mode: 'upstream', nodeIds: [...ids] },
        concurrency: ids.length > 1 ? { kind: 'bounded', maxParallel: 2 } : { kind: 'sequential' },
        context: expect.objectContaining({ runId: 'preview_context' }),
        provenance: {
          kind: 'dvt-protected-workspace-graph',
          canvasId: 'canvas-main',
        },
        persist: true,
      });
      expect(request).not.toHaveProperty('graphSource');
    }
  );

  it.each([DVT_REJECTIONS.runDispositionUnsupported, DVT_REJECTIONS.previewTargetProjectionFailed])(
    'attributes only the terminal materialization rejection to the confirmed model',
    async (rejection) => {
      const confirmed = { ...transform, name: 'Confirmed sales model' };
      const previewPlan = vi.fn<IPlansPort['previewPlan']>().mockResolvedValue({
        kind: 'selection-rejected',
        rejection,
      });
      const result = await executeCanvasPlanAction({
        ...previewInput(previewPlan),
        selectionIntent: { mode: 'workspace', nodeIds: [] },
        flushDraftForExecution: async () => ({
          ok: true,
          canonicalNodes: [source, confirmed],
          canonicalEdges: [lineage],
          workspaceNodeIds: [source.id, confirmed.id],
        }),
      });

      expect(result).toMatchObject({
        ok: true,
        previewOutcome: { kind: 'selection-rejected', rejection },
      });
      if (!result.ok) throw Error('Preview did not return its rejection');
      const expected =
        rejection === DVT_REJECTIONS.runDispositionUnsupported
          ? { nodeId: confirmed.id, name: confirmed.name }
          : undefined;
      expect(result.previewOutcome).toEqual({
        kind: 'selection-rejected',
        rejection,
        ...(expected == null ? {} : { affectedModel: expected }),
      });
    }
  );

  it('does not silently attribute a rejected set to its first member', async () => {
    const rejection = DVT_REJECTIONS.runDispositionUnsupported;
    const previewPlan = vi
      .fn<IPlansPort['previewPlan']>()
      .mockResolvedValue({ kind: 'selection-rejected', rejection });
    const result = await executeCanvasPlanAction(previewInput(previewPlan, [transform.id, 'tf']));
    expect(previewPlan).toHaveBeenCalledOnce();
    expect(result.ok && result.previewOutcome).toEqual({
      kind: 'selection-rejected',
      rejection: DVT_REJECTIONS.runDispositionUnsupported,
    });
  });
  it('rejects a non-terminal Transform before calling Preview', async () => {
    const previewPlan = vi.fn<IPlansPort['previewPlan']>();
    const result = await executeCanvasPlanAction({
      ...previewInput(previewPlan),
      canonicalEdges: [
        lineage,
        {
          id: 'transform-sink',
          sourceId: transform.id,
          targetId: 'sink-orders',
          relation: 'lineage',
        },
      ],
      canonicalNodes: [
        source,
        transform,
        {
          id: 'sink-orders',
          name: 'Orders sink',
          pluginId: 'dvt',
          kind: 'dvt:sink',
          role: 'output',
          status: 'idle',
          tags: [],
        },
      ],
      workspaceNodeIds: [source.id, transform.id, 'sink-orders'],
    });

    expect(result).toEqual({
      ok: false,
      message: canvasViewCopy.previewProvenanceTransformPathRequiredMessage,
      writtenArtifactPaths: [],
    });
    expect(previewPlan).not.toHaveBeenCalled();
  });

  it.each([
    ['closed execution gate', { executionGate: 'closed' }],
    ['disabled execution dependency', { executionDependency: false }],
  ])('ignores an outgoing edge with %s when resolving terminality', (_label, metadata) => {
    const stateGraph = evaluateCanvasExecutionGraph({
      graphDraftCanvasId: 'canvas-main',
      registeredStrategy: strategy,
      canonicalNodes: [source, transform],
      canonicalEdges: [
        lineage,
        {
          id: 'transform-disabled-downstream',
          sourceId: transform.id,
          targetId: 'outside-selection',
          relation: 'lineage',
          metadata,
        },
      ],
      selectionIntent: { mode: 'explicit', nodeIds: [transform.id] },
      workspaceNodeIds: [source.id, transform.id, 'outside-selection'],
    });

    expect(stateGraph.canPlanGraph).toBe(true);
    expect(stateGraph.failure).toBeNull();
  });

  it('enables Preview readiness for the exact protected terminal closure', () => {
    const stateGraph = selectedGraph();
    const state = deriveCanvasExecutionState({
      graph: stateGraph,
      runAdmission: { allowed: true },
      currentPlan: null,
      lastPlannedDraftSignature: null,
      latestPreviewOutcome: null,
    });

    expect(stateGraph.canPlanGraph).toBe(true);
    expect(state.planRunReadiness.status).toBe('blocked');
    expect(stateGraph.failure).toBeNull();
  });

  it('expires a rejected Preview when the authored graph signature changes', () => {
    const stateGraph = selectedGraph();
    const state = deriveCanvasExecutionState({
      graph: stateGraph,
      runAdmission: { allowed: true },
      currentPlan: null,
      lastPlannedDraftSignature: 'previous-draft',
      latestPreviewOutcome: {
        kind: 'selection-rejected',
        rejection: DVT_REJECTIONS.runDispositionUnsupported,
        affectedModel: { nodeId: transform.id, name: transform.name },
      },
    });
    expect(state.isPreviewOutcomeStale).toBe(true);
    const presentation = presentPlanRunReadiness(state.planRunReadiness, 'en');
    expect(presentation.diagnostic?.message).not.toContain(transform.name);
    expect(presentation.summary).toBe('Preview required before running.');
    expect(state.planRunReadiness.status).toBe('blocked');
  });

  it.each([
    [
      'en-US',
      DVT_REJECTIONS.runDispositionUnsupported.cause,
      'Model “Orders projection”. The current materialization blocks execution. In Properties, set Materialization to Table and configure its destination. To use Ephemeral, connect the model to a table destination.',
    ],
    [
      'es-ES',
      DVT_REJECTIONS.runDispositionUnsupported.cause,
      'Modelo «Orders projection». La materialización actual impide ejecutar. En Propiedades, cambia Materialización a Tabla y configura el destino. Si usas Efímero, conecta el modelo a un destino de tipo tabla.',
    ],
    [
      'es',
      'dvt_future_rejection',
      'No se puede ejecutar este modelo. Revisa su configuración y repite la vista previa.',
    ],
    ['en', 'non_dvt_rejection', DVT_REJECTIONS.runDispositionUnsupported.reason],
  ])('projects the %s readiness summary for %s', (applicationLanguage, cause, expected) => {
    const affectedModel =
      cause === DVT_REJECTIONS.runDispositionUnsupported.cause
        ? { nodeId: transform.id, name: transform.name }
        : undefined;
    const rejection = {
      code: DVT_REJECTIONS.runDispositionUnsupported.code,
      cause,
      reason: DVT_REJECTIONS.runDispositionUnsupported.reason,
    };
    const stateGraph = selectedGraph();
    const state = deriveCanvasExecutionState({
      graph: stateGraph,
      runAdmission: { allowed: true },
      currentPlan: null,
      lastPlannedDraftSignature: null,
      latestPreviewOutcome: { kind: 'selection-rejected', rejection, affectedModel },
    });

    Object.freeze(rejection);
    Object.freeze(state.planRunReadiness.blockers);
    Object.freeze(state.planRunReadiness);
    Object.freeze(state.planRunReadiness.diagnostic);
    Object.freeze(state);
    const before = structuredClone(state);
    const presentation = presentPlanRunReadiness(state.planRunReadiness, applicationLanguage);
    expect(presentation.summary).toBe(expected);
    expect(state.planRunReadiness.blockers).toContain('plan_integrity');
    expect(state.planRunReadiness.status).toBe('blocked');
    expect(rejection.reason).toBe(DVT_REJECTIONS.runDispositionUnsupported.reason);
    expect(state).toEqual(before);
    expect(state.planRunReadiness.diagnostic).toMatchObject({
      kind: 'preview',
      diagnostic: { cause, reason: rejection.reason },
    });
  });
});
