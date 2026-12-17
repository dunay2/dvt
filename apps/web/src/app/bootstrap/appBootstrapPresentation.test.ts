// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';

import { resolveAppBootstrapCopy } from './appBootstrapCopy';
import {
  BOOTSTRAP_STEP_ORDER,
  canCompleteBootstrapSteps,
  createBootstrapStepState,
  createInitialBootstrapStepState,
  formatBootstrapBuildDate,
  isBootstrapStepStartupAllowed,
  resolveBootstrapScreenPresentation,
  resolveBootstrapStepDetail,
  type BootstrapStep,
  type BootstrapStepState,
  type BootstrapStepStateById,
} from './appBootstrapPresentation';

function createCompleteBootstrapStepState(): BootstrapStepStateById {
  return {
    hydrate: createBootstrapStepState('hydrate', 'complete'),
    services: createBootstrapStepState('services', 'complete'),
    capabilities: createBootstrapStepState('capabilities', 'complete'),
    health: createBootstrapStepState('health', 'complete'),
    route: createBootstrapStepState('route', 'complete'),
  };
}

function withStepState(
  state: BootstrapStepStateById,
  step: BootstrapStep,
  stepState: BootstrapStepState
): BootstrapStepStateById {
  return {
    ...state,
    [step]: stepState,
  };
}

describe('appBootstrapPresentation', () => {
  it('derives the initial loading presentation without requiring the DOM', () => {
    const initialState = createInitialBootstrapStepState();
    const presentation = resolveBootstrapScreenPresentation(initialState);

    expect(BOOTSTRAP_STEP_ORDER.map((step) => initialState[step].status)).toEqual([
      'pending',
      'pending',
      'pending',
      'pending',
      'pending',
    ]);
    expect(presentation.state).toBe('loading');
    expect(presentation.title).toBe('Preparing Raven');
    expect(presentation.announcement).toEqual({
      label: 'Raven startup status',
      text: 'Preparing Raven',
      busy: true,
    });
    expect(presentation.progress).toMatchObject({
      percentage: 0,
      label: 'Startup progress',
    });
  });

  it('treats failed health as a settled failure when the route can render', () => {
    const state = {
      ...createCompleteBootstrapStepState(),
      health: createBootstrapStepState('health', 'failed', 'Request to /healthz failed (NETWORK)'),
    };
    const presentation = resolveBootstrapScreenPresentation(state);

    expect(canCompleteBootstrapSteps(state)).toBe(true);
    expect(presentation.state).toBe('complete');
    expect(presentation.progress.percentage).toBe(100);
    expect(presentation.steps.map((step) => step.status)).toEqual([
      'complete',
      'complete',
      'complete',
      'failed',
      'complete',
    ]);
  });

  it('keeps pending, blocked, and error steps out of allowed startup completion', () => {
    const completeState = createCompleteBootstrapStepState();

    expect(canCompleteBootstrapSteps(completeState)).toBe(true);
    expect(
      canCompleteBootstrapSteps(
        withStepState(completeState, 'route', createBootstrapStepState('route', 'pending'))
      )
    ).toBe(false);
    expect(
      canCompleteBootstrapSteps(
        withStepState(completeState, 'route', createBootstrapStepState('route', 'blocked'))
      )
    ).toBe(false);
    expect(
      canCompleteBootstrapSteps(
        withStepState(completeState, 'route', createBootstrapStepState('route', 'error'))
      )
    ).toBe(false);
  });

  it('owns the single status-to-startup-allowance rule', () => {
    expect(
      ['pending', 'complete', 'degraded', 'failed', 'blocked', 'error'].map((status) =>
        isBootstrapStepStartupAllowed(status as BootstrapStepState['status'])
      )
    ).toEqual([false, true, true, true, false, false]);
  });

  it.each([
    {
      name: 'uses the latest blocked detail as the aggregate blocked message',
      overrides: {
        capabilities: createBootstrapStepState('capabilities', 'blocked', 'Capabilities blocked.'),
        route: createBootstrapStepState('route', 'blocked', 'Route backend is not ready.'),
      },
      expected: {
        state: 'blocked',
        title: 'Raven is waiting for startup prerequisites',
        message: 'Route backend is not ready.',
      },
    },
    {
      name: 'lets startup errors take precedence over blockers',
      overrides: {
        health: createBootstrapStepState('health', 'blocked', 'Health probe still pending.'),
        route: createBootstrapStepState('route', 'error', 'Route failed while loading.'),
      },
      expected: {
        state: 'error',
        title: 'Raven could not finish startup',
        message: 'An unexpected startup error occurred.',
      },
    },
  ])('$name', ({ overrides, expected }) => {
    const presentation = resolveBootstrapScreenPresentation({
      ...createCompleteBootstrapStepState(),
      ...overrides,
    });

    expect(presentation.state).toBe(expected.state);
    expect(presentation.title).toBe(expected.title);
    expect(presentation.message).toBe(expected.message);
    expect(presentation.progress.percentage).toBe(60);
  });

  it('keeps default details and build metadata formatting in the presentation model', () => {
    expect(resolveBootstrapStepDetail('route', 'error')).toBe(
      'Preparing initial route failed during startup.'
    );
    expect(formatBootstrapBuildDate('2026-04-18T10:20:00.123Z')).toBe(
      '2026-04-18 10:20:00.123 UTC'
    );
    expect(formatBootstrapBuildDate('not-a-date')).toBe('not-a-date');
  });

  it('derives startup copy from the active locale catalog', () => {
    const spanishCopy = resolveAppBootstrapCopy('es-ES');
    const state = createInitialBootstrapStepState(spanishCopy);
    const presentation = resolveBootstrapScreenPresentation(state, spanishCopy);

    expect(presentation.title).toBe('Preparando Raven');
    expect(presentation.announcement.label).toBe('Estado de arranque de Raven');
    expect(presentation.steps[0]?.detail).toBe('Cargando la interfaz');
    expect(presentation.progress.label).toBe('Progreso de arranque');
    expect(resolveBootstrapStepDetail('route', 'error', spanishCopy)).toBe(
      'Preparando ruta inicial fallo durante el arranque.'
    );
  });
});
