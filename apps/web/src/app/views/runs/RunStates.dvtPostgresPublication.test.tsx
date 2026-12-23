// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { RunWorkspaceState } from './RunStates';
import { createRunPublicationSnapshot, confirmedOutput } from './test/runPublicationFixture';
import {
  buildWorkspace,
  createRunStatesHarness,
  selectRunDetailTab,
  setRunStatesLanguage,
} from './test/RunStatesHarness';

describe('RunStates DVT PostgreSQL publication evidence', () => {
  let harness: ReturnType<typeof createRunStatesHarness>;

  beforeEach(() => {
    setRunStatesLanguage('en');
    harness = createRunStatesHarness();
  });

  afterEach(() => {
    harness.cleanup();
  });

  it('shows the recorded PostgreSQL target in the summary even without a retained plan', async () => {
    await harness.render(
      <RunWorkspaceState workspace={buildWorkspace({ snapshot: createRunPublicationSnapshot() })} />
    );

    const text = harness.container.querySelector('[data-slot="run-itinerary-card"]')?.textContent;
    expect(text).toContain('dvt.orders_result');
    expect(text).toContain('Published target');
    expect(text).not.toContain('Persisted execution scope');
    expect(text).not.toContain('Source tables');
  });

  it('shows the outcome once, groups repeated reads and keeps navigation on every tab', async () => {
    const snapshot = createRunPublicationSnapshot({
      planId: 'plan-1',
      durationMs: 120,
      planSummary: {
        executor: 'postgres',
        nodeCount: 3,
        stepCount: 1,
        sourceTables: ['raw.orders', 'raw.orders'],
        sinkTables: ['planned.destination'],
      },
    });
    await harness.render(<RunWorkspaceState workspace={buildWorkspace({ snapshot })} />);
    const summary = harness.container.querySelector('[role="tabpanel"][data-state="active"]')!;
    expect(summary.textContent?.match(/raw\.orders/g)).toHaveLength(1);
    expect(summary.textContent).toContain('×2');
    expect(summary.textContent).toContain('120 ms');
    expect(summary.querySelector('details:not([open])')?.textContent).toContain('plan-1');
    expect(harness.container.querySelectorAll('[data-slot="run-detail-status"]')).toHaveLength(1);
    await selectRunDetailTab(harness.container, 'Result');
    expect(harness.container.querySelector('a[href="/runs"]')).toBeTruthy();
    expect(harness.container.querySelector('a[href="/canvas?runId=run-123"]')).toBeTruthy();
  });

  it('distinguishes intended tables from the actual publication', async () => {
    const snapshot = createRunPublicationSnapshot({
      planSummary: {
        executor: 'postgres',
        nodeCount: 2,
        stepCount: 1,
        sourceTables: ['raw.orders'],
        sinkTables: ['planned.destination'],
      },
    });
    await harness.render(<RunWorkspaceState workspace={buildWorkspace({ snapshot })} />);
    const text = harness.container.querySelector('[data-slot="run-itinerary-card"]')?.textContent;
    expect(text).toContain('raw.orders');
    expect(text).toContain('planned.destination');
    expect(text).toContain('dvt.orders_result');
    expect(text).toContain('Published target');
  });

  it.each([
    {
      language: 'es',
      result: 'Resultado',
      diagnostics: 'Diagnóstico y eventos',
      executable: 'SHA-256 del plan ejecutable',
      canonical: 'SHA-256 del plan canónico',
    },
    {
      language: 'en',
      result: 'Result',
      diagnostics: 'Diagnostics and events',
      executable: 'Executable plan SHA-256',
      canonical: 'Canonical plan SHA-256',
    },
  ] as const)(
    'labels both plan digests independently in $language',
    async ({ language, result, diagnostics, executable, canonical }) => {
      setRunStatesLanguage(language);
      const snapshot = createRunPublicationSnapshot({
        diagnostics: {
          runId: 'run-123',
          status: 'completed',
          planSha: 'd'.repeat(64),
          pointers: [],
        },
      });
      await harness.render(<RunWorkspaceState workspace={buildWorkspace({ snapshot })} />);
      await selectRunDetailTab(harness.container, result);
      expect(harness.container.textContent).toContain(executable + 'a'.repeat(64));
      await selectRunDetailTab(harness.container, diagnostics);
      expect(harness.container.textContent).toContain(canonical + 'd'.repeat(64));
    }
  );

  it('shows the immutable publication identity on the completed run result tab', async () => {
    const planSha = 'a'.repeat(64);
    const publicationToken = 'f'.repeat(64);

    await harness.render(
      <RunWorkspaceState
        workspace={buildWorkspace({
          snapshot: createRunPublicationSnapshot(),
        })}
      />
    );

    await selectRunDetailTab(harness.container, 'Result');

    expect(
      harness.container.querySelector('[data-slot="run-dvt-postgres-publication-card"]')
    ).not.toBeNull();
    expect(harness.container.textContent).toContain('dvt.orders_result');
    expect(harness.container.textContent).toContain('3');
    expect(harness.container.textContent).toContain('Created');
    expect(harness.container.textContent).toContain(planSha);
    expect(harness.container.textContent).toContain(publicationToken);
    expect(harness.container.textContent).not.toContain('Result evidence is not available yet');
  });

  it.each(['running', 'failed', 'cancelled'] as const)(
    'shows both confirmed targets while the Run is %s',
    async (status) => {
      const snapshot = createRunPublicationSnapshot({
        status,
        publications: [confirmedOutput('sink-1', 'gc', 'a'), confirmedOutput('sink-2', 'tf', 'b')],
      });
      await harness.render(
        <RunWorkspaceState
          workspace={buildWorkspace({ snapshot })}
          publicationRows={(id) => <span data-reader={id} />}
        />
      );
      const summary = harness.container.querySelector('[data-slot="run-itinerary-card"]')!;
      expect(summary.textContent).toContain('dvt.gc');
      expect(summary.textContent).toContain('dvt.tf');
      await selectRunDetailTab(harness.container, 'Result');
      const cards = Array.from(
        harness.container.querySelectorAll('[data-slot="run-dvt-postgres-publication-card"]')
      );
      expect(cards).toHaveLength(2);
      expect(cards[0]!.textContent).toContain('a'.repeat(64));
      expect(cards[1]!.textContent).toContain('b'.repeat(64));
      expect(
        [...harness.container.querySelectorAll('[data-reader]')].map((e) =>
          e.getAttribute('data-reader')
        )
      ).toEqual(['sink-1', 'sink-2']);
    }
  );

  it('places the optional row reader beside immutable evidence without requiring services', async () => {
    await harness.render(
      <RunWorkspaceState
        workspace={buildWorkspace({ snapshot: createRunPublicationSnapshot() })}
        publicationRows={() => (
          <section aria-label="Publication row reader">Explicit row request</section>
        )}
      />
    );

    await selectRunDetailTab(harness.container, 'Result');

    expect(harness.container.querySelector('[aria-label="Publication row reader"]')).not.toBeNull();
    expect(harness.container.textContent).toContain('dvt.orders_result');
    expect(harness.container.textContent).toContain('f'.repeat(64));
  });
});
