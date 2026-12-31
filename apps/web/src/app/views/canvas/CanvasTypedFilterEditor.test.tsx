// @vitest-environment jsdom
import React, { act } from 'react';
import { fireEvent, waitFor, within } from '@testing-library/dom';
import { describe, expect, it, vi } from 'vitest';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import {
  setupWorkbenchTest,
  root,
  container,
  COPY,
  transformNode,
} from './CanvasRelationalTreeWorkbench.test-support';
import { CanvasRelationAnalysisContext } from './CanvasRelationAnalysisContext';
import { useCanvasRelationAnalysisSession } from './useCanvasRelationAnalysisSession';
import { CanvasSelectedUnaryEditor } from './CanvasSelectedUnaryEditor';
import { RelationalInspectionPanel } from './relational-inspection/RelationalInspectionPanel';
import { importedFilter } from './canvasTypedFilter.test-support';
import { applyCanvasInspectorNodeDraft } from './canvasInspectorAuthoringModel';
import { createCanvasRelationalTreeNodeDraft } from './canvasRelationalTreeAuthoringModel';
import { encodeDvtSubstraitSemanticDocument } from './canvasDvtSubstraitSemanticDocument';

type RenderedFilter = Readonly<{
  draft: Awaited<ReturnType<typeof importedFilter>>['draft'];
  before: ReturnType<typeof encodeDvtSubstraitSemanticDocument>;
  changed: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}>;
async function open(mode: Parameters<typeof importedFilter>[0]): Promise<RenderedFilter> {
  const { draft, relationId } = await importedFilter(mode);
  const target = transformNode();
  const model = applyCanvasInspectorNodeDraft(
    target,
    createCanvasRelationalTreeNodeDraft(target, 'projection', draft)
  );
  const before = encodeDvtSubstraitSemanticDocument(draft);
  const changed = vi.fn();
  const close = vi.fn();
  function Host(): React.JSX.Element {
    const analysis = useCanvasRelationAnalysisSession(draft, 'report');
    return (
      <CanvasRelationAnalysisContext.Provider value={analysis}>
        {mode === 'field' ? (
          <RelationalInspectionPanel
            inspection={{ kind: 'expressions', operation: 'filter', relationId }}
            copy={COPY}
            transformNode={model}
            onEdit={changed}
            onClose={close}
          />
        ) : (
          <CanvasSelectedUnaryEditor
            draft={draft}
            relationId={relationId}
            operation="filter"
            onChange={changed}
            onClose={close}
          />
        )}
      </CanvasRelationAnalysisContext.Provider>
    );
  }
  await act(async () => root.render(<Host />));
  return { draft, before, changed, close };
}

describe('imported comparison form', () => {
  setupWorkbenchTest();
  it.each([
    ['es', 'Valor'],
    ['en', 'Value'],
  ] as const)('exposes the selected type as a description in %s', async (language, name) => {
    const original = useApplicationLanguageStore.getState().language;
    useApplicationLanguageStore.setState({ language });
    try {
      const { changed } = await open('decimal');
      const form = container.querySelector('form')!;
      const field = form.querySelector('select')!;
      const description = (type: string): HTMLElement =>
        within(form).getByRole('textbox', { name, description: type });
      const box = description('numeric(38,0)');
      const rank = Array.from(field.options).find((option) => option.textContent === 'puesto');
      if (!rank) throw new Error('Missing ranking field');
      await act(async () => fireEvent.change(field, { target: { value: rank.value } }));
      expect(description('bigint')).toBe(box);
      expect(changed).not.toHaveBeenCalled();
    } finally {
      await act(async () => useApplicationLanguageStore.setState({ language: original }));
    }
  });
  it.each(['widened', 'decimal'] as const)(
    'opens %s at the saved field, comparison and value and cancels without mutation',
    async (mode) => {
      const { draft, before, changed, close } = await open(mode);
      const form = container.querySelector('form')!;
      expect(form).not.toBeNull();
      const [field, operator] = form.querySelectorAll('select');
      expect(field?.selectedOptions[0]?.textContent).toBe('neto_cent');
      expect(operator?.selectedOptions[0]?.textContent).toBe('lte');
      const input = form.querySelector('input')!;
      expect(input.value).toBe('2');
      await act(async () => fireEvent.change(input, { target: { value: '1' } }));
      await act(async () => fireEvent.click(within(form).getByRole('button', { name: /cancel/i })));
      expect(changed).not.toHaveBeenCalled();
      expect(close).toHaveBeenCalledOnce();
      expect(encodeDvtSubstraitSemanticDocument(draft)).toEqual(before);
    }
  );
  it('identifies the exact decimal input and rejects rounding while the form remains usable', async () => {
    const { changed, close } = await open('decimal');
    const form = container.querySelector('form')!;
    expect(form.textContent).toContain('numeric(38,0)');
    await act(async () =>
      fireEvent.change(form.querySelector('input')!, { target: { value: '0.3' } })
    );
    await act(async () => fireEvent.submit(form));
    expect(within(form).getByRole('alert').textContent).toMatch(/precisi/i);
    expect(changed).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.change(form.querySelector('input')!, { target: { value: '12345678901234567890' } })
    );
    await act(async () => fireEvent.submit(form));
    expect(changed).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
  });
  it('explains a field-to-field comparison on inspection before editing', async () => {
    const { changed } = await open('field');
    await waitFor(() =>
      expect(
        container.querySelector('[data-slot="canvas-operation-restriction"]')?.textContent
      ).toMatch(/literal/i)
    );
    expect(container.querySelector('[data-slot="canvas-relational-edit"]')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
  });
});
