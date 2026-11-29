// @vitest-environment jsdom

import { Database } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { resolveSourceCardAppearance } from '../../types/sourceCardAppearance';
import { GraphNodeCardView } from './GraphNodeCardView';
import {
  graphNodeCardLayoutClasses,
  graphNodeCardSurfaceClasses,
  graphNodeHealthBorderClasses,
} from './graphCardVisualTokens';
import { BASE_PROPS, setupGraphCard } from './graphNodeCard.test-support';

describe('Graph node card presentation', () => {
  const harness = setupGraphCard();

  it('uses only the selected Source details and scopes the chosen tint independently of health', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          operationalMetrics: [
            { id: 'rows', label: 'Rows', value: '125' },
            { id: 'size', label: 'Size', value: '8 KB' },
          ],
        }}
        sourceCardAppearance={resolveSourceCardAppearance({
          rows: true,
          qualifiedName: false,
          tags: false,
          color: '#7799aa',
        })}
        tags={[{ value: 'raw', label: 'Raw' }]}
      />
    );
    expect(harness.container.textContent).toContain('Rows125');
    expect(harness.container.textContent).not.toContain('Size');
    expect(harness.container.textContent).not.toContain('analytics');
    expect(harness.container.textContent).not.toContain('Raw');
    const card = harness.part('graph-node-card');
    expect(card.style.getPropertyValue('--source-card-color')).toBe('#7799aa');
    expect(card.className).toContain(graphNodeHealthBorderClasses.neutral);
  });

  it('uses a stable professional card width from graph visual tokens', () => {
    harness.render(<GraphNodeCardView {...BASE_PROPS} />);

    const card = harness.part('graph-node-card');

    expect(card.className).toContain('w-[24rem]');
    expect(card.className).toContain('min-w-[24rem]');
    expect(card.className).not.toContain('min-w-[220px]');
  });

  it('renders subtitle, tags, and operational rail without repeating the backing path', () => {
    const measurements = [
      { id: 'freshness', label: 'Freshness', value: '12 min' },
      { id: 'throughput', label: 'Throughput', value: '42 MB/min' },
      { id: 'size', label: 'Size', value: '18.2 GB' },
    ];
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        showOperationalMetrics
        cardModel={{
          title: 'Postgres · public',
          technicalName: 'src_public_orders',
          kindLabel: 'Source',
          subtitle: 'warehouse.public.orders',
          path: 'models/sources/src_public.yml',
          health: { label: 'Ready', tone: 'healthy' },
          metrics: [{ id: 'columns', label: 'Columns', value: '3' }],
          operationalMetrics: measurements,
          operationalDetail: {
            title: 'Postgres · public health',
            ariaLabel: 'Open Postgres · public health metrics',
            rows: measurements,
          },
          sourceIdentity: null,
          accentTone: 'source',
          titleDetail: null,
        }}
        tags={[
          { value: 'postgres', label: 'postgres' },
          { value: 'public', label: 'public' },
        ]}
      />
    );

    expect(harness.container.textContent).toContain('Postgres · public');
    expect(harness.container.textContent).toContain('Source');
    expect(harness.part('graph-node-card-kind').textContent).toBe('Source');
    expect(harness.container.textContent).not.toContain('src_public_orders');
    expect(harness.part('graph-node-card-title').getAttribute('title')).toBeNull();
    expect(harness.part('graph-node-card-header').textContent).toContain('warehouse.public.orders');
    expect(harness.container.textContent).not.toContain('models/sources/src_public.yml');
    expect(harness.container.textContent).toContain('postgres');
    expect(harness.part('graph-node-tag-list').getAttribute('data-tone')).toBe('source');
    expect(harness.container.textContent).toContain('Freshness');
    expect(harness.container.textContent).toContain('42 MB/min');
  });

  it('renders icon tone from the card model without inline colors', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          accentTone: 'source',
        }}
        icon={Database}
      />
    );

    const icon = harness.part('graph-node-card-icon');

    expect(icon.getAttribute('data-tone')).toBe('source');
    expect(icon.getAttribute('style')).toBeNull();
    expect(icon.getAttribute('class')).toContain(graphNodeCardLayoutClasses.iconTone.source);
  });

  it.each([
    ['healthy', 'Ready', graphNodeHealthBorderClasses.healthy, 'border-solid'],
    ['failed', 'Failed', graphNodeHealthBorderClasses.failed, 'border-dashed'],
    ['neutral', 'Draft', graphNodeHealthBorderClasses.neutral, 'border-solid'],
  ] as const)(
    'uses a %s health border without a visible status chip',
    (tone, label, borderClass, borderStyleClass) => {
      harness.render(
        <GraphNodeCardView
          {...BASE_PROPS}
          cardModel={{
            ...BASE_PROPS.cardModel,
            health: { label, tone },
          }}
        />
      );

      const card = harness.part('graph-node-card');
      expect(card.className).toContain(borderClass);
      expect(card.className).toContain(borderStyleClass);
      expect(card.className).toContain(graphNodeCardSurfaceClasses.root);
      expect(harness.container.querySelector('[data-slot="graph-node-status-chip"]')).toBeNull();
    }
  );

  it('keeps selection visible alongside the semantic health border', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        selected
        cardModel={{
          ...BASE_PROPS.cardModel,
          health: { label: 'Ready', tone: 'healthy' },
        }}
      />
    );

    const card = harness.part('graph-node-card');
    // Selection decorates the projected health; it must not replace a healthy border.
    expect(card.className).toContain(graphNodeHealthBorderClasses.healthy);
    expect(card.className).toContain(graphNodeCardSurfaceClasses.selected);
  });

  it('keeps overlay decoration on a separate layer from the semantic health border', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        overlayStyle={{ borderColor: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.08)' }}
        cardModel={{
          ...BASE_PROPS.cardModel,
          health: { label: 'Ready', tone: 'healthy' },
        }}
      />
    );

    const card = harness.part('graph-node-card');
    const overlay = harness.part('graph-node-overlay-border');

    expect(card.className).toContain(graphNodeHealthBorderClasses.healthy);
    expect(card.style.borderColor).toBe('');
    expect(card.style.backgroundColor).toBe('rgba(245, 158, 11, 0.08)');
    expect(overlay.style.borderColor).toBe('rgb(245, 158, 11)');
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
  });
});
