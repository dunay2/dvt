// @vitest-environment jsdom
import React, { act } from 'react';
import { fireEvent, within } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import {
  setupWorkbenchTest,
  root,
  container,
  transformNode,
} from './CanvasRelationalTreeWorkbench.test-support';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { CanvasOperationInspectorTabs } from './canvasOperationInspectorPresentation';
import { useCanvasRelationAnalysisSession } from './useCanvasRelationAnalysisSession';
import { CanvasTransformInspector } from './CanvasTransformInspector';
import { rankingModel, windowOf } from './canvasRankingWindow.test-support';
import { reopen } from './canvasAggregateBinding.test-support';
import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { createCanvasRelationalTreeNodeDraft } from './canvasRelationalTreeAuthoringModel';

async function open(name: string, multiple = false): Promise<ReturnType<typeof vi.fn>> {
  const { document, relationId } = rankingModel(name, multiple);
  const target = transformNode();
  const model = applyCanvasInspectorNodeDraft(
    target,
    createCanvasRelationalTreeNodeDraft(target, 'projection', document)
  );
  const onChange = vi.fn();
  function Host(): React.JSX.Element {
    const analysis = useCanvasRelationAnalysisSession(document, 'ranking');
    return (
      <CanvasRelationAnalysisContext.Provider value={analysis}>
        <CanvasOperationInspectorTabs>
          <CanvasTransformInspector
            transformNode={model}
            relationId={relationId}
            onChange={onChange}
            onClose={vi.fn()}
          />
        </CanvasOperationInspectorTabs>
      </CanvasRelationAnalysisContext.Provider>
    );
  }
  await act(async () => root.render(<Host />));
  return onChange;
}

describe('Window inspector', () => {
  setupWorkbenchTest();
  it.each(['dense_rank', 'row_number'])(
    'routes %s from Output to its actual form and preserves the order after save',
    async (name) => {
      const change = await open(name);
      const ui = within(container);
      expect(ui.getByRole('heading', { name: 'Window' })).toBeTruthy();
      await act(async () => fireEvent.click(ui.getByRole('tab', { name: 'Output' })));
      await act(async () => fireEvent.click(ui.getByRole('button', { name: 'Edit ' + name })));
      expect(ui.getByRole('tab', { name: 'Properties' }).getAttribute('aria-selected')).toBe(
        'true'
      );
      const controls = within(container.querySelector('form')!);
      expect((controls.getByLabelText('Window function') as HTMLSelectElement).value).toBe(name);
      expect(
        (controls.getByLabelText('Direction and nulls') as HTMLSelectElement).selectedOptions[0]!
          .textContent
      ).toBe('DESC · NULLS FIRST');
      const partition = controls.getByLabelText('PARTITION BY') as HTMLSelectElement;
      expect(partition.selectedOptions[0]?.textContent).toBe('linea');
      await act(async () => fireEvent.change(partition, { target: { value: '' } }));
      await act(async () => fireEvent.click(controls.getByRole('button', { name: 'Done' })));
      expect(change).toHaveBeenCalledOnce();
      const after = windowOf(reopen(change.mock.calls[0]![0]));
      expect(after.window.partitions).toHaveLength(0);
      expect(after.window.sorts).toEqual(rankingModel(name).window.sorts);
    }
  );
  it('explains why changing just one of two sort keys is unavailable', async () => {
    await open('dense_rank', true);
    const ui = within(container);
    expect(container.textContent).toContain('one sort key');
    expect(ui.queryByRole('button', { name: 'Edit dense_rank' })).toBeNull();
    expect(container.textContent).toMatch(/dense_rank/i);
  });
});
