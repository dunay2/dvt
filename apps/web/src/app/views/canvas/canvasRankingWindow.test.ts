import { describe, expect, it } from 'vitest';
import { projectSubstraitToPostgresSql, resolveFunctionReference } from '@dvt/postgres-projection';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { rankingModel, windowOf } from './canvasRankingWindow.test-support';
import { applySelectedRelationWindow } from './canvasSelectedRelationWindow';
import { reopen } from './canvasAggregateBinding.test-support';

describe('editing a ranking operation compiled from SQL', () => {
  it.each(['dense_rank', 'rank', 'row_number'])(
    'retains the function, order, frame and identifiers for %s',
    async (name) => {
      const { document, window, relationId, entry } = rankingModel(name);
      const session = new CanvasRelationAnalysisSession('ranking');
      session.receive(document);
      const { bindings } = await session.query(entry.inputs[0]!);
      const fieldId = bindings.find((field) => field.displayName === 'net_cents')!.fieldId;
      const draft = await applySelectedRelationWindow(session, {
        intent: 'edit',
        relationId,
        expectedRevision: session.revision,
        fieldId,
        alias: 'ranking',
        partitionFieldIds: [],
      });
      const result = reopen(draft);
      const after = windowOf(result);
      expect(after.window).toEqual({ ...window, partitions: [] });
      expect(after.relationId).toBe(relationId);
      expect(after.entry.fields.map((f) => f.fieldId)).toEqual(entry.fields.map((f) => f.fieldId));
      expect(resolveFunctionReference(result.plan, after.window.functionReference)).toMatchObject({
        ok: true,
        value: { name },
      });
      const { sql } = await projectSubstraitToPostgresSql(result);
      expect(sql).toContain(name + '()');
      expect(sql).toMatch(/DESC NULLS FIRST/);
      expect(sql).not.toContain('PARTITION BY');
      session.dispose();
    }
  );
  it('can change DENSE_RANK to ROW_NUMBER without changing its partition or order', async () => {
    const { document, window, relationId, entry } = rankingModel('dense_rank');
    const session = new CanvasRelationAnalysisSession('switch');
    session.receive(document);
    const { bindings } = await session.query(entry.inputs[0]!);
    const fieldId = bindings.find((field) => field.displayName === 'net_cents')!.fieldId;
    const draft = await applySelectedRelationWindow(session, {
      intent: 'edit',
      relationId,
      expectedRevision: session.revision,
      fieldId,
      alias: 'ranking',
      windowFunction: 'row_number',
    });
    const result = reopen(draft);
    const after = windowOf(result);
    expect(after.window.partitions).toEqual(window.partitions);
    expect(after.window.sorts).toEqual(window.sorts);
    const { sql } = await projectSubstraitToPostgresSql(result);
    expect(sql).toContain('row_number()');
    expect(sql).not.toContain('dense_rank()');
    session.dispose();
  });
  it('rejects reducing a saved multi-key window to a single order key', async () => {
    const { document, entry, relationId } = rankingModel('dense_rank', true);
    const session = new CanvasRelationAnalysisSession('negative');
    session.receive(document);
    const before = session.revision;
    const { bindings } = await session.query(entry.inputs[0]!);
    await expect(
      applySelectedRelationWindow(session, {
        intent: 'edit',
        relationId,
        expectedRevision: before,
        fieldId: bindings[0]!.fieldId,
        alias: 'ranking',
      })
    ).rejects.toMatchObject({ code: 'unsupported_relation' });
    expect(session.revision).toBe(before);
    session.dispose();
  });
});
