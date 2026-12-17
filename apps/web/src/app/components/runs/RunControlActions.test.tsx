// @vitest-environment jsdom

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RunControlActions } from './RunControlActions';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';

describe('RunControlActions', () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
  });

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
    }
    container?.remove();
    container = null;
    root = null;
    useApplicationLanguageStore.getState().configureApplicationLanguage('en');
  });

  async function renderActions(
    props: Partial<React.ComponentProps<typeof RunControlActions>> = {}
  ): Promise<void> {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    (
      globalThis as typeof globalThis & {
        IS_REACT_ACT_ENVIRONMENT?: boolean;
      }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => {
      root?.render(
        <RunControlActions
          runId="run_1"
          availability={{
            cancel: { available: true },
            recover: { available: false, reason: 'run_active' },
          }}
          activity={null}
          outcome={null}
          failure={null}
          onCancel={vi.fn()}
          onRecover={vi.fn()}
          {...props}
        />
      );
    });
  }

  it('fails closed when backend availability is absent', async () => {
    await renderActions({ availability: undefined });
    expect(container?.querySelector('[data-slot="run-control-actions"]')).toBeNull();
  });

  it('omits a terminal cancellation in the detail while keeping the permitted recovery', async () => {
    await renderActions({
      compact: false,
      availability: {
        cancel: { available: false, reason: 'run_terminal' },
        recover: { available: true },
      },
    });
    expect(container?.querySelector('[data-slot="run-cancel-action"]')).toBeNull();
    expect(
      container?.querySelector<HTMLButtonElement>('[data-slot="run-recover-action"]')?.disabled
    ).toBe(false);
  });

  it('enables only backend-authorized actions and exposes the unavailable reason', async () => {
    await renderActions();

    const cancel = container?.querySelector<HTMLButtonElement>('[data-slot="run-cancel-action"]');
    const recover = container?.querySelector<HTMLButtonElement>('[data-slot="run-recover-action"]');
    expect(cancel?.disabled).toBe(false);
    expect(recover?.disabled).toBe(true);
    expect(recover?.getAttribute('aria-description')).toContain('fails or is cancelled');
  });

  it('renders localized command labels and disables concurrent commands', async () => {
    await renderActions({
      locale: 'es-ES',
      compact: false,
      activity: { action: 'cancel', runId: 'run_1' },
    });

    expect(container?.textContent).toContain('Cancelar ejecución');
    expect(container?.textContent).toContain('Ejecutar el plan de nuevo');
    expect(
      container
        ?.querySelector<HTMLButtonElement>('[data-slot="run-recover-action"]')
        ?.getAttribute('aria-label')
    ).toBe('Ejecutar el plan de nuevo');
    expect(
      container?.querySelector<HTMLButtonElement>('[data-slot="run-cancel-action"]')?.disabled
    ).toBe(true);
  });

  it('reacts to the application language when no local locale override is supplied', async () => {
    await renderActions({ compact: false });
    expect(container?.textContent).toContain('Cancel run');
    expect(container?.textContent).toContain('Run plan again');

    await act(async () => {
      useApplicationLanguageStore.getState().configureApplicationLanguage('es');
    });

    expect(container?.textContent).toContain('Cancelar ejecución');
    expect(container?.textContent).toContain('Ejecutar el plan de nuevo');
    expect(
      container
        ?.querySelector<HTMLButtonElement>('[data-slot="run-recover-action"]')
        ?.getAttribute('aria-description')
    ).toContain('plan');
  });

  it('announces the new run identity without implying that the source run resumed', async () => {
    await renderActions({
      locale: 'es',
      availability: {
        cancel: { available: false, reason: 'run_terminal' },
        recover: { available: true },
      },
      outcome: {
        action: 'recover',
        runId: 'run_1',
        receipt: {
          contractVersion: 'v1',
          sourceRunId: 'run_1',
          recoveryRunId: 'run_2',
          accepted: true,
        },
      },
    });

    expect(container?.querySelector('[data-slot="run-control-feedback"]')?.textContent).toBe(
      'Nueva ejecución iniciada: run_2.'
    );
  });

  it.each([
    ['source_context_untrusted', 'en', 'cannot be verified'],
    ['source_plan_unavailable', 'en', 'execution plan is no longer available'],
    ['source_adapter_unavailable', 'en', 'runtime adapter is not configured'],
    ['recovery_evidence_unknown', 'es', 'Abre la ejecución'],
  ] as const)(
    'explains why recovery is unavailable for %s',
    async (reason, locale, description) => {
      await renderActions({
        locale,
        availability: {
          cancel: { available: false, reason: 'run_terminal' },
          recover: { available: false, reason },
        },
      });

      expect(
        container
          ?.querySelector<HTMLButtonElement>('[data-slot="run-recover-action"]')
          ?.getAttribute('aria-description')
      ).toContain(description);
    }
  );

  it('explains when cancellation is waiting for authoritative runtime dispatch', async () => {
    await renderActions({
      availability: {
        cancel: { available: false, reason: 'dispatch_pending' },
        recover: { available: false, reason: 'run_active' },
      },
    });

    expect(
      container
        ?.querySelector<HTMLButtonElement>('[data-slot="run-cancel-action"]')
        ?.getAttribute('aria-description')
    ).toContain('after runtime dispatch completes');
  });
});
