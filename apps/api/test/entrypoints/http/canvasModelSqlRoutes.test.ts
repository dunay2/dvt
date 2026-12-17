/** Protect Model SQL query bodies with the existing environment-scoped authorization rail. */
import { describe, expect, it } from 'vitest';

import { AUTHORIZATION_ACTION } from '../../../src/application/ports/accessDecision.js';
import { CanvasTransformDataSampleUnavailableError } from '../../../src/application/ports/canvasTransformDataSample.js';

import {
  createModelSqlHttpHarness,
  modelSqlPath,
  modelSqlScope,
} from './canvasModelSqlHttp.fixtures.js';

describe('Model SQL HTTP queries', () => {
  it.each([
    [false, true, 401],
    [true, false, 403],
  ] as const)(
    'refuses access before compilation or rows',
    async (authenticated, allowed, status) => {
      const h = await createModelSqlHttpHarness(authenticated, allowed);
      h.store.read.mockClear();
      const result = await h.app.inject({
        method: 'POST',
        url: `${modelSqlPath}/sql-compilation?${modelSqlScope}`,
        payload: h.payload,
      });
      expect(result.statusCode).toBe(status);
      expect(result.json().error.details.requestId).toBeTruthy();
      expect(h.store.read).not.toHaveBeenCalled();
      expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
    }
  );
  it('returns context, diagnostics and rows through their declared adapters', async () => {
    const h = await createModelSqlHttpHarness();
    expect(
      (await h.app.inject({ method: 'GET', url: `${modelSqlPath}/sql-context?${modelSqlScope}` }))
        .statusCode
    ).toBe(200);
    const compiled = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/sql-compilation?${modelSqlScope}`,
      payload: h.payload,
    });
    expect(compiled.json()).toMatchObject({ status: 'valid' });
    const result = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/data-sample?${modelSqlScope}`,
      payload: {
        ...h.payload,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      },
    });
    expect(result.statusCode).toBe(200);
    expect(result.json().sample.rows).toEqual([{ values: ['ES'] }]);
    expect(
      h.decide.mock.calls.every(
        (call) => call[1].action === AUTHORIZATION_ACTION.workspaceGraphDraftView
      )
    ).toBe(true);
  });
  it('identifies an authorized Source with missing connection metadata and recovers when restored', async () => {
    const h = await createModelSqlHttpHarness();
    const source = h.draft.nodes.find((node) => node.name === 'client')!;
    h.store.read.mockResolvedValueOnce({
      ...h.record,
      draftPayload: {
        ...h.draft,
        nodes: h.draft.nodes.map((node) =>
          node.id === source.id
            ? { ...node, metadata: { ...node.metadata, connectedSourceRef: undefined } }
            : node
        ),
      },
    });
    const request = { method: 'GET', url: `${modelSqlPath}/sql-context?${modelSqlScope}` } as const;
    const result = await h.app.inject(request);
    expect(result.statusCode).toBe(422);
    expect(result.json().error).toMatchObject({
      reason: 'input_unavailable',
      details: {
        input: { id: source.id, name: source.name, cause: 'source_connection' },
        requestId: expect.any(String),
      },
    });
    expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
    expect((await h.app.inject(request)).statusCode).toBe(200);
  });
  it('keeps compilation diagnostics and a request identity when execution is rejected', async () => {
    const h = await createModelSqlHttpHarness();
    const result = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/data-sample?${modelSqlScope}`,
      payload: {
        ...h.payload,
        sql: 'SELECT country FROM absent',
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      },
    });
    expect(result.statusCode).toBe(422);
    expect(result.json().error).toMatchObject({
      reason: 'workspace_sql_required',
      details: {
        requestId: expect.any(String),
        diagnostics: [
          expect.objectContaining({
            code: 'unknown_input',
            source: 'binding',
            startOffset: expect.any(Number),
          }),
        ],
      },
    });
    expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
  });
  it('returns a correlation id and withholds unexpected driver errors', async () => {
    const h = await createModelSqlHttpHarness();
    h.probe.previewTransformRows.mockRejectedValueOnce(new Error('driver-only connection details'));
    const result = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/data-sample?${modelSqlScope}`,
      payload: {
        ...h.payload,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      },
    });
    expect(h.probe.previewTransformRows).toHaveBeenCalledOnce();
    expect(result.statusCode).toBe(500);
    expect(result.json()).toEqual({
      error: {
        type: 'internal_server_error',
        reason: 'internal_error',
        details: { requestId: expect.any(String) },
      },
    });
  });
  it('correlates PostgreSQL execution failures with a sanitized operator log', async () => {
    const h = await createModelSqlHttpHarness();
    const secret = 'private connection password';
    const failure = new CanvasTransformDataSampleUnavailableError('query_failed', {
      cause: new Error(secret),
      sqlState: '42P01',
    });
    h.probe.previewTransformRows.mockRejectedValueOnce(failure);
    const response = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/data-sample?${modelSqlScope}`,
      payload: {
        ...h.payload,
        schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
        limit: 20,
      },
    });
    expect(response.statusCode).toBe(422);
    const { error } = response.json();
    expect(error).toEqual({
      type: 'unprocessable_entity',
      reason: 'query_failed',
      details: { requestId: expect.any(String), sqlState: '42P01' },
    });
    expect(h.logs.map((line) => JSON.parse(line))).toContainEqual(
      expect.objectContaining({
        requestId: error.details.requestId,
        reason: 'query_failed',
        sqlState: '42P01',
      })
    );
    expect(h.logs.join('')).not.toContain(secret);
  });
  it('rejects SQL in query strings and body/path identity mismatch', async () => {
    const h = await createModelSqlHttpHarness();
    expect(
      (
        await h.app.inject({
          method: 'GET',
          url: `${modelSqlPath}/sql-context?${modelSqlScope}&sql=SELECT+1`,
        })
      ).statusCode
    ).toBe(400);
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `${modelSqlPath}/sql-compilation?${modelSqlScope}`,
          payload: { ...h.payload, transformNodeId: 'other' },
        })
      ).statusCode
    ).toBe(400);
    expect(
      (
        await h.app.inject({
          method: 'POST',
          url: `${modelSqlPath}/data-sample?${modelSqlScope}`,
          payload: {
            ...h.payload,
            schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
            limit: 51,
          },
        })
      ).statusCode
    ).toBe(400);
    expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
  });
  it('distinguishes an active canvas switch from missing model inputs', async () => {
    const h = await createModelSqlHttpHarness();
    const changed = { ...h.draft, canvas: { ...h.draft.canvas, id: 'another' } };
    h.store.read.mockResolvedValueOnce({ ...h.record, draftPayload: changed });
    const url = `${modelSqlPath}/sql-context?${modelSqlScope}`;
    const result = await h.app.inject({ method: 'GET', url });
    expect(result.statusCode).toBe(409);
    expect(result.json().error.reason).toBe('canvas_changed');
    expect(result.body).not.toContain('another');
    expect((await h.app.inject({ method: 'GET', url })).statusCode).toBe(200);
    expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
  });
  it('returns a conflict for an obsolete context without executing a probe', async () => {
    const h = await createModelSqlHttpHarness();
    h.record.revision = 'r2';
    const result = await h.app.inject({
      method: 'POST',
      url: `${modelSqlPath}/sql-compilation?${modelSqlScope}`,
      payload: h.payload,
    });
    expect(result.statusCode).toBe(409);
    expect(result.json().error.reason).toBe('stale_context');
    expect(h.probe.previewTransformRows).not.toHaveBeenCalled();
  });
});
