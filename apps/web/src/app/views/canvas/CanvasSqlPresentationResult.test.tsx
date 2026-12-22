// @vitest-environment jsdom
/** Server-derived variants share one local selector, with actual rules and explicit retention. */
import React from 'react';
import { getByRole } from '@testing-library/dom';
import { describe, expect, it } from 'vitest';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasSqlPresentationResult } from './CanvasSqlPresentationResult';
import { ShellTextSelectionBoundary } from '../../components/shell/ShellTextSelectionBoundary';
import { container, root, setupWorkbenchTest } from './CanvasRelationalTreeWorkbench.test-support';

function openTrace(): Element {
  const trigger = container.querySelector<HTMLButtonElement>(
    '[data-slot="canvas-sql-trace-trigger"]'
  )!;
  React.act(() => trigger.click());
  const trace = document.querySelector('[data-slot="canvas-sql-trace-content"]');
  expect(trace).not.toBeNull();
  return trace!;
}

describe('SQL presentation result', () => {
  setupWorkbenchTest();
  it('defaults to the derived SQL, retains original bytes and displays the actual ordered trace', () => {
    React.act(() =>
      root.render(
        <ShellTextSelectionBoundary>
          <div>
            <CanvasSqlPresentationResult
              result={{
                sql: 'select q.id from (select id from raw.client) q',
                presentation: {
                  status: 'rewritten',
                  sql: 'select c.id from raw.client c',
                  steps: [
                    { rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' },
                    { rule: 'SQLREAD1.TRANSPARENT_SUBQUERY', path: '$.SelectStmt.fromClause[0]' },
                  ],
                },
              }}
            >
              {(sql) => <pre>{sql}</pre>}
            </CanvasSqlPresentationResult>
          </div>
        </ShellTextSelectionBoundary>
      )
    );
    expect(container.querySelector('pre')?.textContent).toBe('select c.id from raw.client c');
    expect(container.querySelectorAll('[role="tablist"]')).toHaveLength(0);
    expect(document.querySelector('[data-slot="canvas-sql-trace-content"]')).toBeNull();
    expect(openTrace().querySelectorAll('ol li')).toHaveLength(2);
    const select = container.querySelector('select')!;
    React.act(() => {
      select.value = 'original';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('pre')?.textContent).toBe(
      'select q.id from (select id from raw.client) q'
    );
    expect(container.querySelectorAll('select')).toHaveLength(1);
  });
  it.each(['unsupported_shape', 'metadata_permission_denied', 'unknown-future-diagnostic'])(
    'renders %s without claiming a rewrite or exposing a partial variant',
    (code) => {
      React.act(() =>
        root.render(
          <CanvasSqlPresentationResult
            result={{
              sql: 'original bytes',
              presentation: { status: 'retained', diagnostic: { code, path: '$' } },
            }}
          >
            {(sql) => <pre>{sql}</pre>}
          </CanvasSqlPresentationResult>
        )
      );
      expect(container.querySelector('pre')?.textContent).toBe('original bytes');
      expect(container.querySelector('select')).toBeNull();
      expect(container.querySelector('ol')).toBeNull();
      expect(openTrace().querySelector('code')?.textContent).toContain(code);
    }
  );
  it('localizes a duplicate binding in the open trace when the language changes', () => {
    const { language, configureApplicationLanguage } = useApplicationLanguageStore.getState();
    const path = '$.SelectStmt.fromClause';
    try {
      React.act(() => {
        configureApplicationLanguage('en');
        root.render(
          <CanvasSqlPresentationResult
            result={{
              sql: 'original bytes',
              presentation: { status: 'retained', diagnostic: { code: 'duplicate_binding', path } },
            }}
          >
            {(sql) => <pre>{sql}</pre>}
          </CanvasSqlPresentationResult>
        );
      });
      const trace = openTrace();
      expect(trace.textContent).toContain('An input alias or output name is duplicated.');
      React.act(() => configureApplicationLanguage('es'));
      expect(trace.textContent).toContain('Se repite un alias de entrada o un nombre de salida.');
      expect(trace.querySelector('code')?.textContent).toBe('duplicate_binding · ' + path);
    } finally {
      React.act(() => configureApplicationLanguage(language));
    }
  });

  it('distinguishes a direct view read from an alias fusion without offering a derived plan', () => {
    const { language, configureApplicationLanguage } = useApplicationLanguageStore.getState();
    const sql = 'SELECT id FROM raw.client';
    const original = 'SELECT r.c0 AS id FROM (SELECT id AS c0 FROM raw.client) r';
    const plans = {
      list: async () => [],
      record: async () => {
        throw new Error('No plan expected');
      },
    };
    function render(fused: boolean): void {
      React.act(() =>
        root.render(
          <CanvasSqlPresentationResult
            result={{
              sql: fused ? original : sql,
              presentation: {
                status: 'view_projection',
                sql,
                steps: fused ? [{ rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' }] : [],
              },
            }}
            plans={plans}
          >
            {(value) => <pre>{value}</pre>}
          </CanvasSqlPresentationResult>
        )
      );
    }
    try {
      React.act(() => configureApplicationLanguage('es'));
      render(false);
      expect(getByRole(container, 'status').textContent).toBe(
        'La consulta ya lee directamente las columnas de la vista.'
      );
      expect(container.querySelector('select')).toBeNull();
      expect(container.querySelector('[data-slot="canvas-sql-trace-trigger"]')).toBeNull();
      expect(container.querySelector('pre')?.textContent).toBe(sql);
      render(true);
      expect(getByRole(container, 'status').textContent).toContain(
        'Se simplificó la consulta exterior'
      );
      expect(container.querySelector('[data-slot="canvas-sql-compare"]')).toBeNull();
      expect(container.querySelector('pre')?.textContent).toBe(sql);
      expect(openTrace().querySelectorAll('ol li')).toHaveLength(1);
      const select = container.querySelector('select')!;
      React.act(() => {
        select.value = 'original';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(container.querySelector('pre')?.textContent).toBe(original);
      expect(getByRole(container, 'button', { name: 'Plan PostgreSQL' })).toBeDefined();
      React.act(() => configureApplicationLanguage('en'));
      expect(getByRole(container, 'status').textContent).toContain(
        'The outer query was simplified'
      );
    } finally {
      React.act(() => configureApplicationLanguage(language));
    }
  });

  it('identifies an opaque source view without suggesting that its SELECT failed', () => {
    const { language, configureApplicationLanguage } = useApplicationLanguageStore.getState();
    const sql = 'SELECT id FROM raw.client';
    try {
      React.act(() => {
        configureApplicationLanguage('es');
        root.render(
          <CanvasSqlPresentationResult
            result={{
              sql,
              presentation: {
                status: 'retained',
                diagnostic: { code: 'view_definition_unsupported', path: '$' },
              },
            }}
          >
            {(value) => <pre>{value}</pre>}
          </CanvasSqlPresentationResult>
        );
      });
      expect(container.querySelector('p')?.textContent).toBe(
        'Se conserva la referencia a la vista de origen.'
      );
      const trace = openTrace();
      expect(trace.textContent).toContain(
        'La definición interna de una vista queda fuera del análisis.'
      );
      React.act(() => configureApplicationLanguage('en'));
      expect(trace.textContent).toContain(
        'The internal definition of a view is outside the analysis.'
      );
      expect(container.querySelector('pre')?.textContent).toBe(sql);
    } finally {
      React.act(() => configureApplicationLanguage(language));
    }
  });

  it('distinguishes a true fixed point from a retained candidate', () => {
    React.act(() =>
      root.render(
        <CanvasSqlPresentationResult
          result={{
            sql: 'select id from raw.client',
            presentation: { status: 'unchanged', sql: 'select id from raw.client', steps: [] },
          }}
        >
          {(sql) => <pre>{sql}</pre>}
        </CanvasSqlPresentationResult>
      )
    );
    expect(container.querySelector('p')?.textContent).toContain('already simplified');
    expect(container.querySelector('[data-slot="canvas-sql-trace-trigger"]')).toBeNull();
  });
});
