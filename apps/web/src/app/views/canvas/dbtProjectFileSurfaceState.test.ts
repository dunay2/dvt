import { describe, expect, it } from 'vitest';

import { workspaceFailureReason } from '../../services/workspace/workspaceFailure';
import { ApiError } from '../../services/api/createApiClient';
import { resolveCanvasViewCopy } from './canvasCopyCatalog';
import {
  presentDbtExecutionConnectionReadiness,
  resolveDbtProjectFileState,
} from './dbtProjectFileSurfaceState';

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
    [es, 'unauthorized', 401, /sesión/i],
    [en, 'unauthorized', 401, /sign in/i],
    [es, 'forbidden', 403, /permis/i],
    [en, 'forbidden', 403, /permission/i],
    [es, 'response', 200, /respuesta/i],
    [en, 'response', 200, /response/i],
    [es, 'network', null, /conexión/i],
    [en, 'network', null, /connection/i],
  ] as const)('reports safe translated dbt failures %#', (copy, category, statusCode, expected) => {
    const error = new ApiError({
      category,
      statusCode,
      message: 'private text',
      endpoint: '/private-token',
    });
    const state = resolveDbtProjectFileState(
      { status: 'error', reason: workspaceFailureReason(error) },
      true,
      copy
    );
    expect(state.center?.message).toMatch(expected);
    expect(state.center?.message).not.toContain('private');
    expect(state.bootstrap.detail).toBe(state.center?.message);
  });

  it.each([
    [new Error('Permission denied'), es.dbtFileErrorMessage],
    [new Error('  '), 'No se pudo cargar el grafo del proyecto dbt.'],
  ] as const)(
    'uses the same failure for bootstrap and the center panel with %s',
    (error, message) => {
      const state = resolveDbtProjectFileState(
        { status: 'error', reason: workspaceFailureReason(error) },
        true,
        es
      );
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

describe('dbt execution connection readiness', () => {
  const readiness = {
    rail: 'ObservePlanRunReadiness',
    status: 'blocked',
    blockers: ['capability_mismatch'],
    summary: 'Execution is unavailable',
  } as const;
  const executionTarget = {
    provider: 'temporal',
    adapter: 'postgres',
    targetName: 'dev',
    connectionRef: {
      schemaVersion: 'connection-ref.v1',
      connectionId: 'target-warehouse',
      provider: 'postgres',
    },
    resolutionSource: 'environment-default',
    credentialRef: 'env:DBT_PROFILES_DIR',
  } as const;

  it.each([
    ['dbt_execution_connection_missing', 'Registra la conexión PostgreSQL'],
    ['dbt_execution_connection_ambiguous', 'Varias conexiones coinciden'],
    ['dbt_execution_connection_binding_invalid', 'target-warehouse'],
  ])('explains %s in the existing Problems drawer', (code, expected) => {
    const resolved = presentDbtExecutionConnectionReadiness(
      readiness,
      { executionTarget, diagnostics: [{ ...diagnostic, code }] },
      es
    );

    expect(resolved.summary).toContain(expected);
    expect(resolved.summary).toContain('dev');
    expect(resolved.summary).not.toContain(executionTarget.credentialRef);
    expect(resolved.diagnostic).toEqual({
      blocker: 'capability_mismatch',
      message: resolved.summary,
    });
  });

  it('retains the existing explanation for an unrelated diagnostic', () => {
    expect(
      presentDbtExecutionConnectionReadiness(
        readiness,
        { executionTarget, diagnostics: [diagnostic] },
        es
      )
    ).toBe(readiness);
  });
});
