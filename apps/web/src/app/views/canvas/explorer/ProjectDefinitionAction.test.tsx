// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { InspectorDrafts } from '../CanvasInspectorDrafts';
import type { DefinitionRemovalDetails } from '../canvasDefinitionRemoval';
import { ProjectFlowRemoval } from './ProjectFlowRemoval';
import { ProjectDefinitionAction } from './ProjectDefinitionAction';

const item: DefinitionRemovalDetails = {
  id: 'm',
  title: 'ventas',
  kind: 'model',
  flowId: 'a',
  flowTitle: 'Diario',
  revision: 'rev-1',
  incoming: 2,
  warehouseSources: false,
  blocked: null,
  consumer: null,
};
const details = {
  id: 'a',
  title: 'Diario',
  revision: 'rev-1',
  count: 3,
  successorId: null,
  successorTitle: null,
  blocked: 'last' as const,
  warehouseSources: false,
};
const execute = vi.fn();

function button(slot: string): HTMLButtonElement {
  const match = document.querySelector<HTMLButtonElement>('[data-slot="' + slot + '"]');
  expect(match).not.toBeNull();
  return match!;
}

describe('project definition removal in the explorer', () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  function render(value: DefinitionRemovalDetails, allowed = true): void {
    const live = { ownerId: 'me', details, definitions: new Map([[value.id, value]]), execute };
    act(() =>
      root.render(
        <InspectorDrafts.Provider value={new Map()}>
          <ProjectFlowRemoval scopeKey="dev" removal={allowed ? live : undefined}>
            <ProjectDefinitionAction id="m" />
            <ProjectDefinitionAction id="missing" />
          </ProjectFlowRemoval>
        </InspectorDrafts.Provider>
      )
    );
  }
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    useApplicationLanguageStore.setState({ language: 'es' });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    execute.mockReset().mockResolvedValue(true);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    useApplicationLanguageStore.setState({ language: 'en' });
  });
  it('only confirms the named model and its incoming connections for the current revision', async () => {
    render(item);
    expect(host.querySelectorAll('button')).toHaveLength(1);
    act(() => button('delete-definition').click());
    const modal = document.querySelector('[role="alertdialog"]');
    for (const word of ['modelo', 'ventas', 'Diario', '2 conexiones', 'Git'])
      expect(modal?.textContent).toContain(word);
    expect(document.activeElement).toBe(button('cancel-deletion'));
    render({ ...item, revision: 'rev-2' });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(execute).not.toHaveBeenCalled();
    act(() => button('delete-definition').click());
    await act(async () => button('confirm-deletion').click());
    expect(execute).toHaveBeenCalledExactlyOnceWith({ ...item, revision: 'rev-2' });
  });
  it('names the consumer and explains generated references for an independent source', () => {
    const source = { ...item, kind: 'source' as const, warehouseSources: true, incoming: 0 };
    render({ ...source, blocked: 'dependency', consumer: 'Resumen' });
    expect(button('delete-definition').disabled).toBe(true);
    expect(button('delete-definition').title).toContain('Resumen');
    render(source);
    act(() => button('delete-definition').click());
    const modal = document.querySelector('[role="alertdialog"]');
    for (const word of ['fuente', 'declaraciones', 'base de datos'])
      expect(modal?.textContent).toContain(word);
    act(() => button('cancel-deletion').click());
    expect(execute).not.toHaveBeenCalled();
    render(source, false);
    expect(host.querySelector('button')).toBeNull();
  });
});
