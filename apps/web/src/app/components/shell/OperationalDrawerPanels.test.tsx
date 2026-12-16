// @vitest-environment jsdom
import { asIsoUtcString } from '@dvt/contracts';
import { fireEvent, getAllByRole, getByRole } from '@testing-library/dom';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BottomOperationalDrawerBody,
  BottomOperationalProblemsPanel,
} from './OperationalDrawerPanels';
import type { OperationalDrawerContribution } from './operationalDrawerContributionStore';
import { OperationalDrawerTabPanel } from './OperationalDrawerPanelPrimitives';

function buildCanvasOperationalDrawerContribution(
  overrides?: Partial<OperationalDrawerContribution>
): OperationalDrawerContribution {
  return {
    source: 'canvas',
    title: 'Flow operations',
    copy: {
      problemsAriaLabel: 'Flow problems',
      noProblemsMessage: 'No current Flow problems.',
      previewAction: 'Create Execution Preview',
      dataAriaLabel: 'Source data sample',
      dataIdleMessage: 'Open a source sample.',
      dataLoadingTemplate: 'Loading {nodeName}.',
      dataEmptyTemplate: '{nodeName} returned no rows.',
      dataConnectionNotFoundTemplate: 'Connection missing for {nodeName}.',
      dataSourceObjectNotFoundTemplate: 'Object missing for {nodeName}.',
      dataUnavailableTemplate: 'Sample unavailable for {nodeName}.',
      dataUnknownErrorTemplate: 'Sample failed for {nodeName}.',
      dataCaptionTemplate: 'Sample from {nodeName}',
      dataNullValue: 'NULL',
      dataRefreshAction: 'Refresh',
      dataQueriedAtLabel: 'Queried at',
      dataBoundedLiveTemplate: 'Up to {limit} rows · First page only · No guaranteed row order.',
      tabsAriaLabel: 'Flow operational drawer',
      severity: { info: 'Info', warning: 'Warning', error: 'Error' },
    },
    tabs: [],
    problems: {
      items: [
        {
          id: 'plan_integrity',
          severity: 'warning',
          message: 'Preview required before running.',
          detail: 'Execution Preview integrity',
        },
      ],
    },
    runs: {
      activeRunId: 'run-42',
      canStartRun: false,
      onStartRun: vi.fn(),
      status: 'active',
    },
    preview: {
      status: 'blocked',
      canPreview: true,
      onPreviewExecutionPlan: vi.fn(),
      selectionRecovery: null,
    },
    ...overrides,
  };
}

