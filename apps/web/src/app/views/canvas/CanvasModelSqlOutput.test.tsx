// @vitest-environment jsdom
/** Prove saved Model SQL stays bound to visible passive inspection and the protected revision. */
import { act } from 'react';
import { fireEvent } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import type { TransformSqlProjectionResponse } from '@dvt/contracts';
import { container, setupWorkbenchTest } from './CanvasRelationalTreeWorkbench.test-support';
import { readDvtTransformAuthoringAuthority } from './canvasDvtTransformAuthoringAuthority';

import {
  graph,
  digest,
  response,
  render,
  selectSqlTab,
  generate,
} from './CanvasModelSqlOutput.test-support';

vi.mock('../../components/monaco/MonacoCodeViewer', () => ({
  MonacoCodeViewer: ({ value }: { value: string }) => <pre>{value}</pre>,
}));

describe('Model Output SQL inspection', () => {
  setupWorkbenchTest();

  it('displays the prepared source immediately when the SQL editor is already open', () => {
    const query = { projectTransformSql: vi.fn() };
    const edit = vi.fn();
    render({ canvasId: response.canvasId, query }, { onEditSql: edit, sqlOpen: true });
    selectSqlTab();
    expect(container.querySelector('[data-slot="canvas-model-prepared-source"]')).not.toBeNull();
    expect(edit).not.toHaveBeenCalled();
    expect(query.projectTransformSql).not.toHaveBeenCalled();
  });

  it('shares the editor source and fetches expanded SQL only on explicit inspection', async () => {
    const query = { projectTransformSql: vi.fn().mockResolvedValue(response) };
    const edit = vi.fn();
    render({ canvasId: response.canvasId, query }, { onEditSql: edit });
    selectSqlTab();
    const button = container.querySelector<HTMLButtonElement>(
      '[data-slot="canvas-model-sql-edit"]'
    );
    expect(button).not.toBeNull();
    const output = container.querySelector('[data-slot="canvas-model-sql-output"]');
    expect(output?.querySelectorAll('button')).toHaveLength(1);
    expect(output?.querySelector('[data-slot="canvas-model-sql-generate"]')).toBeNull();
    expect(output?.querySelector('pre')).toBeNull();
    expect(query.projectTransformSql).not.toHaveBeenCalled();
    await act(async () => button!.click());
    expect(edit).toHaveBeenCalledOnce();
    expect(output?.querySelector('[data-slot="canvas-model-prepared-source"]')).not.toBeNull();
    expect(query.projectTransformSql).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.change(output!.querySelector('select')!, { target: { value: 'execution' } })
    );

    expect(query.projectTransformSql).toHaveBeenCalledExactlyOnceWith({
      canvasId: response.canvasId,
      transformNodeId: graph.targetNode.id,
      semanticPlanSha256: digest,
      presentation: 'readable',
    });
    expect(output?.querySelector('pre')?.textContent).toBe(response.sql);
    await act(async () =>
      fireEvent.change(output!.querySelector('select')!, { target: { value: 'model' } })
    );
    expect(edit).toHaveBeenCalledOnce();
    expect(query.projectTransformSql).toHaveBeenCalledOnce();
    expect(output?.querySelector('[data-slot="canvas-model-prepared-source"]')).not.toBeNull();
  });

  it('only requests plans on demand and keeps a stale result out of the inspector', async () => {
    const presentation = {
      status: 'rewritten',
      sql: 'SELECT id FROM places',
      steps: [{ rule: 'SQLREAD1.PROJECTION_FUSION', path: '$' }],
    };
    const projectTransformSql = vi
      .fn()
      .mockResolvedValue({ ...response, relationId: 'join-1', presentation });
    const plans = { list: vi.fn().mockRejectedValue(new Error('stale-data')), record: vi.fn() };
    const binding = { canvasId: response.canvasId, query: { projectTransformSql, plans } };
    render(binding, { relationId: 'join-1' });
    selectSqlTab();
    await generate();
    expect(plans.list).not.toHaveBeenCalled();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-slot="canvas-sql-compare"]')!.click()
    );
    expect(projectTransformSql).toHaveBeenCalledOnce();
    expect(plans.record).not.toHaveBeenCalled();
    expect(plans.list).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        canvasId: response.canvasId,
        transformNodeId: graph.targetNode.id,
        semanticPlanSha256: digest,
        relationId: 'join-1',
        draftRevision: response.draftRevision,
        readableSqlSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
      })
    );
    const panel = document.querySelector('[data-slot="canvas-sql-plans"]');
    expect(panel?.querySelector('[role="alert"]')).not.toBeNull();
    expect(panel?.textContent).not.toContain('stale-data');
    expect(container.querySelector('pre')?.textContent).toBe(presentation.sql);
    render(binding, { editing: true });
    expect(document.querySelector('[data-slot="canvas-sql-plans"]')).toBeNull();
  });

  it('opens logical authoring even when the protected SQL projection fails', async () => {
    const query = { projectTransformSql: vi.fn().mockRejectedValue(new Error('Denied')) };
    const edit = vi.fn();
    render({ canvasId: response.canvasId, query }, { onEditSql: edit });
    selectSqlTab();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('[data-slot="canvas-model-sql-edit"]')!.click()
    );
    expect(edit).toHaveBeenCalledOnce();
    await act(async () =>
      fireEvent.change(container.querySelector('[data-slot="canvas-model-sql-output"] select')!, {
        target: { value: 'execution' },
      })
    );
    expect(query.projectTransformSql).toHaveBeenCalledOnce();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector('pre')).toBeNull();
  });
  it('omits the editing action outside a Model SQL authoring owner', () => {
    render({ canvasId: response.canvasId, query: { projectTransformSql: vi.fn() } });
    selectSqlTab();
    expect(container.querySelector('[data-slot="canvas-model-sql-edit"]')).toBeNull();
  });

  it('queries only on explicit generation with the protected target and digest', async () => {
    const query = { projectTransformSql: vi.fn().mockResolvedValue(response) };
    const binding = { canvasId: response.canvasId, scopeKey: 'tenant::project::dev', query };
    render(binding, { active: false });
    selectSqlTab();
    expect(query.projectTransformSql).not.toHaveBeenCalled();
    render(binding);
    await act(async () => {
      await Promise.resolve();
    });
    expect(query.projectTransformSql).not.toHaveBeenCalled();
    await generate();
    expect(query.projectTransformSql).toHaveBeenCalledExactlyOnceWith({
      canvasId: response.canvasId,
      transformNodeId: graph.targetNode.id,
      semanticPlanSha256: digest,
      presentation: 'readable',
    });
    expect(container.querySelector('pre')?.textContent).toBe(response.sql);
    render(binding, { editing: true });
    expect(container.querySelector('pre')).toBeNull();
    expect(container.querySelector('[data-slot="canvas-model-sql-output"]')).toBeNull();
    expect(container.querySelector('[data-slot="canvas-operation-sql-editing"]')).not.toBeNull();
    expect(
      container
        .querySelector('[data-slot="canvas-operation-sql-tab"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
  });

  it.each(['missing', 'denied'] as const)(
    'shows %s query failure without local SQL or retry loops',
    async (mode) => {
      const query = { projectTransformSql: vi.fn().mockRejectedValue(new Error('Denied')) };
      render(mode === 'missing' ? undefined : { canvasId: response.canvasId, query });
      selectSqlTab();
      expect(query.projectTransformSql).not.toHaveBeenCalled();
      if (mode === 'missing') {
        expect(
          container.querySelector<HTMLButtonElement>('[data-slot="canvas-model-sql-generate"]')
            ?.disabled
        ).toBe(true);
        expect(container.querySelector('[role="status"]')).not.toBeNull();
        return;
      }
      await generate();
      expect(container.querySelector('[role="alert"]')).not.toBeNull();
      expect(container.querySelector('pre')).toBeNull();
      expect(query.projectTransformSql).toHaveBeenCalledOnce();
      await generate();
      expect(query.projectTransformSql).toHaveBeenCalledTimes(2);
    }
  );

  it('discards a pending SQL response when selecting another saved relation', async () => {
    const relations = readDvtTransformAuthoringAuthority(graph.targetNode)!.semanticDocument.sidecar
      .relations;
    const first = relations[0]!.relationId,
      second = relations[1]!.relationId;
    let resolve!: (value: TransformSqlProjectionResponse) => void;
    const projectTransformSql = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<TransformSqlProjectionResponse>((accept) => {
            resolve = accept;
          })
      )
      .mockResolvedValue({ ...response, relationId: second });
    const binding = { canvasId: response.canvasId, query: { projectTransformSql } };
    render(binding, { relationId: first });
    selectSqlTab();
    await generate();
    render(binding, { relationId: second });
    await act(async () => resolve({ ...response, relationId: first }));
    expect(container.querySelector('pre')).toBeNull();
    await generate();
    expect(projectTransformSql).toHaveBeenLastCalledWith(
      expect.objectContaining({ relationId: second, presentation: 'readable' })
    );
    expect(container.querySelector('pre')?.textContent).toBe(response.sql);
  });

  it.each(['workspace', 'properties', 'output'] as const)(
    'drops a pending result when leaving SQL for %s',
    async (destination) => {
      let resolve!: (value: TransformSqlProjectionResponse) => void;
      const query = {
        projectTransformSql: vi.fn(
          () =>
            new Promise<TransformSqlProjectionResponse>((accept) => {
              resolve = accept;
            })
        ),
      };
      const binding = { canvasId: response.canvasId, query };
      render(binding);
      selectSqlTab();
      expect(query.projectTransformSql).not.toHaveBeenCalled();
      await generate();
      expect(query.projectTransformSql).toHaveBeenCalledOnce();
      await generate();
      expect(query.projectTransformSql).toHaveBeenCalledOnce();
      if (destination === 'workspace') render(binding, { active: false });
      else
        act(() => {
          fireEvent.mouseDown(
            container.querySelector(`[data-slot="canvas-operation-${destination}-tab"]`)!,
            { button: 0 }
          );
        });
      await act(async () => resolve(response));
      expect(container.querySelector('pre')).toBeNull();
      expect(container.querySelector('[data-slot="canvas-model-sql-output"]')).toBeNull();
    }
  );
});
