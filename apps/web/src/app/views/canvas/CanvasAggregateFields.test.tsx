// @vitest-environment jsdom
import React, { act } from 'react';
import { fireEvent, within, waitFor } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { setupWorkbenchTest, root, container } from './CanvasRelationalTreeWorkbench.test-support';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { useCanvasRelationAnalysisSession } from './useCanvasRelationAnalysisSession';
import { CanvasSelectedUnaryEditor } from './CanvasSelectedUnaryEditor';
import { useSelectedRelationTool } from './useSelectedRelationTool';
import { CanvasRelationalTreeOperatorForm } from './CanvasRelationalTreeOperatorForm';
import { selectedAggregate } from './canvasAggregateBinding.test-support';
import { connectedNamesProjectionDraft } from './canvasProjectionCommand.test-support';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';

async function open(mode: 'edit' | 'new' | 'text'): Promise<ReturnType<typeof vi.fn>> {
  const selected = selectedAggregate();
  const draft = mode === 'text' ? connectedNamesProjectionDraft() : selected.document;
  const id = mode === 'edit' ? selected.relationId : deriveSubstraitSchemas(draft).index.rootId;
  selected.session.dispose();
  const onChange = vi.fn();
  const props = { draft, onChange, onClose: vi.fn() };
  function Insert(): React.JSX.Element | null {
    const result = useSelectedRelationTool(id, 'aggregate', 'insert');
    return result ? (
      <CanvasRelationalTreeOperatorForm
        {...props}
        title="Aggregate"
        inline
        tool={result.tool}
        targetRelationId={id}
      />
    ) : null;
  }
  function Host(): React.JSX.Element {
    const analysis = useCanvasRelationAnalysisSession(draft, 'report');
    return (
      <CanvasRelationAnalysisContext.Provider value={analysis}>
        {mode === 'edit' ? (
          <CanvasSelectedUnaryEditor {...props} operation="aggregate" relationId={id} />
        ) : (
          <Insert />
        )}
      </CanvasRelationAnalysisContext.Provider>
    );
  }
  await act(async () => root.render(<Host />));
  return onChange;
}

describe('explicit aggregate operands', () => {
  setupWorkbenchTest();
  it('presents both grouping keys and resolves the imported decimal SUM after them', async () => {
    await open('edit');
    const fields = Array.from(
      container.querySelectorAll('form select'),
      (s) => (s as HTMLSelectElement).selectedOptions[0]?.textContent
    );
    expect(fields).toEqual(['linea', 'familia', 'SUM', expect.stringContaining('net_cents')]);
    expect(container.querySelector('form input')?.getAttribute('value')).toBe('importe');
  });
  it('requires an explicit numeric field and shows the reason for omitted text fields', async () => {
    const publish = await open('new');
    const ui = within(container);
    const fn = ui.getByLabelText('Aggregate function');
    await act(async () => fireEvent.change(fn, { target: { value: 'sum' } }));
    const field = ui.getByLabelText('Measure field') as HTMLSelectElement;
    expect(field.value).toBe('');
    const submit = ui.getByRole('button', { name: 'Done' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    const amount = Array.from(field.options).find((o) => o.textContent?.includes('importe'));
    expect(amount?.textContent).toContain('numeric(38,0)');
    expect(container.querySelector('[data-slot="sum-restriction"]')?.textContent).toContain(
      'familia'
    );
    await act(async () => fireEvent.change(field, { target: { value: amount!.value } }));
    expect(submit.disabled).toBe(false);
    await act(async () => fireEvent.click(submit));
    await waitFor(() => expect(publish).toHaveBeenCalledOnce());
  });
  it('retains COUNT and explains why SUM is unavailable on a text input', async () => {
    await open('text');
    const fn = within(container).getByLabelText('Aggregate function') as HTMLSelectElement;
    expect(fn.value).toBe('count');
    expect(fn.options[1]!.disabled).toBe(true);
    expect(container.querySelector('[data-slot="sum-restriction"]')?.textContent).toMatch(
      /SUM.*numeric/i
    );
  });
});