describe('OperationalDrawerPanels', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    (
      globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('mounts on demand, preserves a retained editor and releases it when retention ends', () => {
    function show(active: boolean, retainOnHide: boolean): HTMLTextAreaElement | null {
      act(() =>
        root.render(
          <OperationalDrawerTabPanel active={active} retainOnHide={retainOnHide} tabId="sql">
            <textarea />
          </OperationalDrawerTabPanel>
        )
      );
      return container.querySelector('textarea');
    }
    expect(show(false, true)).toBeNull();
    const editor = show(true, true);
    expect(editor).not.toBeNull();
    expect(show(false, true)).toBe(editor);
    expect(show(true, true)).toBe(editor);
    expect(show(false, false)).toBeNull();
    expect(show(false, true)).toBeNull();
  });

  it('renders a bounded source sample as an accessible data table', async () => {
    const onRefresh = vi.fn();
    const longPayload = '{"runId":"run_019fc867-d439-7319-995f-4af3457311ba","planId":"5579993a"}';
    const contribution = buildReadySourceSampleContribution(onRefresh, longPayload);

    await act(async () => {
      root.render(
        <BottomOperationalDrawerBody activeTab="data:orders" contribution={contribution} />
      );
    });
    expectSourceSampleSummary(container);
    const table = expectSourceSampleTable(container, longPayload);
    expectSourceSampleProvenance(container);
    expect(onRefresh).not.toHaveBeenCalled();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-slot="data-sample-refresh"]')?.click()
    );
    expect(onRefresh).toHaveBeenCalledOnce();
    const ready = contribution.tabs.find((tab) => tab.id === 'data:orders')?.dataSample;
    if (ready?.status !== 'ready') throw new Error('Expected a ready sample fixture');
    await act(async () =>
      root.render(
        <BottomOperationalDrawerBody
          activeTab="data:orders"
          contribution={{
            ...contribution,
            tabs: [
              {
                id: 'data:orders',
                label: 'orders',
                count: null,
                onRefresh,
                dataSample: { ...ready, refreshing: true },
              },
            ],
          }}
        />
      )
    );
    expect(container.querySelector('[data-slot="bottom-operational-data-table"]')).toBe(table);
    expect(
      container.querySelector('[data-slot="data-sample-refresh"]')?.getAttribute('aria-busy')
    ).toBe('true');
    expect(
      container.querySelector('[data-slot="live-preview-facts"] time')?.getAttribute('datetime')
    ).toBe('2026-08-17T10:00:00.000Z');
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-slot="data-sample-refresh"]')?.click()
    );
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it('keeps loading, ready, and failure states isolated per card tab', async () => {
    const baseContribution = buildCanvasOperationalDrawerContribution();
    const ordersTab = {
      id: 'data:orders' as const,
      label: 'orders',
      count: null,
      dataSample: { status: 'loading' as const, nodeName: 'orders' },
    };
    const customersTab = {
      id: 'data:customers' as const,
      label: 'customers',
      count: null,
      dataSample: {
        status: 'error' as const,
        nodeName: 'customers',
        reason: 'unavailable' as const,
      },
    };

    await act(async () => {
      root.render(
        <BottomOperationalDrawerBody
          activeTab="data:orders"
          contribution={{
            ...baseContribution,
            tabs: [...baseContribution.tabs, ordersTab, customersTab],
          }}
        />
      );
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Loading orders.');
    expect(container.textContent).not.toContain('Could not read customers.');

    await act(async () => {
      root.render(
        <BottomOperationalDrawerBody
          activeTab="data:customers"
          contribution={{
            ...baseContribution,
            tabs: [...baseContribution.tabs, ordersTab, customersTab],
          }}
        />
      );
    });
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Sample unavailable for customers.'
    );
    expect(container.textContent).not.toContain('Loading orders.');

    await act(async () => {
      root.render(
        <BottomOperationalDrawerBody
          activeTab="data:orders"
          contribution={{
            ...baseContribution,
            tabs: [
              ...baseContribution.tabs,
              {
                ...ordersTab,
                dataSample: {
                  status: 'ready',
                  nodeName: 'orders',
                  sample: {
                    contractVersion: 1,
                    connectionId: 'postgresql-local',
                    objectId: 'relation/dvt/public/orders',
                    columns: [{ name: 'order_id', type: 'integer', nullable: false }],
                    rows: [],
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
                          sourceObjectId: 'relation/dvt/public/orders',
                        },
                      ],
                      queriedAt: asIsoUtcString('2026-08-17T10:00:00.000Z'),
                      limit: 20,
                      navigation: 'bounded-first-page',
                    },
                  },
                },
              },
              customersTab,
            ],
          }}
        />
      );
    });
    expect(container.textContent).toContain('orders returned no rows.');
    expect(container.querySelector('[data-slot="data-sample-summary"]')?.textContent).toContain(
      '0 rows'
    );
    expect(container.querySelector('[data-slot="data-sample-summary"]')?.textContent).toContain(
      '1 column'
    );
    expect(container.querySelector('thead')?.textContent).toContain('order_id');
    expect(container.querySelector('thead')?.textContent).not.toContain('integer');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(0);
    expect(container.textContent).not.toContain('Could not read customers.');
  });

  it('keeps explicit refresh disabled while its query is loading', async () => {
    const onRefresh = vi.fn();
    await act(async () => {
      root.render(
        <BottomOperationalDrawerBody
          activeTab="data:orders"
          contribution={buildCanvasOperationalDrawerContribution({
            tabs: [
              {
                id: 'data:orders',
                label: 'orders',
                count: null,
                onRefresh,
                dataSample: { status: 'loading', nodeName: 'orders' },
              },
            ],
          })}
        />
      );
    });
    const button = container.querySelector<HTMLButtonElement>('[data-slot="data-sample-refresh"]')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('aria-busy')).toBe('true');
    button.focus();
    expect(document.activeElement).toBe(button);
    await act(async () => {
      fireEvent.click(button);
    });
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('shows the blocked preview once in Problems', async () => {
    const contribution = buildCanvasOperationalDrawerContribution();

    await act(async () => {
      root.render(<BottomOperationalProblemsPanel contribution={contribution} />);
    });

    expect(container.textContent).toContain('Preview required before running.');
    expect(container.textContent).toContain('Execution Preview integrity');
    expect(container.textContent).not.toContain('plan_integrity');
    expect(
      container.querySelector('[data-slot="bottom-operational-problem-severity"]')?.textContent
    ).toBe('Warning');

    await act(async () => {
      root.render(<BottomOperationalDrawerBody activeTab={null} contribution={contribution} />);
    });
    expect(container.textContent).toBe('');
  });

  it('renders no drawer content without a route contribution', async () => {
    await act(async () => {
      root.render(<BottomOperationalDrawerBody activeTab={null} contribution={null} />);
    });

    expect(container.textContent).toBe('');
  });
});

