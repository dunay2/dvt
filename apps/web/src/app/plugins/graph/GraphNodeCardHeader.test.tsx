// @vitest-environment jsdom

import { fireEvent, within } from '@testing-library/dom';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { GraphNodeCardView } from './GraphNodeCardView';
import { BASE_PROPS, setupGraphCard } from './graphNodeCard.test-support';

describe('Graph node card header and identity', () => {
  const harness = setupGraphCard();

  function renderSourceIdentity(connectionName: string): HTMLElement {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          title: 'orders',
          sourceIdentity: {
            ariaLabel: 'Ver identidad de origen de orders',
            rows: [
              { id: 'database', label: 'Base de datos', value: 'analytics' },
              { id: 'connection', label: 'Conexión', value: connectionName },
              { id: 'schema', label: 'Esquema', value: 'erp' },
              { id: 'user', label: 'Usuario', value: 'warehouse_reader' },
            ],
          },
        }}
      />
    );
    return within(harness.container).getByLabelText('Ver identidad de origen de orders');
  }

  it('keeps execution selection and redundant node actions out of the card header', () => {
    harness.render(<GraphNodeCardView {...BASE_PROPS} />);

    expect(harness.container.querySelector('[data-slot="graph-node-card-play"]')).toBeNull();
    expect(harness.container.querySelector('[data-slot="graph-node-card-actions"]')).toBeNull();
    expect(harness.container.querySelector('[data-slot="graph-node-status-chip"]')).toBeNull();
  });

  it('edits materialization through the supplied control without opening or dragging the card', async () => {
    const change = vi.fn();
    const open = vi.fn();
    harness.render(
      <div onDoubleClick={open} onPointerDown={open}>
        <GraphNodeCardView
          {...BASE_PROPS}
          cardModel={{
            ...BASE_PROPS.cardModel,
            metrics: [
              {
                id: 'materialization',
                label: 'Materialization',
                value: 'view',
                placement: 'header',
                icon: 'eye',
              },
            ],
          }}
          materializationControl={{
            label: 'Materialización',
            value: 'view',
            options: [
              { value: 'view', label: 'Vista' },
              { value: 'table', label: 'table' },
            ],
            onChange: change,
          }}
        />
      </div>
    );
    const trigger = within(harness.container).getByRole('button', {
      name: /^Vista.*Materialización$/,
    });
    expect(harness.container.querySelector('select')).toBeNull();
    expect(trigger.querySelector('[data-icon="eye"]')).not.toBeNull();
    await act(async () => {
      fireEvent.doubleClick(trigger);
      fireEvent.keyDown(trigger, { key: 'Enter' });
    });
    const option = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(
      (item) => item.textContent === 'table'
    )!;
    expect(option).not.toBeUndefined();
    act(() => {
      fireEvent.click(option);
    });
    expect(change).toHaveBeenCalledExactlyOnceWith('table');
    expect(open).not.toHaveBeenCalled();
  });

  it('omits the redundant kind row from model cards', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{ ...BASE_PROPS.cardModel, subtitle: null, path: null }}
      />
    );

    expect(harness.container.textContent).toBe('Model 1');
    expect(harness.container.querySelector('[data-slot="graph-node-card-kind"]')).toBeNull();
  });

  it('uses description and tags as the model title detail instead of its internal name', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          technicalName: 'model_1',
          titleDetail: 'Pedidos diarios · #finance #critical',
        }}
      />
    );

    expect(
      harness.container.querySelector('[data-slot="graph-node-card-title"]')?.getAttribute('title')
    ).toBe('Pedidos diarios · #finance #critical');
    expect(
      harness.container.querySelector('[data-slot="graph-node-card-title"]')?.getAttribute('title')
    ).not.toBe('model_1');
  });

  it('sizes the materialization rail to its content without reserving a last-run slot', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          title: 'A transform name long enough to yield space to the governed header rail',
          metrics: [
            {
              id: 'materialization',
              label: 'Mat.',
              value: 'incremental',
              icon: 'refresh',
              placement: 'header',
            },
            { id: 'dependencies', label: 'Deps', value: '2' },
          ],
        }}
      />
    );

    const header = harness.part('graph-node-card-header');
    const rail = harness.part('graph-node-card-header-rail', header);
    expect(rail.className).not.toContain('min-w-36');
    expect(rail.textContent).toBe('Mat.incremental');
    expect(rail.querySelector('[data-placement="header"]')?.className).not.toContain('w-52');
    expect(rail.querySelector('[data-icon="refresh"]')).not.toBeNull();
    expect(rail.querySelector('[data-icon="clock"]')).toBeNull();
    expect(harness.part('graph-node-card-title', header).className).toContain('truncate');
    expect(harness.container.querySelector('[data-placement="body"]')?.textContent).toBe('Deps2');
    expect(harness.container.textContent?.match(/incremental/g)).toHaveLength(1);
  });
  it('preserves a relation-only subtitle when no file-backed Code metric represents it', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          subtitle: 'RAW.ERP.ORDERS',
          path: 'RAW.ERP.ORDERS',
          metrics: [{ id: 'columns', label: 'Columns', value: '3' }],
        }}
      />
    );

    expect(harness.container.textContent).toContain('RAW.ERP.ORDERS');
  });

  it('suppresses a repeated file subtitle when the Code metric already owns the path', () => {
    harness.render(
      <GraphNodeCardView
        {...BASE_PROPS}
        cardModel={{
          ...BASE_PROPS.cardModel,
          subtitle: 'models/marts/orders.sql',
          path: 'models/marts/orders.sql',
          metrics: [
            {
              id: 'code',
              label: 'Code',
              value: 'File',
              detail: 'Code lives in models/marts/orders.sql.',
            },
          ],
        }}
      />
    );

    expect(harness.container.textContent).not.toContain('models/marts/orders.sql');
  });

  async function focusSourceIdentity(trigger: HTMLElement): Promise<HTMLElement> {
    await act(async () => trigger.focus());
    // jsdom cannot position the floating content. Check the trigger's own description.
    const tooltip = within(document.body).getByRole('tooltip', { hidden: true });
    expect(trigger.getAttribute('aria-describedby')).toBe(tooltip.id);
    expect(tooltip.getAttribute('data-state')).toBe('instant-open');
    return tooltip;
  }

  it('reveals the structured source identity from the table title on keyboard focus', async () => {
    const trigger = renderSourceIdentity('PostgreSQL local');
    expect(trigger.getAttribute('tabindex')).toBe('0');
    expect(trigger.getAttribute('aria-label')).toBe('Ver identidad de origen de orders');
    expect(trigger.getAttribute('title')).toBeNull();
    expect(trigger.hasAttribute('data-canvas-node-control')).toBe(false);
    expect(trigger.className).not.toContain('nodrag');
    expect(trigger.className).not.toContain('nopan');

    const tooltip = await focusSourceIdentity(trigger);
    expect(tooltip.textContent).toContain('Base de datosanalytics');
    expect(tooltip.textContent).toContain('ConexiónPostgreSQL local');
    expect(tooltip.textContent).toContain('Esquemaerp');
    expect(tooltip.textContent).toContain('Usuariowarehouse_reader');
  });

  it('keeps long source identity values fully readable instead of truncating them', async () => {
    const longConnectionName =
      'PostgreSQL de operaciones financieras para Europa occidental y auditoría';
    const trigger = renderSourceIdentity(longConnectionName);
    const tooltip = await focusSourceIdentity(trigger);
    const connectionValue = [...tooltip.querySelectorAll('dd')].find(
      (value) => value.textContent === longConnectionName
    );
    expect(connectionValue?.className).toContain('break-all');
    expect(connectionValue?.className).not.toContain('truncate');
  });
});
