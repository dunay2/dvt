import { describe, expect, it } from 'vitest';

import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import { resolveDbtProjectFileState } from './dbtProjectFileSurfaceState';

const es = resolveCanvasViewCopy('es');
const en = resolveCanvasViewCopy('en');
const clean = {
  freshness: 'fresh',
  diagnostics: [],
  capabilities: { codeOnlyResourceCount: 0 },
} as const;
const diagnostic = {
  code: 'dbt_project_invalid',
  message: 'Unexpected tag',
  severity: 'error',
  path: 'models/orders.sql',
} as const;

describe('dbt project file surface', () => {
  it('uses the same localized progress for bootstrap and the center panel', () => {
    const state = resolveDbtProjectFileState({ status: 'pending' }, false, es);
    expect(state.routeState).toBe('loading_graph');
    expect(state.bootstrap.status).toBe('pending');
    expect(state.center).toEqual({
      kind: 'loading',
      title: 'Analizando el proyecto dbt',
      message: state.bootstrap.detail,
    });
    expect(state.notice).toBeUndefined();
  });

  it.each([
    [new Error('Permission denied'), 'Permission denied'],
    [new Error('  '), 'No se pudo cargar el grafo del proyecto dbt.'],
  ] as const)(
    'uses the same failure for bootstrap and the center panel with %s',
    (error, message) => {
      const state = resolveDbtProjectFileState({ status: 'error', error }, true, es);
      expect(state.routeState).toBe('error_graph');
      expect(state.bootstrap).toEqual({ status: 'error', detail: message });
      expect(state.center).toMatchObject({ kind: 'error', message });
      expect(state.notice).toBeUndefined();
    }
  );

  it.each([
    [true, 'ready'],
    [false, 'empty'],
  ] as const)('leaves a clean graph unobstructed when hasNodes=%s', (hasNodes, routeState) => {
    const state = resolveDbtProjectFileState({ status: 'success', data: clean }, hasNodes, es);
    expect(state.routeState).toBe(routeState);
    expect(state.bootstrap.status).toBe('complete');
    expect(state.center).toBeUndefined();
    expect(state.notice).toBeUndefined();
  });

  it.each(['invalid', 'unavailable', 'stale-last-valid'] as const)(
    'retains the diagnostics for %s',
    (freshness) => {
      const data = { ...clean, freshness, diagnostics: [diagnostic] };
      const state = resolveDbtProjectFileState({ status: 'success', data }, true, en);
      const stale = freshness === 'stale-last-valid';
      expect(state.bootstrap.status).toBe(stale ? 'complete' : 'failed');
      expect(state.notice).toMatchObject({
        warning: true,
        diagnostics: [diagnostic],
        label: stale
          ? 'Showing the last valid dbt analysis · Diagnostics: 1'
          : 'dbt project analysis is unavailable · Diagnostics: 1',
      });
      expect(state.center).toBeUndefined();
      expect(state.routeState).toBe('ready');
    }
  );

  it('never claims a diagnostic by itself requires code', () => {
    const data = { ...clean, diagnostics: [diagnostic] };
    const state = resolveDbtProjectFileState({ status: 'success', data }, true, es);
    expect(state.notice).toMatchObject({ warning: false, label: 'Diagnósticos de dbt: 1' });
  });

  it('includes both counts when some resources require code', () => {
    const data = {
      ...clean,
      capabilities: { codeOnlyResourceCount: 2 },
      diagnostics: [diagnostic],
    };
    const state = resolveDbtProjectFileState({ status: 'success', data }, true, en);
    expect(state.notice).toMatchObject({
      warning: false,
      label: 'Some resources require code: 2 · Diagnostics: 1',
    });
  });
});