function buildReadySourceSampleContribution(
  onRefresh: () => void,
  longPayload: string
): OperationalDrawerContribution {
  return buildCanvasOperationalDrawerContribution({
    tabs: [
      {
        id: 'data:orders',
        label: 'orders',
        count: null,
        onRefresh,
        dataSample: {
          status: 'ready',
          nodeName: 'orders',
          sample: {
            contractVersion: 1,
            connectionId: 'postgresql-local',
            objectId: 'relation/dvt/public/orders',
            columns: [
              { name: 'order_id', type: 'integer', nullable: false },
              { name: 'customer', type: 'text', nullable: true },
            ],
            rows: [{ values: ['1', longPayload] }, { values: ['2', null] }],
            limit: 20,
            truncated: true,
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
                  sourceObjectId: 'relation/dvt/public/orders',
                },
              ],
              queriedAt: asIsoUtcString('2026-08-17T10:00:00.000Z'),
              limit: 20,
              navigation: 'bounded-first-page',
            },
          },
        },
      },
    ],
  });
}

function expectSourceSampleSummary(container: HTMLElement): void {
  const summary = container.querySelector('[data-slot="data-sample-summary"]');
  if (!summary) throw new Error('Expected the sample summary');
  expect(summary.closest('header')?.querySelector('h2')?.textContent).toBe('Sample from orders');
  expect(
    container
      .querySelector('[data-slot="data-sample-refresh"]')
      ?.closest('[data-slot="data-grid-toolbar"]')
  ).not.toBeNull();
  expect(container.querySelector('[data-slot="bottom-operational-drawer-data"] h3')).toBeNull();
  expect(summary.textContent).toBe('2 rows · 2 columns · More rows available');
  expect(container.querySelector('[data-slot="data-grid-toolbar"]')?.textContent).not.toContain(
    'loaded rows'
  );
}

function expectSourceSampleTable(container: HTMLElement, longPayload: string): HTMLElement {
  const table = getByRole(container, 'table', { name: 'Sample from orders' });
  expect(table.querySelector('thead')?.textContent).not.toContain('integer');
  expect(table.querySelector('caption')?.textContent).toBe('Sample from orders');
  const headers = getAllByRole(table, 'columnheader');
  expect(headers).toHaveLength(3);
  expect(getByRole(headers[1]!, 'button', { name: 'order_id' })).toBeTruthy();
  expect(getByRole(headers[2]!, 'button', { name: 'customer' })).toBeTruthy();
  const longValue = Array.from(
    table.querySelectorAll<HTMLElement>('[data-slot="bottom-operational-data-value"][title]')
  ).find((value) => value.getAttribute('title') === longPayload);
  if (!longValue) throw new Error('Expected the complete long sample value');
  expect(longValue.textContent).toBe(longPayload);
  expect(longValue.getAttribute('title')).toBe(longPayload);
  expect(longValue.getAttribute('aria-label')).toBe(longPayload);
  expect(table.textContent).toContain('NULL');
  return table;
}

function expectSourceSampleProvenance(container: HTMLElement): void {
  const facts = container.querySelector('[data-slot="live-preview-facts"]');
  if (!facts) throw new Error('Expected the live source sample provenance');
  expect(facts.closest('header')?.querySelector('h2')?.textContent).toBe('Sample from orders');
  expect(facts.textContent).toContain('LIVE');
  expect(facts.textContent).toContain('PostgreSQL');
  expect(facts.querySelector('details')?.open).toBe(false);
  expect(facts.querySelector('summary')?.textContent).not.toContain('postgresql-local');
  expect(facts.querySelector('details li')?.textContent).toContain('postgresql-local');
  expect(facts.querySelector('time')?.dateTime).toBe('2026-08-17T10:00:00.000Z');
}
