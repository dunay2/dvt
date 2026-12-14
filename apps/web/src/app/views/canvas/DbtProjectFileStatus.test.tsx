// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { renderDbtProjectFileStatus } from './DbtProjectFileStatus';

describe('dbt project file status slots', () => {
  it('leaves both slots absent so the graph can take the full surface', () => {
    const slots = renderDbtProjectFileStatus({});
    expect(slots.centerSurface).toBeUndefined();
    expect(slots.readOnlyBanner).toBeUndefined();
  });

  it.each(['loading', 'error'] as const)('uses the standard Canvas %s card', (kind) => {
    const { centerSurface } = renderDbtProjectFileStatus({
      center: { kind, title: 'Proyecto dbt', message: 'Estado del análisis' },
    });
    const markup = renderToStaticMarkup(centerSurface);
    expect(markup).toContain(`data-slot="canvas-${kind}-state"`);
    expect(markup).toContain('Proyecto dbt');
    expect(markup).toContain('Estado del análisis');
  });

  it('does not offer an empty disclosure for a resource count', () => {
    const { readOnlyBanner } = renderDbtProjectFileStatus({
      notice: { warning: false, label: 'Recursos que se editan en Código: 2', diagnostics: [] },
    });
    const markup = renderToStaticMarkup(readOnlyBanner);
    expect(markup).toContain('Recursos que se editan en Código: 2');
    expect(markup).not.toContain('<details');
  });

  it('includes the diagnostic and its file in the expandable notice', () => {
    const { readOnlyBanner } = renderDbtProjectFileStatus({
      notice: {
        warning: true,
        label: 'Diagnósticos de dbt: 1',
        diagnostics: [
          {
            code: 'dbt_project_invalid',
            message: 'Unknown <tag>',
            path: 'models/orders.sql',
            severity: 'error',
          },
        ],
      },
    });
    const markup = renderToStaticMarkup(readOnlyBanner);
    expect(markup).toContain('<summary');
    expect(markup).toContain('dbt_project_invalid');
    expect(markup).toContain('Unknown &lt;tag&gt;');
    expect(markup).toContain('models/orders.sql');
  });
});
