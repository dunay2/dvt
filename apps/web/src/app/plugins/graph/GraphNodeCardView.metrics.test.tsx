// @vitest-environment jsdom

import { fireEvent } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { GraphNodeCardView } from './GraphNodeCardView';
import { BASE_PROPS, setupGraphCard } from './graphNodeCard.test-support';

describe('Graph node card metric actions', () => {
  const harness = setupGraphCard();

  it('opens Code from the file metric without bubbling to the node card', () => {
    const onOpenCode = vi.fn();
    const onCardClick = vi.fn();
    harness.render(
      <div onClick={onCardClick}>
        <GraphNodeCardView
          {...BASE_PROPS}
          cardModel={{
            ...BASE_PROPS.cardModel,
            metrics: [
              {
                id: 'code',
                label: 'Código',
                value: 'Archivo',
                detail: 'El código está en models/sources/src_public.yml.',
              },
            ],
          }}
          onOpenCode={onOpenCode}
        />
      </div>
    );

    const fileAction = harness.container.querySelector<HTMLButtonElement>(
      '[data-slot="graph-node-metric-hotspot"]'
    );
    expect(fileAction?.tagName).toBe('BUTTON');

    act(() => {
      fireEvent.click(fileAction!);
    });

    expect(onOpenCode).toHaveBeenCalledOnce();
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('renders the card without its available measurements by default', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          metrics: [{ id: 'duration', label: 'Duration', value: '4.2s' }],
          operationalMetrics: [{ id: 'rows', label: 'Rows', value: '27' }],
        }}
      />
    );
    expect(harness.container.querySelector('[data-slot="graph-node-operational-rail"]')).toBeNull();
    expect(harness.container.textContent).not.toContain('4.2s');
    expect(harness.container.querySelector('[data-slot="graph-node-card-title"]')).not.toBeNull();
  });

  it('opens operational details from the rail without bubbling to the node card', () => {
    const onOpenOperationalDetails = vi.fn();
    const onCardClick = vi.fn();

    harness.render(
      <div onClick={onCardClick}>
        <GraphNodeCardView
          {...BASE_PROPS}
          showOperationalMetrics
          cardModel={{
            ...BASE_PROPS.cardModel,
            operationalMetrics: [
              { id: 'freshness', label: 'Freshness', value: '12 min' },
              { id: 'size', label: 'Size', value: '18.2 GB' },
            ],
            operationalDetail: {
              title: 'Orders model health',
              ariaLabel: 'Open Orders model health metrics',
              rows: [
                { id: 'freshness', label: 'Freshness', value: '12 min' },
                { id: 'size', label: 'Size', value: '18.2 GB' },
              ],
            },
          }}
          onOpenOperationalDetails={onOpenOperationalDetails}
        />
      </div>
    );

    const rail = harness.container.querySelector<HTMLButtonElement>(
      '[data-slot="graph-node-operational-rail"]'
    );
    expect(rail).not.toBeNull();
    expect(rail?.getAttribute('aria-label')).toBe('Open Orders model health metrics');
    act(() => {
      fireEvent.click(rail!);
    });

    expect(onOpenOperationalDetails).toHaveBeenCalledWith(
      {
        title: 'Orders model health',
        ariaLabel: 'Open Orders model health metrics',
        rows: [
          { id: 'freshness', label: 'Freshness', value: '12 min' },
          { id: 'size', label: 'Size', value: '18.2 GB' },
        ],
      },
      rail
    );
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('keeps the operational rail non-interactive when the detail model has no rows', () => {
    const onOpenOperationalDetails = vi.fn();
    const onCardClick = vi.fn();

    harness.render(
      <div onClick={onCardClick}>
        <GraphNodeCardView
          {...BASE_PROPS}
          showOperationalMetrics
          cardModel={{
            ...BASE_PROPS.cardModel,
            operationalMetrics: [{ id: 'rows', label: 'Rows', value: '3' }],
            operationalDetail: {
              title: 'Source health',
              ariaLabel: 'Open source health metrics',
              rows: [],
            },
          }}
          onOpenOperationalDetails={onOpenOperationalDetails}
        />
      </div>
    );

    const rail = harness.container.querySelector('[data-slot="graph-node-operational-rail"]');

    expect(rail).not.toBeNull();
    expect(rail?.tagName).toBe('DIV');
    expect(rail?.textContent).toBe('Rows3');

    act(() => {
      fireEvent.click(rail!);
    });

    expect(onOpenOperationalDetails).not.toHaveBeenCalled();
    expect(onCardClick).toHaveBeenCalledOnce();
  });
});
