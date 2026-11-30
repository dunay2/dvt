import { describe, expect, it } from 'vitest';
import { mockExecutionPlan } from '../../../testing/fixtures/mockDbtData';
import { makePlanRef } from '../../testing/contractTestUtils';
import type { CanonicalNode } from '../../types/canonical';
import type { CanvasExecutionStrategy } from '../../plugins/canvasExecutionStrategyContracts';
import type { PlanViewModel } from '../../types/plans';
import { deriveCanvasExecutionState } from './canvasExecutionState';
import { evaluateCanvasExecutionGraph } from './canvasExecutionGraph';
import { presentPlanRunReadiness } from './canvasReadinessPresentation';

const executionTarget = {
  provider: 'server-config',
  adapter: 'postgres',
  targetName: 'development',
  connectionRef: {
    schemaVersion: 'connection-ref.v1',
    connectionId: 'warehouse-development',
    provider: 'postgres',
  },
  resolutionSource: 'environment-default',
  credentialRef: 'vault:dbt/development',
} as const;
const ordersModel = {
  id: 'model.analytics.orders',
  name: 'orders',
  pluginId: 'dvt',
  kind: 'dvt:transform',
  role: 'transform',
  status: 'idle',
  tags: [],
} satisfies CanonicalNode;

function dbtPreviewStrategy(analysisSha256: string): CanvasExecutionStrategy {
  return {
    kind: 'dbt_project_file_preview',
    previewProfile: 'planner-generic-v1',
    sourceFamily: 'dbt',
    canvasId: 'analytics-canvas',
    projectRoot: 'analytics',
    contentSetSha256: '1'.repeat(64),
    analysisSha256,
    dbtVersion: '1.10.0',
    plannerGraphSource: {
      kind: 'generic-graph-v1',
      sourceFamily: 'dbt',
      sourceVersion: '1.0',
      nodes: [
        {
          nodeId: 'model.analytics.orders',
          stepKind: 'DBT_MODEL',
          dependsOn: [],
        },
      ],
    },
    executionTarget,
  };
}

describe('Canvas execution readiness for a dbt preview', () => {
  it('blocks a persisted dbt project preview when its authoritative revision is stale', () => {
    const plan: PlanViewModel = {
      ...mockExecutionPlan,
      planId: 'plan_dbt_files_1',
      planRef: makePlanRef({
        ...mockExecutionPlan.planRef!,
        planId: 'plan_dbt_files_1',
        sha256: 'a'.repeat(64),
      }),
      preview: {
        ...mockExecutionPlan.preview!,
        persisted: {
          planRecordId: 'plan_dbt_files_1',
          canonicalPlanSha256: 'b'.repeat(64),
        },
        provenance: {
          kind: 'dbt-project-files' as const,
          canvasId: 'analytics-canvas',
          projectRoot: 'analytics',
          contentSetSha256: '1'.repeat(64),
          analysisSha256: '2'.repeat(64),
          dbtVersion: '1.10.0',
          selectedUniqueIds: ['model.analytics.orders'],
          executionTarget,
        },
      },
    };

    const executionStateGraph = evaluateCanvasExecutionGraph({
      registeredStrategy: dbtPreviewStrategy('3'.repeat(64)),
      canonicalNodes: [ordersModel],
      canonicalEdges: [],
      selectionIntent: { mode: 'explicit', nodeIds: ['model.analytics.orders'] },
      workspaceNodeIds: ['model.analytics.orders'],
      graphDraftCanvasId: null,
    });
    const executionState = deriveCanvasExecutionState({
      graph: executionStateGraph,
      runAdmission: { allowed: true },
      currentPlan: plan,
      lastPlannedDraftSignature: null,
      latestPreviewOutcome: null,
    });

    expect(executionState.planRunReadiness.target).toBeNull();
    expect(executionState.isCurrentPlanStale).toBe(true);
    expect(executionState.planRunReadiness.status).toBe('blocked');
    expect(executionState.planRunReadiness.blockers).toContain('plan_integrity');
  });

  it('blocks Preview when an explicit dbt selection has no executable resources', () => {
    const executionStateGraph = evaluateCanvasExecutionGraph({
      registeredStrategy: dbtPreviewStrategy('2'.repeat(64)),
      canonicalNodes: [
        {
          id: 'source.analytics.raw.orders',
          name: 'raw_orders',
          pluginId: 'dvt',
          kind: 'dvt:source',
          role: 'input',
          status: 'idle',
          tags: [],
        },
        ordersModel,
      ],
      canonicalEdges: [],
      selectionIntent: {
        mode: 'explicit',
        nodeIds: ['source.analytics.raw.orders'],
      },
      workspaceNodeIds: ['source.analytics.raw.orders', 'model.analytics.orders'],
      graphDraftCanvasId: null,
    });
    const executionState = deriveCanvasExecutionState({
      graph: executionStateGraph,
      runAdmission: { allowed: true },
      currentPlan: null,
      lastPlannedDraftSignature: null,
      latestPreviewOutcome: null,
    });

    expect(executionStateGraph.canPlanGraph).toBe(false);
    expect(executionStateGraph.failure?.cause).toBe('execution_selection_unavailable');
    expect(presentPlanRunReadiness(executionState.planRunReadiness, 'en').summary).toBe(
      'Execution selection contains unavailable or non-executable resources. Open Problems to update the selection before previewing.'
    );
    expect(presentPlanRunReadiness(executionState.planRunReadiness, 'es').summary).toBe(
      'La selección incluye elementos que no se pueden ejecutar. Abre Problemas para revisar la selección antes de crear la vista previa.'
    );
    expect(executionState.planRunReadiness.blockers).toContain('plan_integrity');
  });
});
