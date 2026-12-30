// @vitest-environment jsdom
import { KNOWN_STEP_KINDS } from '@dvt/contracts';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { mockExecutionPlan } from '../../../testing/fixtures/mockDbtData';
import { makePlanRef } from '../../testing/contractTestUtils';
import type { PlanViewModel } from '../../types/plans';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { observePlanRunReadiness, type PlanRunReadinessArgs } from './canvasPlanReadiness';
import { deriveCanvasExecutionState } from './canvasExecutionState';
import { describePlanScope, presentPlanRunReadiness } from './canvasReadinessPresentation';

function persistedPlan(): PlanViewModel {
  return {
    ...mockExecutionPlan,
    preview: {
      ...mockExecutionPlan.preview!,
      persisted: { planRecordId: mockExecutionPlan.planId, canonicalPlanSha256: 'a'.repeat(64) },
    },
  };
}
function readinessFacts(overrides: Partial<PlanRunReadinessArgs> = {}): PlanRunReadinessArgs {
  return {
    runAdmission: { allowed: true },
    currentPlan: persistedPlan(),
    isCurrentPlanStale: false,
    previewProvenanceMismatch: false,
    executionAvailable: true,
    graphFailure: null,
    previewRejection: null,
    ...overrides,
  };
}

describe('canvasPlanReadiness', () => {
  it('only enables Run for the current reviewed Flow and every requested step', () => {
    const ids = ['gc', 'tf', 'orders'];
    const outputs = ids.map((id) => ({ id, name: id }));
    const selected = outputs.map(({ id, name }) => ({
      id,
      name,
      modelId: id,
      model: name,
      sources: ['sales'],
      target: 'qa.' + id,
    }));
    const graph = {
      executionStrategy: {
        kind: 'dvt_protected_preview',
        previewProfile: 'planner-generic-v1',
        sourceFamily: 'dvt',
      },
      outputReview: { canvasId: 'sales', outputs, selected, maxParallel: 2 },
      selectedNodeIds: ids,
      executionAvailable: true,
      canPlanGraph: true,
      draftSignature: 'revision',
      failure: null,
    } as const;
    const saved = persistedPlan();
    const plan: PlanViewModel = {
      ...saved,
      preview: {
        ...saved.preview,
        provenance: { kind: 'dvt-protected-workspace-graph', canvasId: 'sales' },
      },
      steps: ids.map((id) => ({
        id,
        name: id,
        type: KNOWN_STEP_KINDS.DVT_POSTGRES_OPERATIONAL_WORKLOAD,
        nodes: [id],
        policies: { concurrency: 2 },
      })),
    };
    const observe = (
      currentPlan: PlanViewModel,
      lastPlannedDraftSignature: string | null
    ): ReturnType<typeof deriveCanvasExecutionState>['planRunReadiness'] =>
      deriveCanvasExecutionState({
        graph,
        runAdmission: { allowed: true },
        currentPlan,
        lastPlannedDraftSignature,
        latestPreviewOutcome: null,
      }).planRunReadiness;
    expect(observe(plan, 'revision').status).toBe('ready');
    const differentLimit = {
      ...plan,
      steps: plan.steps.map((step, index) =>
        index === 0 ? { ...step, policies: { concurrency: 1 } } : step
      ),
    };
    expect(observe(differentLimit, 'revision').target).toBeNull();
    expect(observe(plan, 'edited').target).toBeNull();
    expect(observe(plan, null).target).toBeNull();
    expect(observe({ ...plan, steps: plan.steps.slice(1) }, 'revision')).toMatchObject({
      status: 'blocked',
      target: null,
    });
  });
  it('keeps output choices when a prepared branch is deselected', () => {
    const outputCandidates = [
      { id: 'one', name: 'Pares' },
      { id: 'two', name: 'Directo' },
    ];
    const state = deriveCanvasExecutionState({
      graph: {
        executionStrategy: {
          kind: 'dvt_protected_preview',
          previewProfile: 'planner-generic-v1',
          sourceFamily: 'dvt',
        },
        executionAvailable: true,
        canPlanGraph: false,
        selectedNodeIds: [],
        draftSignature: null,
        failure: { cause: 'protected_path_required', outputCandidates },
      },
      runAdmission: { allowed: true },
      currentPlan: persistedPlan(),
      lastPlannedDraftSignature: 'selected-pares',
      latestPreviewOutcome: null,
    });
    expect(state.planRunReadiness).toMatchObject({ previewState: 'stale', target: null });
    expect(
      presentPlanRunReadiness(state.planRunReadiness, 'es').diagnostic?.outputCandidates
    ).toEqual(outputCandidates);
  });

  it('uses physical tables only while the matching Preview is admitted', () => {
    const copy = resolveCanvasViewCopy('es');
    const output = { id: 'model', name: 'Orders' };
    const review = {
      canvasId: 'canvas',
      maxParallel: 1,
      outputs: [output],
      selected: [
        {
          ...output,
          modelId: output.id,
          model: output.name,
          sources: ['Orders source'],
          target: 'next.orders',
        },
      ],
    };
    const scope = (isCurrentPlanStale: boolean): ReturnType<typeof describePlanScope> => {
      const state = observePlanRunReadiness(readinessFacts({ isCurrentPlanStale }));
      const view = presentPlanRunReadiness(state, 'es', review);
      return describePlanScope(view.outputReview!, copy);
    };
    expect(scope(false)).toMatchObject({ inputs: 'raw.orders', targets: 'analytics.fct_sales' });
    expect(scope(true)).toMatchObject({ inputs: 'Orders source', targets: 'next.orders' });
  });

  it('carries only an admitted exact target and derives proof from the actual plan', () => {
    const plan = persistedPlan();
    const evaluation = observePlanRunReadiness(readinessFacts({ currentPlan: plan }));
    expect(evaluation).toMatchObject({ status: 'ready', target: { plan, planRef: plan.planRef } });
    expect(evaluation.target?.plan).toBe(plan);
    const invalid = observePlanRunReadiness(
      readinessFacts({ currentPlan: { ...plan, preview: undefined } })
    );
    expect(invalid).toMatchObject({
      status: 'blocked',
      target: null,
      previewState: 'not_persisted',
    });
  });

  it.each([
    ['required', { currentPlan: null }],
    ['stale', { isCurrentPlanStale: true }],
    ['plan_ref_unavailable', { currentPlan: { ...persistedPlan(), planRef: undefined } }],
    ['identity_mismatch', { previewProvenanceMismatch: true }],
    ['not_persisted', { currentPlan: { ...persistedPlan(), preview: undefined } }],
    ['ready', {}],
  ] as const)(
    'evaluates typed Preview state %s without localized prose',
    (previewState, overrides) => {
      const evaluation = observePlanRunReadiness(readinessFacts(overrides));
      expect(evaluation.previewState).toBe(previewState);
      expect(evaluation.status).toBe(previewState === 'ready' ? 'ready' : 'blocked');
      expect(evaluation).not.toHaveProperty('summary');
      expect(evaluation.diagnostic).toBeNull();
    }
  );

  it.each(['plan_id', 'plan_ref_id', 'missing_hash', 'missing_record'] as const)(
    'rejects incomplete or mismatched persisted proof: %s',
    (fault) => {
      const plan = persistedPlan();
      if (fault === 'plan_id') plan.planId = 'different-plan';
      if (fault === 'plan_ref_id')
        plan.planRef = makePlanRef({ ...plan.planRef!, planId: 'different-ref' });
      if (fault === 'missing_hash')
        plan.preview = {
          ...plan.preview!,
          persisted: { planRecordId: plan.planId, canonicalPlanSha256: '' },
        };
      if (fault === 'missing_record')
        plan.preview = {
          ...plan.preview!,
          persisted: { planRecordId: '', canonicalPlanSha256: 'a'.repeat(64) },
        };
      expect(observePlanRunReadiness(readinessFacts({ currentPlan: plan }))).toMatchObject({
        status: 'blocked',
        target: null,
        blockers: ['plan_integrity'],
      });
    }
  );

  it('accepts distinct canonical and executable hashes when persisted identity aligns', () => {
    const plan = persistedPlan();
    plan.planRef = makePlanRef({ ...plan.planRef!, sha256: 'b'.repeat(64) });
    expect(observePlanRunReadiness(readinessFacts({ currentPlan: plan })).status).toBe('ready');
  });

  it.each([
    'draft_saving',
    'draft_unavailable',
    'authorization_denied',
    'capability_mismatch',
  ] as const)('preserves current admission %s and never returns a target', (reason) => {
    const evaluation = observePlanRunReadiness(
      readinessFacts({
        runAdmission: { allowed: false, reason },
        currentPlan: null,
        executionAvailable: reason !== 'capability_mismatch',
      })
    );
    expect(evaluation).toMatchObject({ status: 'blocked', target: null, primaryBlocker: reason });
    expect(evaluation.blockers).toEqual([reason, 'plan_integrity']);
  });

  it('presents two admitted outputs as a choice and keeps the execution blocked', () => {
    const evaluation = observePlanRunReadiness(
      readinessFacts({
        currentPlan: null,
        graphFailure: {
          cause: 'protected_path_required',
          outputCandidates: [
            { id: 'one', name: 'Orders' },
            { id: 'two', name: 'Categories' },
          ],
        },
      })
    );
    const status = presentPlanRunReadiness(evaluation, 'es');
    expect(status.diagnostic?.message).toBe('Elige de 1 a 3 salidas para revisar el plan');
    expect(status.status).toBe('blocked');
  });

  it('keeps denial primary while retaining a cause-specific graph diagnostic', () => {
    const evaluation = observePlanRunReadiness(
      readinessFacts({
        runAdmission: { allowed: false, reason: 'authorization_denied' },
        currentPlan: null,
        graphFailure: { cause: 'protected_path_required' },
      })
    );
    const copy = resolveCanvasViewCopy('es');
    expect(presentPlanRunReadiness(evaluation, 'es')).toMatchObject({
      summary: copy.planStatusRunAuthorizationDeniedMessage,
      diagnostic: {
        blocker: 'plan_integrity',
        message: copy.previewProvenanceTransformPathRequiredMessage,
      },
    });
  });

  it('presentation preserves frozen admission facts and changes only language', () => {
    const evaluation = observePlanRunReadiness(readinessFacts({ currentPlan: null }));
    Object.freeze(evaluation.blockers);
    Object.freeze(evaluation);
    const before = structuredClone(evaluation);
    for (const language of ['en', 'es']) {
      expect(presentPlanRunReadiness(evaluation, language)).toMatchObject({
        status: 'blocked',
        summary: resolveCanvasViewCopy(language).planStatusPreviewRequiredMessage,
        blockers: ['plan_integrity'],
      });
    }
    expect(evaluation).toEqual(before);
  });

  it('a Preview rejection without trusted prose cannot describe a blocked target as ready', () => {
    const evaluation = observePlanRunReadiness(
      readinessFacts({
        previewRejection: {
          kind: 'preview',
          blocker: 'plan_integrity',
          diagnostic: { code: 'UNKNOWN_PREVIEW_OUTCOME' },
        },
      })
    );
    expect(evaluation).toMatchObject({ status: 'blocked', target: null });
    const copy = resolveCanvasViewCopy('en');
    expect(presentPlanRunReadiness(evaluation, 'en').summary).toBe(
      copy.planStatusPreviewRequiredMessage
    );
  });

  it('has no dormant capacity inputs or caller-supplied persisted-proof flags', () => {
    expectTypeOf<PlanRunReadinessArgs>().not.toHaveProperty('backpressure');
    expectTypeOf<PlanRunReadinessArgs>().not.toHaveProperty('adapterDegraded');
    expectTypeOf<PlanRunReadinessArgs>().not.toHaveProperty('hasPersistedPlanForRun');
  });
});
