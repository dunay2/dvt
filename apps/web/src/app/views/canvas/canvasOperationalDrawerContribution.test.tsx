/** Owned concern: prove Canvas operational drawer read-model projection. */
import { asIsoUtcString } from '@dvt/contracts';
import { describe, expect, it, vi } from 'vitest';

import type {
  OperationalDrawerDataSampleTab,
  OperationalDrawerTab,
} from '../../components/shell/operationalDrawerContributionStore';
import { buildCanvasShellProps, buildPlanRunReadiness } from './CanvasShell.testHarness';
import { buildCanvasOperationalDrawerContribution } from './canvasOperationalDrawerContribution';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';

describe('buildCanvasOperationalDrawerContribution', () => {
  it.each([
    ['completed', null, 'ready'],
    ['failed', null, 'ready'],
    ['cancelled', null, 'ready'],
    ['running', 'run-42', 'active'],
    ['pending', 'run-42', 'active'],
  ] as const)('uses the observed %s status for Run admission', (status, activeRunId, posture) => {
    const observedRun = { runId: 'run-42', status };
    const { runs } = buildCanvasOperationalDrawerContribution({
      allowData: false,
      canPlan: true,
      activeRunId: 'run-42',
      observedRun,
      canPlanGraph: true,
      canStartRun: true,
      planRunReadiness: buildPlanRunReadiness(),
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
    });
    expect(runs).toMatchObject({ activeRunId, observedRun, status: posture });
  });

  it('keeps an unresolved output actionable in Problems alongside independent blockers', () => {
    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: true,
      canPlanGraph: false,
      canStartRun: false,
      activeRunId: null,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
      planRunReadiness: {
        ...buildPlanRunReadiness(),
        status: 'blocked',
        blockers: ['plan_integrity', 'draft_saving'],
        diagnostic: {
          blocker: 'plan_integrity',
          message: 'Choose an output',
          outputCandidates: [
            { id: 'one', name: 'Orders' },
            { id: 'two', name: 'Categories' },
          ],
        },
      },
    });
    expect(contribution.problems.items.map((problem) => problem.id)).toEqual([
      'plan_integrity',
      'draft_saving',
    ]);
  });

  it('keeps SQL, History and Metrics alongside the current Data tab', () => {
    const props = buildCanvasShellProps();
    const operationDataTab: OperationalDrawerTab = {
      id: 'data:operation',
      label: 'Data',
      count: null,
    };
    const sqlTabs: readonly OperationalDrawerTab[] = [
      { id: 'sql', label: 'SQL', count: null },
      { id: 'sql:history', label: 'History', count: null },
      { id: 'sql:metrics', label: 'Metrics', count: null },
    ];
    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: false,
      activeRunId: null,
      canPlanGraph: false,
      canStartRun: false,
      planRunReadiness: props.chromeState.planRunReadiness,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
      operationDataTab,
      sqlTabs,
    });
    expect(contribution.tabs).toEqual([operationDataTab, ...sqlTabs]);
  });

  it.each([true, false])(
    'admits the operation data dock only when the surface permits data: %s',
    (allowData) => {
      const props = buildCanvasShellProps();
      const operationDataTab = {
        id: 'data:operation' as const,
        label: 'Data · operation',
        count: null,
        content: <div>Operation preview host</div>,
      };
      const contribution = buildCanvasOperationalDrawerContribution({
        allowData,
        canPlan: false,
        activeRunId: null,
        canPlanGraph: false,
        canStartRun: false,
        planRunReadiness: props.chromeState.planRunReadiness,
        onPreviewExecutionPlan: vi.fn(),
        onStartRun: vi.fn(),
        operationDataTab,
      });
      expect(contribution.tabs.find((tab) => tab.id === operationDataTab.id)).toBe(
        allowData ? operationDataTab : undefined
      );
    }
  );
  it('projects readiness blockers into actionable Problems without opening a lower tab', () => {
    const props = buildCanvasShellProps({
      chromeState: {
        canPlanGraph: true,
        canStartRun: false,
        planRunReadiness: buildPlanRunReadiness({
          blockers: ['plan_integrity', 'draft_saving'],
          summary: 'Preview required before running.',
        }),
      },
    });
    const onPreviewExecutionPlan = vi.fn();

    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: props.panels.userPermissions.canPlan,
      activeRunId: props.panels.activeRunId ?? null,
      canPlanGraph: props.chromeState.canPlanGraph,
      canStartRun: props.chromeState.canStartRun,
      planRunReadiness: props.chromeState.planRunReadiness,
      onPreviewExecutionPlan,
      onStartRun: vi.fn(),
    });

    expect(contribution.tabs).toEqual([]);
    expect(contribution.problems.items).toEqual([
      expect.objectContaining({
        id: 'plan_integrity',
        severity: 'warning',
        detail: 'Preview',
        action: expect.objectContaining({ label: 'Prepare execution preview' }),
      }),
      expect.objectContaining({
        id: 'draft_saving',
        severity: 'info',
        detail: resolveCanvasViewCopy('en').operationalDrawerDraftSavingBlocker,
        action: null,
      }),
    ]);
    expect(contribution.problems.items.map((problem) => problem.message)).toEqual([
      'Preview required before running.',
      resolveCanvasViewCopy('en').planStatusDraftSavingMessage,
    ]);
    expect(contribution.runs).toMatchObject({
      activeRunId: null,
      canStartRun: false,
      status: 'blocked',
    });
    expect(contribution.preview).toMatchObject({
      status: 'blocked',
      canPreview: true,
    });
  });

  it('keeps run and preview status compact when the graph is ready', () => {
    const props = buildCanvasShellProps({
      panels: {
        activeRunId: null,
      },
      chromeState: {
        canPlanGraph: true,
        canStartRun: true,
        planRunReadiness: buildPlanRunReadiness({
          blockers: [],
          status: 'ready',
          summary: 'Preview ready.',
        }),
      },
    });

    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: props.panels.userPermissions.canPlan,
      activeRunId: props.panels.activeRunId ?? null,
      canPlanGraph: props.chromeState.canPlanGraph,
      canStartRun: props.chromeState.canStartRun,
      planRunReadiness: props.chromeState.planRunReadiness,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
    });

    expect(contribution.tabs.map((tab) => tab.id)).toEqual([]);
    expect(contribution.problems.items).toEqual([]);
    expect(contribution.runs).toMatchObject({
      status: 'ready',
    });
    expect(contribution.preview).toMatchObject({
      status: 'ready',
    });
  });

  it('projects one stable data tab for every opened card', () => {
    const props = buildCanvasShellProps();
    const dataSampleTabs: readonly OperationalDrawerDataSampleTab[] = [
      {
        id: 'data:source-orders',
        dataSample: { status: 'loading', nodeName: 'warehouse_orders' },
      },
      {
        id: 'data:model-customers',
        dataSample: {
          status: 'ready',
          nodeName: 'curated_customers',
          sample: {
            contractVersion: 1,
            connectionId: 'postgresql-local',
            objectId: 'relation/dvt/public/curated_customers',
            columns: [{ name: 'record_id', type: 'integer', nullable: false }],
            rows: [{ values: ['1'] }, { values: ['2'] }],
            limit: 20,
            truncated: false,
            provenance: {
              mode: 'live',
              sourceRefs: [
                {
                  schemaVersion: 'connected-source-ref.v1',
                  connectionRef: {
                    schemaVersion: 'connection-ref.v1',
                    connectionId: 'postgresql-local',
                    provider: 'postgres',
                  },
                  sourceObjectId: 'relation/dvt/public/curated_customers',
                },
              ],
              queriedAt: asIsoUtcString('2026-09-03T10:00:00.000Z'),
              limit: 20,
              navigation: 'bounded-first-page',
            },
          },
        },
      },
    ];

    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: props.panels.userPermissions.canPlan,
      activeRunId: null,
      canPlanGraph: props.chromeState.canPlanGraph,
      canStartRun: props.chromeState.canStartRun,
      planRunReadiness: props.chromeState.planRunReadiness,
      dataSampleTabs,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
    });

    expect(contribution.tabs.filter((tab) => tab.id.startsWith('data:'))).toEqual([
      {
        id: 'data:source-orders',
        label: 'warehouse_orders',
        count: null,
        dataSample: dataSampleTabs[0]!.dataSample,
      },
      {
        id: 'data:model-customers',
        label: 'curated_customers',
        count: null,
        dataSample: dataSampleTabs[1]!.dataSample,
      },
    ]);
  });

  it('projects blocked selection recovery without admitting Preview', () => {
    const props = buildCanvasShellProps();
    const recoveryCommands = {
      discardUnavailable: vi.fn(),
      useWorkspaceScope: vi.fn(),
      refreshAnalysis: vi.fn(),
    };
    const selectionRecovery = {
      queryRail: 'CollectCanvasExecutionSelection' as const,
      commandRail: 'RecoverCanvasExecutionSelection' as const,
      status: 'blocked' as const,
      selectionMode: 'explicit' as const,
      requestedRootNodeIds: ['model.removed', 'model.orders'],
      unavailableRootNodeIds: ['model.removed'],
      nonExecutableRootNodeIds: [],
      derivedDependencyNodeIds: [],
      admittedScopeNodeIds: [],
      lastPreviewRevision: 'analysis-sha-1',
      canDiscardUnavailable: true,
      canUseWorkspaceScope: true,
      canRefreshAnalysis: true,
      pendingStrategy: null,
      receipt: null,
      failure: null,
    };

    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: props.panels.userPermissions.canPlan,
      activeRunId: null,
      canPlanGraph: false,
      canStartRun: false,
      planRunReadiness: props.chromeState.planRunReadiness,
      selectionRecovery,
      selectionRecoveryCommands: recoveryCommands,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
    });

    expect(contribution.tabs.map((tab) => tab.id)).toEqual([]);
    expect(contribution.problems.items).toContainEqual(
      expect.objectContaining({
        id: 'execution_selection',
        severity: 'warning',
        message: 'A preview cannot be created with the current selection.',
      })
    );
    expect(contribution.preview).toMatchObject({
      status: 'blocked',
      canPreview: false,
      selectionRecovery: { model: selectionRecovery, commands: recoveryCommands },
    });
  });

  it('projects the complete Spanish drawer contribution without English presentation copy', () => {
    const props = buildCanvasShellProps({
      chromeState: {
        canPlanGraph: true,
        canStartRun: false,
        planRunReadiness: buildPlanRunReadiness({
          blockers: ['plan_integrity', 'authorization_denied'],
          summary: 'Se requiere una vista previa antes de ejecutar.',
        }),
      },
    });
    const copy = resolveCanvasViewCopy('es');

    const contribution = buildCanvasOperationalDrawerContribution({
      allowData: true,
      canPlan: props.panels.userPermissions.canPlan,
      activeRunId: null,
      canPlanGraph: props.chromeState.canPlanGraph,
      canStartRun: props.chromeState.canStartRun,
      planRunReadiness: props.chromeState.planRunReadiness,
      copy,
      selectionRecoveryMessages: copy,
      onPreviewExecutionPlan: vi.fn(),
      onStartRun: vi.fn(),
    });

    expect(contribution).toMatchObject({
      title: 'Operaciones del Flow',
      copy: {
        problemsAriaLabel: 'Problemas del Flow',
        noProblemsMessage: 'No hay problemas actuales en el Flow.',
        previewAction: 'Preparar vista previa',
        tabsAriaLabel: 'Cajón operativo del Flow',
        severity: { info: 'Información', warning: 'Advertencia', error: 'Error' },
      },
      tabs: [],
    });
    expect(contribution.problems.items.map((problem) => problem.detail)).toEqual([
      'Vista previa',
      'Autorización denegada',
    ]);
    expect(contribution.problems.items[0]?.action?.label).toBe('Preparar vista previa');
  });
});
