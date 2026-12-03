// @vitest-environment jsdom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, getByText, within } from '@testing-library/dom';
import type { SubstraitDocument } from '@dvt/substrait-analysis';
import { CanvasRelationalTreeJoinEditor } from './CanvasRelationalTreeJoinEditor';
import { RelationAnalysisTestHost } from './SelectedUnaryForm.test-support';
import {
  setupWorkbenchTest,
  root,
  container,
  COPY,
} from './CanvasRelationalTreeWorkbench.test-support';
import { CanvasRelationAnalysisSession } from './canvasRelationAnalysisSession';
import { querySelectedJoin } from './canvasSelectedJoin';
import { joinPredicateFormulaScope } from './canvasJoinPredicateFormula';
import { createSourceJoin } from './canvasSourceJoin';
import { source } from './canvasRelationalOperator.test-support';

vi.mock('../../components/monaco/MonacoCodeEditor', async () => ({
  MonacoCodeEditor: (await import('./formulaMonaco.test-support')).FormulaMonacoTestSurface,
}));
vi.mock('./canvasFormulaMonaco', () => ({ configureFormulaEditor: () => () => undefined }));

describe('configured JOIN conversion', () => {
  setupWorkbenchTest();

  it('lists every configured JOIN input field and appends a canonical converted comparison', async () => {
    const document = createSourceJoin({
      left: {
        source: source('left'),
        fields: ['id', 'customer_id', 'unknown_column'],
        fieldTypes: ['string', 'i32', null],
      },
      right: {
        source: source('right'),
        fields: ['id', 'client_id'],
        fieldTypes: ['string', 'string'],
      },
      leftFieldName: 'id',
      rightFieldName: 'id',
      targetNodeId: 'model',
    });
    const session = new CanvasRelationAnalysisSession('model');
    session.receive(document);
    const original = await querySelectedJoin(session, session.rootId, session.revision);
    const save = vi.fn<(next: SubstraitDocument) => void>();
    await act(async () =>
      root.render(
        <RelationAnalysisTestHost document={document}>
          <CanvasRelationalTreeJoinEditor
            copy={COPY}
            selectedRelationId={session.rootId}
            onChange={save}
          />
        </RelationAnalysisTestHost>
      )
    );
    await act(async () => fireEvent.click(getByText(container, 'Pair input fields')));
    const side = (name: string): ReturnType<typeof within> =>
      within(container.querySelector<HTMLElement>(`[data-slot="join-pair-${name}"]`)!);
    expect(side('left').getByRole('button', { name: /unknown_column/ })).toBeDefined();
    await act(async () =>
      side('left')
        .getByRole('button', { name: /customer_id.*integer/ })
        .click()
    );
    await act(async () =>
      side('right')
        .getByRole('button', { name: /client_id/ })
        .click()
    );
    await act(async () =>
      within(container).getByRole('button', { name: 'Convert L to text' }).click()
    );
    expect(save).not.toHaveBeenCalled();
    await act(async () =>
      within(container).getByRole('button', { name: 'Save condition' }).click()
    );
    expect(save).toHaveBeenCalledTimes(1);
    session.receive(save.mock.calls[0]![0]);
    const updated = await querySelectedJoin(session, session.rootId, session.revision);
    const formula = joinPredicateFormulaScope(updated).formula;
    expect(formula).toContain('CAST("L.left.customer_id" AS text)');
    expect(formula).toContain('EQUAL("L.left.id", "R.right.id")');
    expect(updated.output.bindings).toEqual(original.output.bindings);
    session.dispose();
  });
});
